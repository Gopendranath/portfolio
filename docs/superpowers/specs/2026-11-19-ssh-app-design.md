# SSH TUI Portfolio App — Design

Date: 2026-11-19
Status: approved 2026-11-19

## Intent

Add a second front door to the portfolio: `ssh ssh.gopendra.is-a.dev` drops a
visitor into a terminal UI that shows the same person, projects, and contact
details as the website. Real SSH, no account, no password. The app lives in this
repository but deploys as its own long-running service.

## Goals

- Real SSH endpoint on port 22. Any username, no credentials.
- A polished terminal portfolio: home, projects, about, contact, keyboard
  navigation, help, quit.
- Content read from the existing `src/data` modules so the site and terminal do
  not drift.
- A self-contained `ssh-app/` workspace package with its own build, tests, and
  deployment config.
- Safe defaults for a public no-auth service: connection caps, timeouts, rate
  limiting, no shell, no filesystem, no forwarding.
- Deployable as one Docker image on Fly.io with a persisted ed25519 host key.
- Correct per-IP behavior behind Fly's TCP proxy via PROXY protocol v1.

## Non-goals

- Web terminal or browser fallback.
- Shell access, command execution, SFTP, port forwarding, X11.
- Accounts, profiles, leaderboard, chat, or persistence.
- Multi-region or high availability. One machine is enough.
- A new site route linking to the SSH app. Deferred to a later change.

## Constraints

- Vercel serves a static SPA and Neon Functions handle HTTP. Neither accepts
  inbound TCP, so this app cannot be hosted there.
- One repository, one pnpm workspace. `ssh-app` may read `src/data` at build
  time, so the Docker build context is the repository root.
- Runtime: Node.js 24 LTS in the container (Ink 8 requires Node >= 22; ssh2 is
  pure JS).
- Terminal output is ANSI only. No sixel, kitty graphics, or mouse support.
  Minimum usable size is 70x20; 80x24 is the design target.

## Approaches considered

1. **`ssh2` + Ink 8** (chosen). Pure JS, mature, portable, no native runtime.
   Costs about 100 lines of PTY/stream glue. Proven by `ssh-ai-chat` and the
   Supabase SSH docs server pattern.
2. **`@opentui/ssh` + OpenTUI**. Purpose-built SSH/TUI framework, nicer
   renderer, but pre-1.0, native Zig core, and requires Bun or Node with
   `--experimental-ffi`. Rejected for v1 risk.
3. **`ssh2` + neo-blessed**. Fastest prototype, dated CJS API and weak typing.
   Rejected for maintainability.
4. **Go + Wish**. The established stack for this genre, but outside the
   requested JavaScript constraint.

## Architecture

```text
ssh-app/
  package.json
  tsconfig.json
  Dockerfile
  fly.toml
  src/
    index.tsx                  entry: config, host key, servers, signals
    config.ts                  env parsing with defaults
    host-key.ts                load, generate, decrypt base64 key
    tcp-server.ts              net.Server front end, direct or PROXY mode
    proxy-protocol.ts          PROXY v1 line parser and socket injection
    server.ts                  ssh2 Server, auth, session/pty/shell
    session-registry.ts        global/per-IP caps and timers
    rate-limit.ts              in-memory token bucket per IP
    stream.ts                  SSH channel → TTY-shaped duplex
    health.ts                  tiny HTTP health endpoint
    log.ts                     structured JSON logs
    app/
      app.tsx                  root component, screen state, quit
      shell.tsx                header, tabs, footer, help overlay
      screens/home.tsx
      screens/projects.tsx
      screens/about.tsx
      screens/contact.tsx
      components/*.tsx
      theme.ts                 colors, spacing, glyphs
    content.ts                 re-exports from ../../src/data
    __tests__/                 unit and integration tests
```

### Connection flow

```text
client ssh ──▶ Fly Proxy (public :22)
                 │  PROXY TCP4/TCP6 line
                 ▼
              net.Server (:2222)
                 │  parse/strip line, patch remoteAddress/Port
                 ▼
              ssh2.Server.injectSocket
  ├─ authentication: accept none; accept any password as fallback
  ├─ ready → session
  │    ├─ pty: capture term, cols, rows; accept
  │    ├─ window-change: update stream size; emit resize
  │    ├─ shell: accept; build PTY stream; render Ink app
  │    └─ exec/sftp: reject
  └─ tcpip/streamlocal/request: reject
```

Local development and VPS deployments skip the PROXY line: the same front end
detects its absence, replays buffered bytes, and injects the plain socket. The
middleware never exposes a shell to the client, only the TUI.

Every accepted session gets:

- a random short session id for logs,
- `username` from SSH, sanitized and truncated to 32 characters,
- per-IP and global slot accounting,
- an auth deadline, an idle deadline, and a hard session deadline,
- cleanup on stream close, timeout, signal, or quit.

### TUI

Single Ink instance per SSH session with `alternateScreen`, `interactive`,
`maxFps: 15`, `exitOnCtrlC: false`, `patchConsole: false`. A force-color module
sets `FORCE_COLOR=3` before chalk loads; Ink then emits 256/truecolor ANSI for
every client. Term type is logged but not used for capability negotiation.

Screens:

- **Home** — name, role, availability, one-line pitch, current time in IST,
  navigation hints.
- **Projects** — scrollable list from `src/data/projects.ts`; right pane shows
  title, year, summary, stack, links.
- **About** — bio paragraphs, principles from `src/data/about.ts`, stack groups.
- **Contact** — email, socials, location, availability.

Keys: `←/→` or `h/l` or `1-4` switch screens, `↑/↓` or `j/k` move project
selection, `enter` toggles project detail focus, `?` toggles help, `q` or
`Ctrl+C` quits. Below 70x20 the app shows a resize notice and still accepts `q`.

Visual system mirrors the site: dark canvas `#08090a`, surface `#0e1012`, ink
`#f2f4f3`, muted `#8a9290`, line `#262b2e`, accent `#c7f464`. Box borders use
single-line glyphs. No animation loop; renders happen on input and resize only.

### Data sharing

`ssh-app/src/content.ts` imports:

- `../../src/data/profile.ts`
- `../../src/data/projects.ts`
- `../../src/data/about.ts`
- `../../src/data/types.ts`

These modules are framework-free. The build bundles them into `dist/index.js`,
so the runtime image does not need the frontend sources. The main site remains
unaware of `ssh-app`.

## Security and limits

Public no-auth SSH is free compute; limits are part of the feature, not an
afterthought.

Defaults, all env-overridable:

| Setting | Default | Purpose |
| --- | --- | --- |
| `SSH_PORT` | `2222` | Non-root listen port; public port 22 maps here |
| `PROXY_PROTOCOL` | `off` | `off`, `optional`, or `required`; Fly uses `required` |
| `MAX_SESSIONS` | `16` | Global concurrent shells |
| `MAX_SESSIONS_PER_IP` | `3` | Per-IP shells |
| `AUTH_TIMEOUT_MS` | `30000` | Handshake/auth deadline |
| `IDLE_TIMEOUT_MS` | `300000` | No input for 5 minutes |
| `SESSION_TIMEOUT_MS` | `1200000` | Hard 20 minute cap |
| `RATE_LIMIT_MAX` | `10` | New connections per IP per window |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate window |
| `HEALTH_PORT` | `8080` | HTTP health endpoint |
| `HOST_KEY_PATH` | `./host.key` | Local fallback key location |
| `SSH_HOST_KEY_B64` | unset | Base64 PEM; production secret, preferred |
| `SSH_HOST_KEY` | unset | Raw PEM fallback for non-Fly hosts |

Behavior:

- PROXY mode trusts the first line only when `PROXY_PROTOCOL` is enabled. Set
  `required` only behind Fly or another trusted proxy. If the port is exposed
  directly, a client-supplied line can distort rate-limit keys, but never
  authenticate; local development therefore defaults to `off`.
- Rejections close the transport immediately; accepted sessions get a short
  message only when a timeout or shutdown ends them.
- Only `shell` is accepted. `exec`, `sftp`, `tcpip`, `openssh.streamlocal`, and
  global forwarding requests are rejected.
- Usernames are stripped of control characters, trimmed, and capped at 32
  characters before rendering or logging.
- Pasted input larger than 256 characters is ignored by the UI.
- No filesystem, process, or network API is exposed to the TUI.
- `SIGTERM`/`SIGINT`: stop accepting, tell active sessions the service is
  restarting, force-close after 3 seconds, exit.

## Host key

Production path is a Fly secret, not a volume:

- `SSH_HOST_KEY_B64` is authoritative: base64 of an ed25519 PEM, generated
  offline by `pnpm --filter @portfolio/ssh-app key:generate`, then
  `fly secrets set SSH_HOST_KEY_B64=...`.
- `SSH_HOST_KEY` accepts a raw PEM for hosts that cannot use base64.
- Local development falls back to `HOST_KEY_PATH`; if missing, generate an
  ed25519 key, write it with mode `0600`, and log a warning.
- Startup logs the SHA256 fingerprint.
- Rotation is `key:generate` → `fly secrets set` → deploy. Clients see the
  standard host-key-changed warning once; the README explains it.

## Health and logging

- `GET /healthz` on `HEALTH_PORT` returns `200` with
  `{ ok: true, sessions, uptime, version }`. Used by Fly checks.
- One JSON line per event to stdout: `session_open`, `session_close`,
  `rejected`, `timeout`, `shutdown`, with session id, ip, username, duration,
  and reason. No message contents, no keystrokes.

## Build, test, deploy

- `pnpm --filter @portfolio/ssh-app dev` runs `tsx watch src/index.tsx` and
  listens on `2222` locally (`ssh -p 2222 localhost`). No privileged port is
  bound anywhere; Fly maps public 22 to container 2222.
- `pnpm --filter @portfolio/ssh-app build` uses esbuild to bundle local TS/JSX
  (node_modules external) into `dist/index.js`.
- `pnpm --filter @portfolio/ssh-app typecheck` runs `tsc --noEmit`.
- `pnpm --filter @portfolio/ssh-app test` runs Vitest:
  - config parsing and defaults,
  - PROXY v1 line parsing (TCP4/TCP6, bad lines, missing header),
  - token bucket refill and rejection,
  - registry global/per-IP caps and timer cleanup,
  - PTY stream shape and resize propagation,
  - integration: real `ssh2` client connects on an ephemeral port with no auth,
    opens a PTY shell, sees portfolio text, resizes, quits,
  - integration: the same client through a PROXY-prefixed front end is keyed to
    the forwarded IP.
- Root `biome.json` includes `ssh-app/**`; the `../` import restriction is
  disabled for `ssh-app` because it deliberately reaches `src/data`.
- Root `package.json` gains `typecheck:ssh`, `test:ssh`, and `dev:ssh` helpers.
  `pnpm-workspace.yaml` gains `packages: ['ssh-app']`.
- Docker: multi-stage `node:24-bookworm-slim`, pnpm install filtered to
  `ssh-app`, esbuild build, production-only final stage, non-root user, app
  listening on 2222.
- Fly: `ssh-app/fly.toml`, `internal_port = 2222`, public port `22` with
  `handlers = ["proxy_proto"]`, `PROXY_PROTOCOL=required`,
  `auto_stop_machines = "off"`, 512 MB shared CPU, `kill_signal = "SIGTERM"`,
  HTTP health check on 8080. Deploy from the repository root with
  `fly deploy --config ssh-app/fly.toml`.
- First-time Fly setup: create app, set `SSH_HOST_KEY_B64`, allocate dedicated
  IPv4 (`fly ips allocate-v4`) because raw port 22 is not served through shared
  IPv4.
- DNS: `ssh.gopendra.is-a.dev` A record to that IPv4. Documented, not automated.

## Definition of done

- `pnpm install` succeeds with `ssh-app` in the workspace.
- `pnpm --filter @portfolio/ssh-app typecheck`, `test`, and `build` pass.
- `ssh -p 2222 localhost` opens the TUI, navigation works, resize reflows, and
  `q` exits cleanly.
- `docker build` succeeds; the container runs as non-root, serves `/healthz`,
  and accepts an SSH session on 2222.
- PROXY v1 parsing is covered by tests, including the no-header fallback.
- `ssh-app/README.md` contains local setup, key generation, Fly deploy, DNS, and
  rotation steps.
- Live Fly provisioning and DNS are owner-run from that runbook. This
  environment has no Fly CLI, Fly account, or DNS access; a live
  `ssh ssh.gopendra.is-a.dev` check happens after the owner deploys.

## Assumptions

- Product content is the terminal portfolio described above; no AI chat in v1.
- Hostname is `ssh.gopendra.is-a.dev`; the command is shown in docs and can be
  changed without code.
- Fly.io is the reference deploy target. The Docker image works on any VPS.
- One machine, one region, no database.
- Fly CLI is not installed here, so the deliverable is deploy-ready, not
  deployed. The owner runs the final deploy commands.

## Later

- `/ssh` page on the site with the command and a short demo.
- Browser terminal sharing the same Ink app over WebSocket.
- Optional AI chat screen reusing the Neon chat backend.
- Prometheus metrics or Fly log drains if traffic justifies it.
