export const SSH_PAIR_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export const SSH_PAIR_CODE_LENGTH = 8

export function normalizeSshPairCode(input: string): string | null {
  let normalized = ''

  for (const character of input) {
    const upper = character.toUpperCase()
    if (SSH_PAIR_CODE_ALPHABET.includes(upper)) {
      normalized += upper
      continue
    }
    if (!/[A-Z0-9]/.test(upper)) {
      continue
    }
    return null
  }

  return normalized.length === SSH_PAIR_CODE_LENGTH ? normalized : null
}

export function formatSshPairCode(code: string): string {
  return `${code.slice(0, 4)}-${code.slice(4)}`
}
