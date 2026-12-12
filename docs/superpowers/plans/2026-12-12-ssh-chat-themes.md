# SSH Chat and Themes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a GitHub-linked, persisted AI chat tab and four switchable themes to the SSH portfolio app, reusing the existing Neon chat API.

**Architecture:** The TUI starts a pairing with a short-lived code and secret. The visitor signs in to the website with GitHub and types the code; the backend binds the pairing to the Neon user and issues a short-lived HS256 token that `requireAuth` accepts. The TUI then uses the existing `/api/me`, assistant history, and streaming chat endpoints. Themes are a React context with four palettes, session-only.

**Tech Stack:** Ink 8, React 19, ssh2, jose, zod, Hono, pg, Neon Managed Better Auth, TanStack Router, Vitest, Biome.

**Spec:** `docs/superpowers/specs/2026-12-12-ssh-chat-themes-design.md`

## Global Constraints

- Do not log pairing codes, pairing secrets, JWTs, message bodies, or GitHub tokens.
- Pairing codes are 8 characters from `23456789ABCDEFGHJKMNPQRSTUVWXYZ`, displayed as `XXXX-XXXX`, normalized without the hyphen.
- Pairing TTL is 10 minutes. Pairing secret is 32 random bytes, base64url. Stored as SHA-256 hex.
- SSH token: HS256, `iss=portfolio-chat`, `aud=portfolio-ssh`, `sub=auth_user_id`, `exp=20 minutes`.
- Chat message limit is 2000 characters. Client cap is 20 sends per SSH session.
- Chat history uses the latest assistant conversation, one API page (10 messages, chronological).
- Six tabs: home, projects, about, contact, chat, more. Digits `1-6` switch tabs.
- Theme keys: `←/→` on More, `t` globally outside chat composing.
- Minimum terminal size stays 70x20.
- Existing AI eligibility and backend rate limits are authoritative; do not duplicate them beyond the client cap.

## Review Focus

- Pairing code wrong, expired, already bound, or pairing secret wrong: the page and TUI show a specific message and never bind or leak a token.
- Pairing start/poll network failure, timeout, or cancel: the TUI leaves the pairing state, aborts polling, and stays usable.
- Chat 401, stream interruption, or user abort: token is discarded on 401; partial assistant text stays visible; input recovers.
- Long messages, long URLs, and 70x20 or 120x30 terminals: text wraps, history scrolls, and the input stays visible.
- Theme switching while chat is composing or streaming: no key hijack, colors update immediately, and light mode stays readable.

---

### Task 1: Pairing storage, codes, and SSH tokens

**Files:**
- Create: `db/migrations/005_ssh_pairings.sql`
- Create: `src/lib/ssh-pair/code.ts`
- Create: `functions/chat/ssh-token.ts`
- Create: `functions/chat/ssh-pairings.ts`
- Test: `functions/__tests__/ssh-token.test.ts`
- Test: `functions/__tests__/ssh-pairings.test.ts`

**Interfaces:**
- Produces:
  - `normalizeSshPairCode(input: string): string | null`
  - `formatSshPairCode(code: string): string`
  - `sshTokenConfigured(env?: NodeJS.ProcessEnv): boolean`
  - `signSshChatToken(authUserId: string, now?: Date): Promise<{ token: string; expiresAt: Date }>`
  - `verifySshChatToken(token: string, now?: Date): Promise<{ authUserId: string } | null>`
  - `createPairing(pool: Pool, input: { code: string; secretHash: string; expiresAt: Date }): Promise<boolean>`
  - `bindPairingForUser(pool: Pool, authUserId: string, code: string, now?: Date): Promise<'linked' | 'not_found' | 'expired' | 'conflict' | 'locked'>`
  - `pollPairing(pool: Pool, code: string, secret: string, now?: Date): Promise<{ status: 'pending' } | { status: 'linked'; authUserId: string } | 'not_found' | 'expired' | 'bad_secret'>`

- [ ] **Step 1: Write the failing code and token tests**

Create `functions/__tests__/ssh-token.test.ts` asserting: a signed token verifies with the same secret; a token with `aud=wrong` verifies to `null`; an expired token verifies to `null`; `sshTokenConfigured` is false without the env; `normalizeSshPairCode('abcd-efgh')` returns `'ABCDEFGH'` and rejects `'ABCD-EFG1'`.

Create `functions/__tests__/ssh-pairings.test.ts` guarded by `describe.skipIf(!process.env.TEST_DATABASE_URL)` using a `Pool` like `functions/__tests__/ai.test.ts`; create a unique code per test with `beforeAll` ensuring the `ssh_pairings` table exists via the migration SQL. Assert: fresh row polls pending; bind sets linked; same user bind is idempotent; second user gets conflict; wrong secret gets `bad_secret`; expired gets `expired`; missing gets `not_found`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run functions/__tests__/ssh-token.test.ts functions/__tests__/ssh-pairings.test.ts`
Expected: FAIL, modules not found.

- [ ] **Step 3: Implement the code helpers and token module**

`src/lib/ssh-pair/code.ts`: alphabet `23456789ABCDEFGHJKMNPQRSTUVWXYZ`; normalize strips non-alphanumerics, uppercases, validates exactly 8 alphabet characters; format inserts the hyphen after 4.

`functions/chat/ssh-token.ts`: read `SSH_CHAT_JWT_SECRET`; require at least 32 characters; sign and verify with `jose` (`SignJWT`, `jwtVerify`), issuer `portfolio-chat`, audience `portfolio-ssh`, 1200 second expiry, HS256. Return `null` from verify for any failure or missing secret.

- [ ] **Step 4: Implement the migration and pairing store**

`005_ssh_pairings.sql` creates the table and index from the spec and records itself in `schema_migrations`, matching migrations 001-004.

`ssh-pairings.ts` uses `generatePairingCode`, `generatePairingSecret`, `hashPairingSecret` (SHA-256 hex), `normalizeSshPairCode`, `timingSafeEqual` on equal-length hashes. `bindPairingForUser` uses a transaction with `select ... for update`; increment `attempts`; cap at 5; never overwrite another user. `pollPairing` verifies the hash, deletes expired rows, and returns the union above.

- [ ] **Step 5: Run tests and commit**

Run: `pnpm vitest run functions/__tests__/ssh-token.test.ts functions/__tests__/ssh-pairings.test.ts`
Expected: PASS (DB tests run when `TEST_DATABASE_URL` is set, skip otherwise).

```bash
git add db/migrations/005_ssh_pairings.sql src/lib/ssh-pair/code.ts functions/chat/ssh-token.ts functions/chat/ssh-pairings.ts functions/__tests__/ssh-token.test.ts functions/__tests__/ssh-pairings.test.ts
git commit -m "feat(chat): add ssh pairing storage and tokens"
```

---

### Task 2: Pairing routes and SSH token acceptance

**Files:**
- Create: `functions/routes/ssh-pair.ts`
- Modify: `functions/chat/auth.ts`
- Modify: `functions/api.ts`
- Modify: `neon.ts`
- Modify: `.env.example`
- Test: `functions/__tests__/ssh-pair-routes.test.ts`

**Interfaces:**
- Consumes: Task 1 functions.
- Produces: `POST /api/ssh/pair/start`, `POST /api/ssh/pair`, `POST /api/ssh/pair/poll`; `requireAuth` also accepts SSH tokens.

- [ ] **Step 1: Write failing route tests**

Use a minimal Hono app mounting `sshPairRouter` and mock `getPool`/`requireAppUser` with `vi.mock`. Assert:
- start without the start secret → 401;
- start with the secret → 201 with `code`, `secret`, `expiresAt`;
- start when `SSH_PAIRING_SECRET` is unset → 503;
- bind maps `not_found` → 404, `expired` → 410, `conflict` → 409, `locked` → 429;
- poll pending → `{ status: 'pending' }`; linked → `{ status: 'linked', token, expiresAt }`; wrong secret → 404; expired → 410.

Add a direct test that `verifySshChatToken` accepts a token and that a token signed with the wrong audience returns null; do not test `requireAuth` against the live JWKS.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run functions/__tests__/ssh-pair-routes.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement the router and error mapping**

`ssh-pair.ts` exports `sshPairRouter`. Body schemas: `{ code }` and `{ code, secret }`, normalized with `normalizeSshPairCode`; invalid shape → `ApiError('VALIDATION', ..., 400)`. Start checks `SSH_PAIRING_SECRET` and the request bearer with a timing-safe compare. On start, generate a code and secret, hash the secret, try `createPairing` up to 5 times on collision, return `formatSshPairCode(code)`.

Use `requireAppUser` for bind so the app user row exists. On linked poll, call `signSshChatToken(authUserId)`; if the secret is missing, throw `ApiError('INTERNAL', 'SSH chat is not configured', 503)`.

- [ ] **Step 4: Wire auth, router, and env**

In `functions/chat/auth.ts`, after the Neon verification block fails, call `verifySshChatToken(token)` and return its `authUserId` when present. In `functions/api.ts`, add `app.route('/', sshPairRouter)`. In `neon.ts`, add `SSH_CHAT_JWT_SECRET` and `SSH_PAIRING_SECRET` entries with `required: false`. Add both to `.env.example` with empty values.

- [ ] **Step 5: Run checks and commit**

Run: `pnpm vitest run functions/__tests__/ssh-pair-routes.test.ts functions/__tests__/ssh-token.test.ts`
Run: `pnpm typecheck`
Expected: PASS.

```bash
git add functions/routes/ssh-pair.ts functions/chat/auth.ts functions/api.ts neon.ts .env.example functions/__tests__/ssh-pair-routes.test.ts
git commit -m "feat(chat): add ssh pairing routes"
```

---

### Task 3: Website pairing page

**Files:**
- Create: `src/routes/ssh.tsx`
- Modify: `src/routes/more.tsx:41-66`
- Test: `src/routes/__tests__/ssh.test.tsx`

**Interfaces:**
- Consumes: `normalizeSshPairCode`/`formatSshPairCode`, `authClient`, `chatFetch`, `getSessionToken`, `ChatApiError`.
- Produces: route `/ssh` with an exported `SshPairPage` component for tests.

- [ ] **Step 1: Write failing page tests**

Mock `@/lib/chat/auth-client` and `@/lib/chat/api-client`. Assert:
- signed-out renders “Continue with GitHub” and calls `signIn.social({ provider: 'github', callbackURL: `${origin}/ssh` })`;
- signed-in renders the code input; typing `abcd-efgh` enables submit with normalized `ABCDEFGH`;
- submit calls `chatFetch('/api/ssh/pair', { method: 'POST', body: JSON.stringify({ code: 'ABCDEFGH' }) }, token)`;
- success shows the linked state;
- `404`, `410`, `409` show distinct messages and keep the input usable.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/routes/__tests__/ssh.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement the page**

Use the existing page shell classes and `authClient.getSession()` on mount. Keep local state: `sessionToken`, `code`, `status` (`checking | signed-out | ready | submitting | success | error`), `message`. Normalize on change with `formatSshPairCode`. Submit with `chatFetch('/api/ssh/pair', ..., token)`. Map `ChatApiError` codes: `NOT_FOUND` unknown code, `EXPIRED` expired, `CONFLICT` already linked, other fallback. Add a `head` with `robots: noindex` and a plain explanation that the code is printed in the terminal.

- [ ] **Step 4: Update the More page copy**

Replace the “SSH access is not implemented yet” card text with: terminal chat is available, it uses GitHub pairing, the site URL is `ssh.gopendra.is-a.dev`, and users should open `/ssh` when the terminal shows a code. Do not claim deployment beyond what is in the repo.

- [ ] **Step 5: Run tests, build the route tree, and commit**

Run: `pnpm vitest run src/routes/__tests__/ssh.test.tsx`
Run: `pnpm build`
Run: `pnpm typecheck`
Expected: PASS and `src/routeTree.gen.ts` includes `/ssh`.

```bash
git add src/routes/ssh.tsx src/routes/more.tsx src/routes/__tests__/ssh.test.tsx src/routeTree.gen.ts
git commit -m "feat(site): add ssh pairing page"
```

---

### Task 4: SSH config and pairing client

**Files:**
- Create: `ssh-app/src/chat/config.ts`
- Modify: `ssh-app/src/config.ts`
- Modify: `ssh-app/src/index.tsx`
- Create: `ssh-app/src/chat/auth.ts`
- Test: `ssh-app/src/__tests__/config.test.ts`
- Test: `ssh-app/src/chat/__tests__/auth.test.ts`

**Interfaces:**
- Consumes: the three pairing routes.
- Produces: `AppConfig` additions `chatApiUrl?: string`, `sshPairUrl: string`, `sshPairingSecret?: string`, `chatMaxMessages: number`; `ChatAppConfig` (`apiUrl?: string`, `pairUrl: string`, `pairingSecret?: string`, `maxMessages: number`) from `chat/config.ts`; `startPairing`, `pollPairing`, `waitForPairing` from `chat/auth.ts`.

- [ ] **Step 1: Write failing config and client tests**

Extend `config.test.ts`: defaults (`sshPairUrl = 'https://gopendra.is-a.dev/ssh'`, `chatMaxMessages = 20`, chat URL undefined), trimming of a trailing slash, and validation of `CHAT_MAX_MESSAGES`.

Create `ssh-app/src/chat/__tests__/auth.test.ts` with a mocked `fetchImpl`. Assert: start sends `Authorization: Bearer <SSH_PAIRING_SECRET>` to `/api/ssh/pair/start`; poll posts `{ code, secret }`; `linked` resolves with the token; pending loops on the injected poll interval; an abort rejects with an `AbortError` and stops polling; a 503 surfaces `PairingError` with code `CHAT_UNAVAILABLE`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @portfolio/ssh-app vitest run src/__tests__/config.test.ts src/chat/__tests__/auth.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement config**

Add `readOptional` URL trimming and `CHAT_MAX_MESSAGES` via `readInt`. Keep all new fields optional except `sshPairUrl` and `chatMaxMessages`. Add `chat/config.ts` with `ChatAppConfig` and a `toChatConfig(config)` helper. Pass the chat config through `renderSession` in `index.tsx`.

- [ ] **Step 4: Implement the pairing client**

`auth.ts` exports `PairingError` (`code`, `status`), `PairingStart` (`code`, `secret`, `expiresAt`, `pairUrl`), `PairingOptions` (`apiUrl`, `pairUrl`, `pairingSecret`, optional `fetchImpl`), `startPairing`, `pollPairing`, `waitForPairing`. Use `AbortSignal` for every fetch and an abortable sleep. Normalize the code with `normalizeSshPairCode`; never log the secret.

- [ ] **Step 5: Run tests and commit**

Run: `pnpm --filter @portfolio/ssh-app vitest run src/__tests__/config.test.ts src/chat/__tests__/auth.test.ts`
Expected: PASS.

```bash
git add ssh-app/src/config.ts ssh-app/src/index.tsx ssh-app/src/chat/auth.ts ssh-app/src/__tests__/config.test.ts ssh-app/src/chat/__tests__/auth.test.ts
git commit -m "feat(ssh): add pairing client"
```

---

### Task 5: SSH chat API client and SSE parser

**Files:**
- Create: `ssh-app/src/chat/protocol.ts`
- Create: `ssh-app/src/chat/client.ts`
- Test: `ssh-app/src/chat/__tests__/client.test.ts`

**Interfaces:**
- Produces:
  - `fetchMe(options: ChatApiOptions): Promise<MeResponse>`
  - `fetchLatestConversation(options): Promise<AssistantConversation | null>`
  - `fetchMessages(options, conversationId: string): Promise<ChatMessage[]>`
  - `sendChat(options, input: { body: string; clientId: string; conversationId: string | null }, handlers: SendHandlers, signal?: AbortSignal): Promise<void>`
  - `ChatClientError` with `status`, `code`, `retryable`.

- [ ] **Step 1: Write failing client tests**

Mock `fetchImpl`. Assert:
- `fetchMe` sends `Authorization: Bearer token` and parses the `/api/me` shape;
- `fetchLatestConversation` requests `/api/conversations/assistant?limit=20` and returns the first or null;
- `fetchMessages` requests `limit=10` with `conversationId` and sorts by `seq` ascending;
- `sendChat` posts `{ body, clientId, conversationId }`, parses `meta`/`delta`/`done` frames split across chunks, joins multi-line `data:` payloads, ignores malformed frames, and calls `onError` with `STREAM_INTERRUPTED` when the stream closes without a terminal event;
- a non-2xx response throws `ChatClientError` with the API code;
- an abort signal propagates.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @portfolio/ssh-app vitest run src/chat/__tests__/client.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement protocol types and the client**

`protocol.ts` mirrors only the fields used by the TUI: `MeResponse`, `AssistantConversation`, `ChatMessage`, `MessagePage`, `SSEEvent`, `ApiErrorBody`. `client.ts` uses global `fetch` by default, throws `ChatClientError` for HTTP/JSON failures, and streams with `response.body.getReader()` and `TextDecoder`. Do not add a dependency.

- [ ] **Step 4: Run tests and commit**

Run: `pnpm --filter @portfolio/ssh-app vitest run src/chat/__tests__/client.test.ts`
Expected: PASS.

```bash
git add ssh-app/src/chat/protocol.ts ssh-app/src/chat/client.ts ssh-app/src/chat/__tests__/client.test.ts
git commit -m "feat(ssh): add chat api client"
```

---

### Task 6: Chat state reducer and hook

**Files:**
- Create: `ssh-app/src/chat/state.ts`
- Create: `ssh-app/src/chat/use-chat.ts`
- Test: `ssh-app/src/chat/__tests__/state.test.ts`
- Test: `ssh-app/src/chat/__tests__/use-chat.test.ts`

**Interfaces:**
- Consumes: pairing client (Task 4), chat client (Task 5), `AppConfig` chat fields.
- Produces: `ChatState`, `ChatAction`, `chatReducer`, `initialChatState`, and `useChat(config): ChatController` with `state`, `beginPairing`, `cancelPairing`, `send`, `stop`, `reload`, `dismissError`, `setDraft`.

- [ ] **Step 1: Write failing reducer tests**

Assert exact transitions: unavailable; start pairing sets `status='pairing'`, code and URL; cancel returns to `signed-out`; linked sets `linking`; `me` eligible sets `ready` with login; ineligible sets `locked` with the reason; `messages` replaces history; `send-start` appends a sending user message and an empty streaming assistant message and increments `sentCount`; deltas append; done/failed/stop set the right statuses; `auth-expired` clears messages/login and sets a notice; history error keeps `ready` with `error`.

Create `use-chat.test.ts` with mocked pairing/client modules. Assert: begin pairing reaches ready after pending then linked then me; a 401 during history sets signed-out; send streams deltas and ignores a second send while streaming; stop marks the partial message complete and aborts; missing `apiUrl` or `pairingSecret` starts in `unavailable`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @portfolio/ssh-app vitest run src/chat/__tests__/state.test.ts src/chat/__tests__/use-chat.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement the reducer**

Use the types from the design. Keep `messages: ChatMessageView[]`, `draft: string`, `sending`, `streaming`, `error`, `notice`, `sentCount`. The reducer must be pure. `send-start` stores the assistant placeholder id `streaming`; `stream-delta` appends to the last streaming message.

- [ ] **Step 4: Implement the hook**

On `beginPairing`, abort any previous pairing, call `startPairing`, store code/URL, then `waitForPairing`; on linked, store the token in a ref (never state/logs), call `fetchMe`; if ineligible set `locked`; otherwise load the latest conversation and messages and set `ready`. On `send`, trim, enforce 2000 chars and `sentCount < config.chatMaxMessages`, create a `clientId` once per session, call `sendChat` with an `AbortController`, and dispatch deltas/done/error. On a `ChatClientError` with status 401, dispatch `auth-expired` and clear the token. Abort on unmount.

- [ ] **Step 5: Run tests and commit**

Run: `pnpm --filter @portfolio/ssh-app vitest run src/chat/__tests__/state.test.ts src/chat/__tests__/use-chat.test.ts`
Expected: PASS.

```bash
git add ssh-app/src/chat/state.ts ssh-app/src/chat/use-chat.ts ssh-app/src/chat/__tests__/state.test.ts ssh-app/src/chat/__tests__/use-chat.test.ts
git commit -m "feat(ssh): add chat state machine"
```

---

### Task 7: Themes, More tab, and six-tab navigation

**Files:**
- Modify: `ssh-app/src/app/theme.ts`
- Create: `ssh-app/src/app/theme-context.tsx`
- Modify: `ssh-app/src/app/shell.tsx`
- Modify: `ssh-app/src/app/app.tsx`
- Modify: `ssh-app/src/app/screens/home.tsx`
- Modify: `ssh-app/src/app/screens/projects.tsx`
- Modify: `ssh-app/src/app/screens/about.tsx`
- Modify: `ssh-app/src/app/screens/contact.tsx`
- Create: `ssh-app/src/app/screens/more.tsx`
- Test: `ssh-app/src/app/__tests__/theme.test.tsx`
- Test: `ssh-app/src/app/__tests__/more.test.tsx`
- Modify: `ssh-app/src/app/__tests__/app.test.tsx`
- Modify: `ssh-app/src/app/__tests__/shell.test.tsx`

**Interfaces:**
- Produces: `themes`, `themeList`, `ThemeId`, `Theme`; `ThemeProvider` and `useTheme()` with `{ theme, themeId, setTheme, cycleTheme }`; More screen; six tabs.

- [ ] **Step 1: Write failing tests**

- `theme.test.tsx`: provider defaults to `terminal`; `cycleTheme` moves to `paper` and back; all four palettes define every key.
- `more.test.tsx`: renders all four names, marks the active theme, and `←/→` changes it.
- `app.test.tsx`: tabs are home/projects/about/contact/chat/more; `6` opens More; `t` cycles the theme; help lists `t theme`.
- `shell.test.tsx`: six tabs fit in 70 columns and the active tab is marked.

Render Shell/screens inside a test wrapper that supplies `ThemeProvider` (or pass `theme` if a component does not use the hook).

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @portfolio/ssh-app vitest run src/app/__tests__/theme.test.tsx src/app/__tests__/more.test.tsx src/app/__tests__/app.test.tsx src/app/__tests__/shell.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement palettes and context**

Define the four palettes with the values in the spec; keep `MIN_COLUMNS`/`MIN_ROWS`. `ThemeProvider` owns `themeId`, exposes `setTheme` and `cycleTheme`, and wraps children. Restructure `App` as `<ThemeProvider><AppBody/></ThemeProvider>` so Help and TooSmall can call `useTheme`. `Shell` uses `useTheme`, paints `backgroundColor={theme.canvas}` on its root, and reduces tab margin from 2 to 1. Update Home, Projects, About, Contact, Help, and TooSmall to read colors from `useTheme` instead of the removed `theme` export.

- [ ] **Step 4: Implement More and navigation**

`more.tsx` shows an Appearance section with `▸` on the active theme, descriptions, `←/→ change` and `t cycle`. `App` grows `SCREENS` to six, maps `1-6`, handles `t` to cycle (outside chat composing), and renders a placeholder `Chat` screen until Task 8. Help copy: six tabs, `t theme`, and pairing keys.

- [ ] **Step 5: Run tests, typecheck, and commit**

Run: `pnpm --filter @portfolio/ssh-app vitest run src/app/__tests__`
Run: `pnpm --filter @portfolio/ssh-app typecheck`
Expected: PASS.

```bash
git add ssh-app/src/app
git commit -m "feat(ssh): add themes and more tab"
```

---

### Task 8: Chat screen and input routing

**Files:**
- Create: `ssh-app/src/app/screens/chat.tsx`
- Modify: `ssh-app/src/app/app.tsx`
- Modify: `ssh-app/src/app/shell.tsx`
- Modify: `ssh-app/src/app/render.tsx`
- Test: `ssh-app/src/app/__tests__/chat.test.tsx`
- Modify: `ssh-app/src/app/__tests__/app.test.tsx`

**Interfaces:**
- Consumes: `ChatController` from Task 6; `ThemeProvider`.
- Produces: `Chat` screen with props `{ chat: ChatController; composing: boolean; setComposing(value: boolean): void; active: boolean }`; App owns `chatComposing` and the `useChat` hook.

- [ ] **Step 1: Write failing chat screen tests**

Render `Chat` with fake controllers. Assert:
- unavailable, signed-out, pairing, linking, locked, and ready states render the expected copy/actions;
- ready renders author labels and message bodies, wraps a long URL, and keeps the input line visible at 70x20;
- composing accepts printable text, backspace, `Ctrl+U`, caps at 2000, sends on Enter, and stops on Esc;
- nav mode `↑/↓` scrolls history and `Enter` enters composing;
- `q`, `?`, and digits are inserted as text while composing and still navigate while not composing;
- an error notice renders and `Esc` dismisses it.

Add an App integration test: `5` opens Chat, Enter on signed-out starts pairing, typing while composing does not switch tabs or quit, and `a` restarts pairing when ready.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm --filter @portfolio/ssh-app vitest run src/app/__tests__/chat.test.tsx src/app/__tests__/app.test.tsx`
Expected: FAIL.

- [ ] **Step 3: Implement the chat screen**

Render a scrollable message viewport with `useBoxMetrics` and `contentOffsetY` (same pattern as About), a fixed input row, and status-specific panels. Use `useTheme`. Add `useInput` for composing keys and nav-mode up/down; respect `active`. Show the draft count after 1800 characters and a streaming indicator. Keep the code and URL on separate lines.

- [ ] **Step 4: Wire App, Shell, and render**

`App` creates `useChat(chatConfig)`, holds `chatComposing`, resets it on screen change, and routes keys: while chat composing only `Ctrl+C` is global; otherwise `Enter`/`i` starts chat input or pairing, `a` re-pairs, `r` reloads, `↑/↓` is left to Chat, `t` cycles theme, `q` quits. Shell's footer changes per chat state (`enter send · esc stop` / `enter link terminal`). `render.tsx` and `index.tsx` pass `chatConfig` through.

- [ ] **Step 5: Run tests, typecheck, build, and commit**

Run: `pnpm --filter @portfolio/ssh-app vitest run`
Run: `pnpm --filter @portfolio/ssh-app typecheck`
Run: `pnpm --filter @portfolio/ssh-app build`
Expected: PASS.

```bash
git add ssh-app/src/app ssh-app/src/chat ssh-app/src/index.tsx
git commit -m "feat(ssh): add chat tab"
```

---

### Task 9: Documentation, configuration, and end-to-end verification

**Files:**
- Modify: `ssh-app/README.md`
- Modify: `README.md:158-171`
- Modify: `.env.local` (local secrets only, gitignored)
- Test: manual end-to-end plus full suite

**Interfaces:**
- Consumes: everything above.

- [ ] **Step 1: Update documentation**

Add a Chat section: GitHub pairing steps, `/ssh` page, codes, token lifetime, and the fact that chat history is shared with the site. Add `CHAT_API_URL`, `SSH_PAIR_URL`, `SSH_PAIRING_SECRET`, and `CHAT_MAX_MESSAGES` to the env table. Add `SSH_CHAT_JWT_SECRET` and `SSH_PAIRING_SECRET` to the deployment secrets. Update the root README SSH paragraph.

- [ ] **Step 2: Run all automated checks**

Run: `pnpm test`
Run: `pnpm typecheck`
Run: `pnpm check`
Run: `pnpm build`
Run: `pnpm --filter @portfolio/ssh-app test`
Run: `pnpm --filter @portfolio/ssh-app typecheck`
Run: `pnpm --filter @portfolio/ssh-app build`
Expected: PASS. If `TEST_DATABASE_URL` points at an unmigrated database, apply `005_ssh_pairings.sql` there first.

- [ ] **Step 3: Prepare local secrets and apply the migration**

Generate two local secrets (for example `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`), add `SSH_CHAT_JWT_SECRET` and `SSH_PAIRING_SECRET` to `.env.local`, and export the same pairing secret for the SSH process. Run `pnpm db:migrate` to apply `005_ssh_pairings.sql`. This is additive; confirm the migration list includes `005_ssh_pairings.sql`.

- [ ] **Step 4: Run the real end-to-end flow**

Start `npx neon dev` (API at `http://localhost:8787`), then Vite with `VITE_CHAT_API_URL=http://localhost:8787`, and `pnpm dev:ssh` with `CHAT_API_URL=http://localhost:8787`, `SSH_PAIR_URL=http://localhost:5173/ssh`, and `SSH_PAIRING_SECRET=<same>`. Open the SSH app in Windows Terminal through the MCP:
- Chat tab → Enter → code and URL appear;
- open `/ssh` in Chrome, sign in with GitHub if needed, type the code, confirm linked;
- TUI reaches chat; send a message; confirm streaming;
- load the website chat and confirm the same conversation/messages;
- reconnect the SSH session and confirm the latest history loads;
- test locked/ineligible messaging only if a test account is available;
- cycle all four themes and confirm readability at 70x20 and 120x30;
- press `Esc`, `q`, and confirm clean session close plus `/healthz` sessions back to zero.

- [ ] **Step 5: Commit the docs and confirm the worktree**

```bash
git add ssh-app/README.md README.md docs/superpowers/plans/2026-12-12-ssh-chat-themes.md docs/superpowers/specs/2026-12-12-ssh-chat-themes-design.md
git commit -m "docs: document ssh chat and themes"
git status --short
```

Expected: no unexpected files. `.env.local` stays untracked.

---

## Plan self-review

- Spec coverage: pairing start/bind/poll, token auth, website page, SSH pairing client, chat client/hook/screen, themes, More, navigation, docs, tests, E2E all have tasks.
- Types: pairing types are defined in Task 1 and consumed by Tasks 2-4; chat client types in Task 5 feed Task 6; `ChatController` feeds Task 8; theme types feed Task 7.
- Review Focus lines map to tests: pairing errors in Tasks 1-2, network/cancel in Task 4, 401/stream/abort in Tasks 5-6, wrapping/scroll at 70x20 in Task 8, theme switching in Task 7.
- No task writes product code before its failing test; each task has a commit.
