import type { AppConfig } from '../config.ts'

export interface ChatAppConfig {
  readonly apiUrl: string | undefined
  readonly pairUrl: string
  readonly pairingSecret: string | undefined
  readonly maxMessages: number
}

export function toChatConfig(config: AppConfig): ChatAppConfig {
  return {
    apiUrl: config.chatApiUrl,
    pairUrl: config.sshPairUrl,
    pairingSecret: config.sshPairingSecret,
    maxMessages: config.chatMaxMessages,
  }
}
