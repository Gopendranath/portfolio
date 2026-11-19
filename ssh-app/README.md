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
| `HOST_KEY_PATH` | `./host.key` | Local key fallback |
| `SSH_HOST_KEY_B64` | unset | Base64 ed25519 PEM; preferred in production |
| `SSH_HOST_KEY` | unset | Raw PEM fallback |
| `LOG_LEVEL` | `info` | `info` or `debug` |
| `APP_VERSION` | `dev` | Reported by `/healthz` |

Set `PROXY_PROTOCOL=required` only behind Fly or another trusted TCP proxy.
Fly's proxy hides the client IP unless the PROXY v1 line is parsed.

## Host key

Generate a key once:

```bash
pnpm --silent --filter @portfolio/ssh-app key:generate
```

Store the output as a Fly secret:

```bash
fly secrets set SSH_HOST_KEY_B64="$(pnpm --silent --filter @portfolio/ssh-app key:generate)" -a portfolio-ssh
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

These steps are owner-run; the repository is deploy-ready but not deployed from
this environment.

```bash
fly auth login
fly apps create portfolio-ssh
fly ips allocate-v4 -a portfolio-ssh
fly secrets set SSH_HOST_KEY_B64="$(pnpm --silent --filter @portfolio/ssh-app key:generate)" -a portfolio-ssh
fly deploy --config ssh-app/fly.toml
fly status -a portfolio-ssh
```

Port 22 needs a **dedicated IPv4** because Fly's shared IPv4 only serves ports
80/443 or TLS-wrapped TCP. The machine is a 512 MB shared CPU with auto-stop
disabled so SSH connections do not hit a cold start.

Point DNS at that IPv4:

```text
ssh.gopendra.is-a.dev.  A  <dedicated IPv4>
```

Then verify:

```bash
ssh -o StrictHostKeyChecking=accept-new ssh.gopendra.is-a.dev
fly logs -a portfolio-ssh
```

The HTTP health check is private to Fly; use `fly logs` and `fly status` for
production checks.

## Safety model

- Accepts `none` and any password. Only `shell` sessions are accepted.
- Rejects `exec`, `sftp`, X11, agent forwarding, TCP forwarding, and stream-local
  forwarding.
- No shell, filesystem, or network API is exposed to the TUI.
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
