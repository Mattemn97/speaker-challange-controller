// Messaggi tra regia e display. Le due pagine possono stare in finestre o schermi diversi
// dello stesso browser (o dell'app desktop): BroadcastChannel le tiene sincronizzate.
import type { ModeId } from './settings';
import type { PhaseKind } from './plan';

export interface LiveState {
  status: 'idle' | 'running' | 'done' | 'stopped';
  mode: ModeId | null;
  modeLabel: string;
  phaseKind: PhaseKind | null;
  phaseLabel: string;
  phaseIndex: number;
  phaseCount: number;
  /** secondi rimanenti della fase */
  remaining: number;
  /** durata della fase */
  phaseSec: number;
  /** secondi rimanenti dell'intera prova */
  totalRemaining: number;
  track: string;
  nextTrack: string;
  news: string | null;
}

export const IDLE_STATE: LiveState = {
  status: 'idle',
  mode: null,
  modeLabel: '',
  phaseKind: null,
  phaseLabel: 'In attesa della regia',
  phaseIndex: 0,
  phaseCount: 0,
  remaining: 0,
  phaseSec: 0,
  totalRemaining: 0,
  track: '',
  nextTrack: '',
  news: null,
};

export type Message =
  | { type: 'state'; state: LiveState }
  /** il display appena aperto chiede lo stato attuale */
  | { type: 'hello' };

const NAME = 'speaker-challenge-v2';

export function openChannel(onMessage: (m: Message) => void): { send: (m: Message) => void; close: () => void } {
  if (!('BroadcastChannel' in window)) {
    return { send: () => {}, close: () => {} };
  }
  const ch = new BroadcastChannel(NAME);
  ch.onmessage = (e: MessageEvent<Message>) => onMessage(e.data);
  return { send: (m) => ch.postMessage(m), close: () => ch.close() };
}
