const COMMAND = 'ssh ssh.gopendra.is-a.dev'

const baseStyles = `
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    min-height: 100vh;
    background: #08090a;
    color: #f2f4f3;
    font-family: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    line-height: 1.6;
  }
  main { max-width: 720px; margin: 0 auto; padding: 48px 24px 64px; }
  .eyebrow { color: #8a9290; font-size: 12px; letter-spacing: 0.18em; text-transform: uppercase; }
  h1 { font-size: clamp(28px, 5vw, 44px); line-height: 1.15; margin: 12px 0 16px; }
  h2 { color: #c7f464; font-size: 14px; letter-spacing: 0.12em; margin: 40px 0 12px; text-transform: uppercase; }
  p { color: #c9cecc; margin: 0 0 12px; }
  .accent { color: #c7f464; }
  .muted { color: #8a9290; }
  .command {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    border: 1px solid #262b2e;
    background: #0e1012;
    padding: 16px 18px;
    margin: 20px 0 8px;
  }
  .command code { color: #f2f4f3; font-size: 16px; overflow-wrap: anywhere; }
  button {
    appearance: none;
    border: 1px solid #c7f464;
    background: #c7f464;
    color: #0a0b0a;
    cursor: pointer;
    font: inherit;
    font-size: 11px;
    letter-spacing: 0.12em;
    padding: 8px 12px;
    text-transform: uppercase;
    white-space: nowrap;
  }
  button.secondary { background: transparent; color: #c7f464; }
  ol { margin: 8px 0 0; padding-left: 20px; color: #c9cecc; }
  li { margin-bottom: 8px; }
  .terminal-link {
    display: inline-block;
    margin-top: 12px;
    border: 1px solid #c7f464;
    color: #c7f464;
    padding: 10px 14px;
    text-decoration: none;
    font-size: 12px;
    letter-spacing: 0.12em;
    text-transform: uppercase;
  }
  .terminal-link:hover { background: #c7f464; color: #0a0b0a; }
  footer { border-top: 1px solid #262b2e; color: #8a9290; font-size: 12px; margin-top: 48px; padding-top: 16px; }
`

const copyScriptSource = `
  for (const button of document.querySelectorAll('[data-copy]')) {
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(button.dataset.copy ?? '')
        const label = button.textContent
        button.textContent = 'Copied'
        setTimeout(() => { button.textContent = label }, 1500)
      } catch {
        button.textContent = 'Select the command'
      }
    })
  }
`

export function landingPage(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>SSH portfolio · Gopendranath Sasmal</title>
  <meta name="description" content="A portfolio you can open over SSH, or right here in your browser." />
  <style>${baseStyles}</style>
</head>
<body>
  <main>
    <div class="eyebrow">GOPENDRA / full-stack developer</div>
    <h1>This portfolio runs in a terminal.</h1>
    <p>
      Connect over SSH and you get the whole site as a terminal app:
      projects, about, contact, and a GitHub-linked AI chat.
      No password, no shell, nothing to install on the server.
    </p>

    <h2>Open it from your terminal</h2>
    <div class="command">
      <code>${COMMAND}</code>
      <button type="button" data-copy="${COMMAND}">Copy</button>
    </div>
    <p class="muted">One command. Works in any SSH client.</p>

    <h2>Never used SSH before?</h2>
    <ol>
      <li>
        Use whatever terminal you have. On Windows,
        <span class="accent">Git Bash</span> (installed with Git for Windows) or PowerShell work;
        on macOS or Linux the built-in Terminal is enough.
      </li>
      <li>Paste <code>${COMMAND}</code> and press Enter.</li>
      <li>
        The first time, it asks whether to trust the host fingerprint.
        Type <span class="accent">yes</span> and press Enter.
      </li>
      <li>That is it. Use the arrow keys or numbers 1-6 to move around, and <code>q</code> to quit.</li>
    </ol>

    <h2>No terminal handy?</h2>
    <p>Open the same terminal app in your browser instead.</p>
    <a class="terminal-link" href="/terminal">Open terminal in browser</a>

    <footer>ssh.gopendra.is-a.dev · also at gopendra.is-a.dev</footer>
  </main>
  <script src="/copy.js" defer></script>
</body>
</html>`
}

export function terminalPage(): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Terminal · Gopendranath Sasmal</title>
  <link rel="stylesheet" href="/terminal.css" />
  <style>
    html, body { height: 100%; }
    body { margin: 0; background: #08090a; color: #f2f4f3; display: flex; flex-direction: column; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
    header { display: flex; align-items: center; justify-content: space-between; gap: 12px; border-bottom: 1px solid #262b2e; padding: 8px 12px; font-size: 12px; }
    #status { color: #8a9290; }
    #status.live { color: #c7f464; }
    #terminal { flex: 1; min-height: 0; padding: 8px; }
    #terminal .xterm { height: 100%; }
    button { appearance: none; background: transparent; border: 1px solid #262b2e; color: #c7f464; cursor: pointer; font: inherit; font-size: 11px; padding: 4px 10px; text-transform: uppercase; letter-spacing: 0.1em; }
    button:hover { border-color: #c7f464; }
    @media (max-width: 600px) { header { font-size: 10px; } }
  </style>
</head>
<body>
  <header>
    <span><span id="host">ssh.gopendra.is-a.dev</span> <span id="status">connecting…</span></span>
    <button type="button" id="reconnect">Reconnect</button>
  </header>
  <div id="terminal"></div>
  <script type="module" src="/terminal.js"></script>
</body>
</html>`
}

export function copyScript(): string {
  return copyScriptSource
}
