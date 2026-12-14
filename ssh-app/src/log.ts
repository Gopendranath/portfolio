export type LogFields = Record<string, unknown>

export interface Logger {
  info(event: string, fields?: LogFields): void
  error(event: string, fields?: LogFields): void
}

export function createLogger(stream: NodeJS.WritableStream = process.stdout): Logger {
  const write = (level: 'info' | 'error', event: string, fields: LogFields = {}): void => {
    stream.write(
      `${JSON.stringify({
        ts: new Date().toISOString(),
        level,
        event,
        ...fields,
      })}\n`,
    )
  }

  return {
    info: (event, fields) => write('info', event, fields),
    error: (event, fields) => write('error', event, fields),
  }
}
