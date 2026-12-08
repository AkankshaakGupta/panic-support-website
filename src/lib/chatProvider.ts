/**
 * AI chat provider choice: keyless (Pollinations) or own API key
 * (OpenRouter). The choice is stored on this device only.
 *
 * Default: if the user already saved their own OpenRouter key, keep
 * own-key mode so existing behaviour does not change. Otherwise default
 * to keyless so the chat works immediately without a key.
 */
import { getStoredKey } from '../hooks/useSyncedSettings';

export type ChatProvider = 'keyless' | 'own-key';

const PROVIDER_STORAGE = 'psw_chat_provider';

export function getChatProvider(): ChatProvider {
  try {
    const saved = localStorage.getItem(PROVIDER_STORAGE);
    if (saved === 'keyless' || saved === 'own-key') return saved;
  } catch {
    /* storage unavailable */
  }
  return getStoredKey().length > 0 ? 'own-key' : 'keyless';
}

export function setChatProvider(provider: ChatProvider) {
  try {
    localStorage.setItem(PROVIDER_STORAGE, provider);
  } catch {
    /* storage unavailable */
  }
}
