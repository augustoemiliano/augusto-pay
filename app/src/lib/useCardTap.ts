import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform } from 'react-native';

export type TapState = 'checking' | 'ready' | 'off' | 'unsupported';

type NfcModule = typeof import('react-native-nfc-manager');

// Loaded lazily: the native module only exists in a real build, not in Expo Go or on web.
function loadNfc(): NfcModule | null {
  if (Platform.OS === 'web') return null;
  try {
    return require('react-native-nfc-manager') as NfcModule;
  } catch {
    return null;
  }
}

/**
 * Waits for a contactless card to touch the phone and calls `onCard`.
 * It only notices that a card is there; no card data is read.
 */
export function useCardTap(onCard: () => void, enabled = true) {
  const [state, setState] = useState<TapState>('checking');
  const cb = useRef(onCard);
  cb.current = onCard;
  const current = useRef<TapState>('checking');
  current.current = state;

  useEffect(() => {
    if (!enabled) return;
    const nfc = loadNfc();
    if (!nfc) {
      setState('unsupported');
      return;
    }
    const { default: NfcManager, NfcTech } = nfc;
    let alive = true;

    const listen = async () => {
      try {
        if (!(await NfcManager.isSupported())) return alive && setState('unsupported');
        await NfcManager.start();
        if (!(await NfcManager.isEnabled())) return alive && setState('off');
        if (!alive) return;
        setState('ready');
        await NfcManager.requestTechnology([NfcTech.IsoDep, NfcTech.NfcA]);
        if (alive) cb.current();
      } catch {
        // Canceled when leaving the screen, or the card moved away too fast.
      } finally {
        NfcManager.cancelTechnologyRequest().catch(() => {});
      }
    };

    listen();
    // Coming back from the settings screen: check again in case NFC was turned on.
    const sub = AppState.addEventListener('change', (s) => s === 'active' && current.current === 'off' && listen());
    return () => {
      alive = false;
      sub.remove();
      NfcManager.cancelTechnologyRequest().catch(() => {});
    };
  }, [enabled]);

  const openSettings = () => {
    const nfc = loadNfc();
    nfc ? nfc.default.goToNfcSetting().catch(() => Linking.openSettings()) : Linking.openSettings();
  };

  return { state, openSettings };
}
