// biome-ignore-all lint/suspicious/noControlCharactersInRegex: sanitizing terminal escapes and control bytes is the purpose of this module
const ANSI_SEQUENCE = /(?:\u001b\[[0-?]*[ -/]*[@-~])|(?:\u001b\][^\u0007]*(?:\u0007|\u001b\\))/g
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f]/g
const MAX_USERNAME_LENGTH = 32

export function sanitizeUsername(raw: string): string {
  const clean = raw.replace(ANSI_SEQUENCE, '').replace(CONTROL_CHARACTERS, '').trim()
  if (clean === '') {
    return 'guest'
  }
  return clean.slice(0, MAX_USERNAME_LENGTH)
}
