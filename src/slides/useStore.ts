// Shared bits of the editor UI: the platform key label and the store hook.
import { useSyncExternalStore } from 'react';
import { DeckStore } from './store';

export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);
export const MOD = isMac ? '⌘' : 'Ctrl+';

export function useStore(s: DeckStore) { useSyncExternalStore(s.subscribe, s.getVersion); return s; }
