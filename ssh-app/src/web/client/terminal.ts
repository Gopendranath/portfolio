import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'

function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id)
  if (!element) {
    throw new Error(`Terminal page is missing #${id}`)
  }
  return element
}

const container = requireElement('terminal')
const host = requireElement('host')
const status = requireElement('status')
const reconnect = requireElement('reconnect')

host.textContent = window.location.host

const terminal = new Terminal({
  cursorBlink: true,
  fontFamily: '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontSize: 14,
  lineHeight: 1.2,
  scrollback: 2000,
  theme: {
    background: '#08090a',
    foreground: '#f2f4f3',
    cursor: '#c7f464',
    cursorAccent: '#08090a',
    selectionBackground: '#262b2e',
    black: '#08090a',
    brightBlack: '#8a9290',
    green: '#c7f464',
    brightGreen: '#c7f464',
    white: '#f2f4f3',
    brightWhite: '#ffffff',
  },
})

const fit = new FitAddon()
terminal.loadAddon(fit)
terminal.open(container)
fit.fit()
terminal.focus()

let socket: WebSocket | null = null

function send(message: object): void {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(message))
  }
}

function setStatus(text: string, live: boolean): void {
  status.textContent = text
  status.classList.toggle('live', live)
}

function sendSize(): void {
  send({ type: 'resize', cols: terminal.cols, rows: terminal.rows })
}

function connect(): void {
  socket?.close()
  setStatus('connecting…', false)

  const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws'
  const next = new WebSocket(`${scheme}://${window.location.host}/ws`)
  socket = next

  next.addEventListener('open', () => {
    setStatus('connected', true)
    fit.fit()
    sendSize()
    terminal.focus()
  })

  next.addEventListener('message', (event) => {
    if (typeof event.data === 'string') {
      terminal.write(event.data)
    }
  })

  next.addEventListener('close', () => {
    if (socket === next) {
      setStatus('disconnected · press Reconnect', false)
    }
  })

  next.addEventListener('error', () => {
    setStatus('connection error · press Reconnect', false)
  })
}

terminal.onData((data) => send({ type: 'input', data }))
terminal.onResize(() => sendSize())

new ResizeObserver(() => {
  fit.fit()
}).observe(container)

window.addEventListener('resize', () => {
  fit.fit()
})

reconnect.addEventListener('click', () => {
  terminal.reset()
  connect()
})

connect()
