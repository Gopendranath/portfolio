# SSH Chat and Themes — Design

Date: 2026-12-12
Status: draft

## Intent

Add two terminal features to the SSH portfolio app:

1. A chat tab where a visitor can talk to the existing portfolio assistant,
   signed in with the same GitHub identity and sharing the same persisted
   conversation as the website.
2. A More tab where the visitor can switch the terminal theme.

The web chat remains the source of truth. The SSH app is another client of the
same Neon Functions API, not a second chat backend.

## Goals

- GitHub sign-in from the terminal without asking for a token or password in
  the TUI.
- Reuse the existing assistant endpoint, history endpoints, AI eligibility
  rules, message limits, and user identity.
- Show recent persisted history and append new turns.
- Stream assistant deltas into the TUI and allow the user to stop a stream.
- Four theme presets applied live for the current SSH session.
- No secrets or message contents in SSH logs.

## Non-goals

- Owner messaging, the owner inbox, message editing, retry, conversation
  deletion, or a conversation picker in the TUI.
- Anonymous chat.
- GitHub device flow as the auth mechanism (it cannot mint a Neon Auth session).
- Theme persistence across reconnects.
- Deployment automation. Deploys remain owner-run.
- Changes to the website chat UI beyond the new pairing page.

## Anti-goals

- A second identity system or conversations that do not appear on the website.
- A flow that lets a crafted link bind a victim's account to an attacker's
  terminal.
- A terminal that stores GitHub tokens or Neon session cookies.
- Accepting unauthenticated chat requests from the SSH service.
- Logging message bodies, pairing codes, or tokens.

## Constraints

- Neon Auth is managed Better Auth. A valid API call needs a Neon JWT (verified
  against the branch JWKS) or a token the backend explicitly trusts.
- GitHub device flow yields a GitHub access token only. It does not create a
  Neon Auth session and cannot produce a Neon JWT.
- The SSH service cannot receive inbound browser traffic without a public HTTP
  service and a trusted Neon Auth domain. Avoid that dependency.
- Chat endpoints enforce a 5/minute and 30/day per-user limit, plus global AI
  limits and a one-year GitHub account age check. The TUI must surface those
  errors, not duplicate them.
- The messages endpoint caps a page at 10 messages; the TUI shows the latest
  page. Older history remains available on the website.
- Ink is text-only. Chat input is a single line; history scrolls.
- The terminal session is capped at 20 minutes.

## Approaches considered

1. **Anonymous direct OpenRouter chat in the SSH service.** Smallest change,
   but no GitHub identity, no persisted web history, and the OpenRouter key
   moves to the SSH service. Rejected after the user chose GitHub sign-in.
2. **GitHub device flow + new SSH identity store.** Device flow yields a GitHub
   token, then the SSH service would own users, conversations, and a second
   chat pipeline. It cannot reuse the existing Neon identities without an
   unsafe parallel auth system. Rejected.
3. **Browser pairing + short-lived backend-signed SSH token (chosen).** The TUI
   starts a pairing and shows a short code. The visitor opens the site, signs
   in with GitHub, and types the code. The backend binds the pairing to the
   Neon auth user id and issues a short-lived token the chat API accepts. No
   inbound HTTP to the SSH service and no second identity store.

## Architecture

```text
TUI (ssh-app)                      Website                  Neon Function
  │                                   │                            │
  ├─ POST /api/ssh/pair/start ────────┼───────────────────────────►│ start secret
  │◄──────── { code, secret, expiresAt } ─────────────────────────│ store hashes
  │  show <site>/ssh + code           │                            │
  │                                   │                            │
  │                                   ├─ GitHub sign-in (Neon) ───►│
  │                                   ├─ POST /api/ssh/pair ──────►│ code + Neon JWT
  │                                   │                           │ bind auth_user_id
  │                                   │                           │
  ├─ POST /api/ssh/pair/poll ─────────┼──────────────────────────►│ code + secret
  │◄──────── { status: linked, token, expiresAt } ────────────────│
  ├─ GET /api/me ─────────────────────┼──────────────────────────►│ eligibility
  ├─ GET /api/conversations/assistant ────────────────────────────►│
  ├─ GET /api/conversations/assistant/messages?conversationId=… ──►│
  ├─ POST /api/chat/assistant (SSE) ──────────────────────────────►│
  │◄──────────────── meta / delta / done / error events ───────────│
```

The user opens `<site>/ssh` in a browser, signs in if needed, and types the
short code shown in the terminal. Nothing is bound just by opening a URL, so a
crafted link cannot attach a victim's account to an attacker's terminal.

### Pairing protocol

- `POST /api/ssh/pair/start` is called by the SSH service only, authorized by
  `SSH_PAIRING_SECRET`. It creates a pairing row and returns:
  - `code`: 8 characters from an unambiguous alphabet, displayed as
    `XXXX-XXXX` (40 bits).
  - `secret`: 32 random bytes, base64url encoded. Stored as a SHA-256 hash.
  - `expiresAt`: 10 minutes after creation.
- `POST /api/ssh/pair` (website) requires a normal Neon bearer token and
  `{code}`. It binds the row to the caller's `auth_user_id` if the row exists,
  is unbound, and has not expired:
  - unknown code → `404`;
  - expired code → `410`;
  - bound to another user → `409`;
  - same user → `200` and idempotent.
  The website page asks the visitor to type the terminal code; it never reads a
  code from the query string.
- `POST /api/ssh/pair/poll` (SSH service) sends `{code, secret}`. It returns
  `{ status: 'pending' }` until bound, then
  `{ status: 'linked', token, expiresAt }`. Unknown code or wrong secret →
  `404`; expired → `410`. The secret is never placed in a URL.
- Tokens are signed with HS256 using `SSH_CHAT_JWT_SECRET`:
  - `iss`: `portfolio-chat`
  - `aud`: `portfolio-ssh`
  - `sub`: the Neon `auth_user_id`
  - `exp`: 20 minutes
  - no message, GitHub token, or secret data in the claims
- `requireAuth` verifies Neon JWTs first, then this SSH token when
  `SSH_CHAT_JWT_SECRET` is set. A missing or invalid secret makes the pairing
  endpoints return `503`, and the TUI reports chat as unavailable.
- The pairing row is retained until expiry so a lost poll response can retry.
  Expired rows are deleted opportunistically.
- The SSH app keeps the token in memory only. It never receives a Neon session
  cookie or a GitHub access token.

### Identity and eligibility

After receiving a token, the TUI calls `GET /api/me` and uses its `githubLogin`,
`aiEligible`, and `aiReason`:

- ineligible account → a locked view with the API's reason; no history request;
- eligible → load the latest assistant conversation;
- `401` at any point → discard the token and return to the signed-out state.

The backend remains authoritative; the TUI only mirrors the result.

### Backend changes

- Migration `005_ssh_pairings.sql`:
  - `code text primary key`
  - `secret_hash text not null`
  - `auth_user_id text`
  - `attempts integer not null default 0`
  - `created_at`, `expires_at timestamptz not null`
  - index on `expires_at`
- New router `functions/routes/ssh-pair.ts` with the three routes above.
- `functions/chat/auth.ts` accepts the SSH token as described.
- `neon.ts` documents `SSH_CHAT_JWT_SECRET` and `SSH_PAIRING_SECRET` as function
  env values. Pairing is disabled when either is unset.
- No changes to assistant, history, message, or rate-limit routes.

### Website changes

- New route `/ssh` with a small pairing page:
  - explains the flow and shows a code input plus a “Link this terminal”
    button;
  - when signed out, shows a GitHub sign-in button using the existing
    `authClient.signIn.social` with `callbackURL` set to `${origin}/ssh`;
  - posts `/api/ssh/pair` after the visitor enters the code;
  - renders success, expired, already-linked, and generic error states;
  - is excluded from navigation and marked `noindex`.
- The More page SSH card copy changes from “not implemented” to pointing at the
  terminal chat and explaining GitHub pairing.
- No changes to the chat UI or chat API client.

### SSH app changes

New module layout:

```text
ssh-app/src/
  config.ts                 CHAT_API_URL, SSH_PAIR_URL, CHAT_MAX_MESSAGES,
                            SSH_PAIRING_SECRET
  chat/
    auth.ts                 start/poll pairing, abort, cancel
    client.ts               /api/me, history, SSE send against the chat API
    protocol.ts             local response types (no new deps)
    use-chat.ts             React state machine used by App
  app/
    screens/chat.tsx        chat view, messages, input, scroll
    screens/more.tsx        theme picker
    theme-context.tsx       provider + useTheme
    theme.ts                four palettes + type
```

Chat state machine: `signed-out → pairing → linking → ready`, with `locked`,
`history-error`, and `chat-error` states. Leaving the chat tab does not abort a
stream; the hook lives in `App`. A hard session timeout or disconnect cleans up
the hook and aborts.

Chat view:

- signed out: “Chat uses GitHub. Press enter to link this terminal.”
- pairing: the site URL, the code, “open the site and enter this code”, and a
  cancel key. Poll every 2 seconds for up to 10 minutes.
- linking: “Signed in, checking access…”
- locked: the `aiReason` message and a retry key.
- ready: messages from the latest conversation, author labels, a scrollable
  message pane, and a single-line input.
- composing mode: printable characters, backspace, `Ctrl+U` clear, `Enter` send,
  `Esc` stop streaming and return to navigation. `q`, `?`, and `1-6` are text
  while composing.
- navigation mode: `Enter` or `i` starts composing; `↑/↓` scroll; `r` reloads
  history; `a` starts a new pairing; `t` cycles the theme; `q` quits.
- Input accepts up to 2000 characters (the API limit) and shows a count after
  1800. The existing 256-character paste guard applies only outside chat.
- Streaming is append-only. On `error`, show the API message and keep the
  conversation usable. `Esc` aborts the request and keeps the partial text.
- The client caps sends at 20 per SSH session (`CHAT_MAX_MESSAGES`) on top of
  backend limits.

Themes:

- `Theme` includes `canvas`, `surface`, `elevated`, `ink`, `muted`, `line`,
  `accent`, `accentInk`.
- Presets: `terminal` (current), `paper` (light), `amber`, `mono`.
- `ThemeProvider` wraps the app; Shell paints `backgroundColor` with
  `theme.canvas`, so light mode is legible on any terminal palette.
- More tab lists the four presets, highlights the active one, and changes the
  selection with `←/→`. Digits remain tab shortcuts. `t` cycles the theme from
  any screen except while composing in chat.
- Selection lasts for the session.
- Navigation grows to six tabs (`home`, `projects`, `about`, `contact`, `chat`,
  `more`) with keys `1-6`. Tab gaps shrink from two spaces to one so the row
  still fits at the 70-column minimum.
- Help text lists chat and theme keys.

## Security and limits

- Pairing starts are authorized by `SSH_PAIRING_SECRET`, so the public cannot
  create pairing rows.
- The short code is typed by the visitor on the website; opening a URL alone
  never binds an account.
- Polling requires the 256-bit pairing secret, which never appears in a URL.
- Codes expire after 10 minutes; bind attempts are capped per code; expired
  rows are cleaned opportunistically.
- SSH tokens are short-lived, audience-scoped, and issued only for a bound
  pairing.
- `requireAuth` must reject SSH tokens with the wrong issuer, audience, secret,
  or expiry. Add unit tests for each case.
- Existing AI eligibility and per-user/global limits still apply; the TUI shows
  their messages verbatim.
- Never log pairing codes, JWTs, message bodies, or GitHub profile data beyond
  the login already logged by the web backend.
- `SSH_PAIRING_SECRET` and `SSH_CHAT_JWT_SECRET` are server-only. The TUI holds
  only the pair secret and chat token in memory.

## Environment

| Service | Variable | Purpose |
| --- | --- | --- |
| Neon Function | `SSH_CHAT_JWT_SECRET` | HS256 secret for SSH chat tokens; unset disables pairing |
| Neon Function | `SSH_PAIRING_SECRET` | Bearer secret for pairing start; unset disables pairing |
| SSH app | `CHAT_API_URL` | Base URL of the chat API, no trailing slash |
| SSH app | `SSH_PAIR_URL` | Default `https://gopendra.is-a.dev/ssh` |
| SSH app | `SSH_PAIRING_SECRET` | Matches the function secret |
| SSH app | `CHAT_MAX_MESSAGES` | Default `20` client-side session cap |

## Testing

- Backend unit tests: token sign/verify, wrong audience/issuer/expiry, pairing
  code/secret validation, `503` without secrets, start-secret rejection,
  rebind `409`, expired `410`, wrong poll secret `404`.
- Backend DB tests (when `TEST_DATABASE_URL` is set): start → bind → poll,
  pending state, expired code, idempotent bind.
- Website tests: signed-out, code input, success, malformed code, expired,
  already-linked, API error.
- SSH tests: pairing client with mocked fetch and fake timers, SSE parser,
  chat hook transitions, input-mode key handling, history rendering, send cap,
  theme switching, six-tab navigation, help text, resize.
- Manual end-to-end: apply migration, run `npx neon dev`, `pnpm dev`, and
  `pnpm dev:ssh` with `CHAT_API_URL=http://localhost:8787`; pair through Chrome
  with the real GitHub account; send a message; confirm streaming and that the
  same conversation appears on the website; reconnect and confirm history;
  switch all themes; quit cleanly; confirm `/healthz` returns to zero sessions.
- Verify terminal rendering at 80x24 and 120x30 through the real Windows
  Terminal, including chat wrapping and the 70x20 minimum.

## Deployment and rollback

- Apply migration `005_ssh_pairings.sql`.
- Set `SSH_CHAT_JWT_SECRET` and `SSH_PAIRING_SECRET` on the Neon function and
  deploy functions.
- Deploy the website with `/ssh`.
- Set `CHAT_API_URL` and `SSH_PAIRING_SECRET` on Fly and deploy the SSH app.
- Rollback: unset `SSH_CHAT_JWT_SECRET` to disable pairing; the migration is
  additive and harmless. The TUI shows chat unavailable without an API URL.

## Decisions left to the builder

- Exact copy and visual layout inside the pairing page and chat tab.
- Whether the message pane shows timestamps; if it does, use `formatIstTime`.
- Exact theme hex values, provided contrast is checked.
