# SSH Portfolio App

A real SSH endpoint that serves a terminal version of the portfolio. Any
username, no password, no shell.

```bash
ssh ssh.gopendra.is-a.dev
```

The app listens on `2222` inside its container; Fly maps public port `22` to it.
It is a separate service from the Vercel site.

## Local development

```bash
pnpm install
pnpm dev:ssh
```

In a second terminal:

```bash
ssh -p 2222 localhost
```

The first run generates `ssh-app/host.key`. The key is gitignored. Use
`q` or `Ctrl+C` to leave the TUI.

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `SSH_PORT` | `2222` | Listen port |
| `SSH_HOST` | `0.0.0.0` | Listen address |
| `PROXY_PROTOCOL` | `off` | `off`, `optional`, or `required` |
| `MAX_SESSIONS` | `16` | Global concurrent shells |
| `MAX_SESSIONS_PER_IP` | `3` | Per-IP shells |
| `AUTH_TIMEOUT_MS` | `30000` | Handshake deadline |
| `IDLE_TIMEOUT_MS` | `300000` | No-input deadline |
| `SESSION_TIMEOUT_MS` | `1200000` | Hard session cap |
| `RATE_LIMIT_MAX` | `10` | New connections per IP per window |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate window |
| `HEALTH_PORT` | `8080` | `/healthz` port |
| `HEALTH_HOST` | `0.0.0.0` | Health listen address |
| `WEB_PORT` | `8081` | Browser landing page and terminal port |
| `WEB_HOST` | `0.0.0.0` | Browser listen address |
| `HOST_KEY_PATH` | `./host.key` | Local key fallback |
| `SSH_HOST_KEY_B64` | unset | Base64 ed25519 PEM; preferred in production |
| `SSH_HOST_KEY` | unset | Raw PEM fallback |
| `CHAT_API_URL` | unset | Chat API base URL; chat tab is unavailable when unset |
| `SSH_PAIR_URL` | `https://gopendra.is-a.dev/ssh` | Pairing page printed in the TUI |
| `SSH_PAIRING_SECRET` | unset | Bearer secret for pairing start; must match the function |
| `CHAT_MAX_MESSAGES` | `20` | Client-side sends per SSH session |
| `LOG_LEVEL` | `info` | `info` or `debug` |
| `APP_VERSION` | `dev` | Reported by `/healthz` |

Set `PROXY_PROTOCOL=required` only behind Fly or another trusted TCP proxy.
Fly's proxy hides the client IP unless the PROXY v1 line is parsed.

## Browser access

The same app is served over HTTP on `WEB_PORT`:

- `/` explains SSH, shows `ssh ssh.gopendra.is-a.dev`, tells first-time users to
  type `yes` at the host fingerprint prompt, and points Windows users at Git Bash
  or any SSH client.
- `/terminal` runs the same Ink TUI in the browser with xterm.js over a
  WebSocket. Chat pairing works there too.

Browser sessions share the same per-IP and global caps, idle timeout, session
cap, and rate limit as SSH sessions. Run `pnpm --filter @portfolio/ssh-app build`
before using the browser terminal locally; it bundles the client and copies the
xterm stylesheet into `dist/web`.

## Chat

The chat tab is a client of the website's existing chat API. It does not have
its own database or identity system.

1. The TUI calls the pairing start endpoint and prints the pairing page URL and
   an eight-character code.
2. Open `SSH_PAIR_URL` on the website, sign in with GitHub, and enter the code.
3. The TUI polls with its private pairing secret, receives a short-lived signed
   token, and uses the assistant and history endpoints.

The token lasts 20 minutes, matches the SSH session cap, and is kept in memory.
Pairing codes expire after 10 minutes.

Inside the chat tab:

- `Tab` switches between the AI assistant and the thread to Gopendranath.
- `PageUp` opens the assistant conversation history; `↑/↓` selects, Enter opens,
  Esc closes.
- `Ctrl+N` starts a new assistant chat.
- `r` reloads the current thread, and `Ctrl+C` quits the app.

Assistant conversations and the owner thread are the same data the website
uses, so history is shared across both.

Local chat requires the root `.env.local` secrets `SSH_CHAT_JWT_SECRET` and
`SSH_PAIRING_SECRET` plus the same pairing secret in the SSH process:

```bash
CHAT_API_URL=http://localhost:8787 \
SSH_PAIR_URL=http://localhost:5173/ssh \
SSH_PAIRING_SECRET=... \
pnpm dev:ssh
```

If `CHAT_API_URL` or `SSH_PAIRING_SECRET` is missing, the Chat tab shows an
unavailable notice and the rest of the TUI works normally.

## Host key

Generate a key once:

```bash
pnpm --silent --filter @portfolio/ssh-app key:generate
```

Store the output as a Fly secret:

```bash
fly secrets set SSH_HOST_KEY_B64="$(pnpm --silent --filter @portfolio/ssh-app key:generate)" -a gopendra-ssh
```

The startup log prints the fingerprint. Verify it against the client prompt:

```bash
ssh-keyscan ssh.gopendra.is-a.dev | ssh-keygen -lf -
```

Losing the key makes every client report a changed host key. Rotation is:
generate a new key, set the secret, deploy, then tell users to accept the new
fingerprint once.

## Docker

From the repository root:

```bash
docker build -f ssh-app/Dockerfile -t portfolio-ssh .
docker run --rm -p 2222:2222 -p 8080:8080 portfolio-ssh
curl http://127.0.0.1:8080/healthz
ssh -p 2222 localhost
```

The container runs as a non-root user. The image generates a temporary host key
if no secret is provided, so pass `SSH_HOST_KEY_B64` for anything persistent.

## Fly.io deployment

The app runs at `ssh.gopendra.is-a.dev` in the `gopendra-ssh` app. Deploys are
automatic: `.github/workflows/deploy-ssh.yml` deploys every push to `main` that
touches the SSH app or the source files copied into its image. Store an
app-scoped token as the `FLY_API_TOKEN` repository secret:

```bash
fly tokens create deploy -a gopendra-ssh
```

First-time setup:

```bash
fly auth login
fly apps create gopendra-ssh
fly ips allocate-v4 -a gopendra-ssh
fly secrets set SSH_HOST_KEY_B64="$(pnpm --silent --filter @portfolio/ssh-app key:generate)" -a gopendra-ssh
fly secrets set CHAT_API_URL="<functions-base-url>" SSH_PAIRING_SECRET="<pairing-secret>" -a gopendra-ssh
fly deploy . --config ssh-app/fly.toml --yes --ha=false
fly status -a gopendra-ssh
```

Set `SSH_CHAT_JWT_SECRET` and the same `SSH_PAIRING_SECRET` in the Neon
function environment, apply `005_ssh_pairings.sql`, and deploy the website with
`/ssh` before enabling terminal chat.

Port 22 needs a **dedicated IPv4** because Fly's shared IPv4 only serves ports
80/443 or TLS-wrapped TCP. The machine is a 512 MB shared CPU with auto-stop
disabled so SSH connections do not hit a cold start.

Point DNS at that IPv4:

```text
ssh.gopendra.is-a.dev.  A     37.16.11.219
ssh.gopendra.is-a.dev.  AAAA  2a09:8280:1::253:cc27:0
```

The web service maps Fly ports 80/443 to `WEB_PORT`, so browsers get the
landing page and the in-browser terminal. Issue the certificate once:

```bash
fly certs add ssh.gopendra.is-a.dev -a gopendra-ssh
fly certs show ssh.gopendra.is-a.dev -a gopendra-ssh
```

Fly validates over HTTP on port 80 and renews the ACME certificate
automatically before it expires. Renewal needs the DNS record and the running
app on port 80; no cron job or manual step is involved. Keep the machine always
running (`auto_stop_machines = "off"`).

Validation also needs an AAAA record (or a `_fly-ownership` TXT record) to prove
ownership. The certificate is issued, so <https://ssh.gopendra.is-a.dev> serves
browser access directly; <https://gopendra-ssh.fly.dev> remains the Fly-provided
fallback.

Then verify:

```bash
ssh -o StrictHostKeyChecking=accept-new ssh.gopendra.is-a.dev
curl -I https://ssh.gopendra.is-a.dev
fly logs -a gopendra-ssh
```

The HTTP health check is private to Fly; use `fly logs` and `fly status` for
production checks.

## Safety model

- Accepts `none` and any password. Only `shell` sessions are accepted.
- Rejects `exec`, `sftp`, X11, agent forwarding, TCP forwarding, and stream-local
  forwarding.
- No shell or filesystem API is exposed to the TUI. The only outbound network
  calls are the configured chat API and pairing endpoints.
- Chat requires a GitHub pairing; messages use the same user identity, AI
  eligibility, and rate limits as the website. Pairing codes and tokens are
  kept in memory and never logged.
- Per-IP and global connection caps, a connection rate limit, an auth deadline,
  an idle timeout, and a hard session timeout are always active.
- Logs are JSON lines with session id, IP, sanitized username, duration, and
  reason. Keystrokes and screen contents are never logged.

## Troubleshooting

- **`Connection closed by remote host` immediately:** check `fly logs`. A
  per-IP/global cap, rate limit, or missing PROXY header is the usual cause.
- **`Host key verification failed`:** the `SSH_HOST_KEY_B64` secret changed or
  was missing. Compare the startup fingerprint with `ssh-keyscan`.
- **TUI renders but keys do nothing:** the client must allocate a PTY; this is
  the default for interactive `ssh`, but `ssh -T` will not.
- **First connection is slow on Fly:** `auto_stop_machines` must stay `"off"`.

Live Fly provisioning and DNS remain owner-run.
