// Piano di una prova: una sequenza di fasi calcolata in anticipo, senza audio né DOM,
// così la logica dei tempi è la stessa per web e desktop ed è testabile.
import type { ModeId, Settings } from './settings';

export type PhaseKind = 'prep' | 'prova' | 'brano' | 'transizione';

export interface Phase {
  kind: PhaseKind;
  label: string;
  /** durata in secondi */
  sec: number;
  /** indice del brano da suonare (0 o 1); undefined = continua il brano corrente */
  track?: number;
  /** volume di arrivo del brano all'inizio della fase */
  volume: 'max' | 'min';
  /** secondo della fase in cui mostrare la notizia lampo */
  newsAt?: number;
}

export interface Plan {
  mode: ModeId;
  /** quanti brani servono */
  tracks: 1 | 2;
  phases: Phase[];
  totalSec: number;
}

export type Rng = () => number;

export function randInt(min: number, max: number, rng: Rng = Math.random): number {
  const lo = Math.ceil(Math.min(min, max));
  const hi = Math.floor(Math.max(min, max));
  return lo + Math.floor(rng() * (hi - lo + 1));
}

export function buildPlan(mode: ModeId, s: Settings, rng: Rng = Math.random): Plan {
  const phases: Phase[] = [];
  const prep = (): Phase => ({ kind: 'prep', label: 'Preparazione', sec: s.prepSec, track: 0, volume: 'max' });

  switch (mode) {
    case 'articolo': {
      if (s.prepSec > 0) phases.push(prep());
      phases.push({ kind: 'prova', label: 'Esponi l\'articolo', sec: randInt(s.articolo.min, s.articolo.max, rng), track: s.prepSec > 0 ? undefined : 0, volume: 'min' });
      break;
    }
    case 'intervista': {
      if (s.prepSec > 0) phases.push(prep());
      phases.push({ kind: 'prova', label: 'Intervista in corso', sec: s.intervista.tot, track: s.prepSec > 0 ? undefined : 0, volume: 'min' });
      break;
    }
    case 'improvvisazione': {
      if (s.prepSec > 0) phases.push(prep());
      const tot = s.improvvisazione.tot;
      // la notizia deve cadere dentro la prova, lasciando almeno 5 secondi per reagire
      const newsAt = Math.min(Math.max(1, tot - 5), randInt(s.improvvisazione.newsMin, s.improvvisazione.newsMax, rng));
      phases.push({ kind: 'prova', label: 'Improvvisa', sec: tot, track: s.prepSec > 0 ? undefined : 0, volume: 'min', newsAt });
      break;
    }
    case 'back2back': {
      // Come nella versione Python: si sceglie un "tempo basso" casuale; metà di questo
      // è la transizione in cui lo speaker parla sul tappeto abbassato. Qui le tre fasi
      // sommano esattamente alla durata totale impostata.
      const tot = s.back2back.tot;
      const low = randInt(s.back2back.lowMin, s.back2back.lowMax, rng);
      const half = Math.max(1, Math.min(Math.floor(low / 2), Math.floor(tot / 2) - 1));
      const part1 = Math.max(1, Math.floor(tot / 2) - half);
      const part2 = Math.max(1, tot - part1 - half);
      phases.push({ kind: 'brano', label: 'Brano A', sec: part1, track: 0, volume: 'max' });
      phases.push({ kind: 'transizione', label: 'Transizione: parla!', sec: half, volume: 'min' });
      phases.push({ kind: 'brano', label: 'Brano B', sec: part2, track: 1, volume: 'max' });
      break;
    }
  }
  return {
    mode,
    tracks: mode === 'back2back' ? 2 : 1,
    phases,
    totalSec: phases.reduce((t, p) => t + p.sec, 0),
  };
}

/** Sceglie n elementi diversi a caso (n <= lunghezza). */
export function pickDistinct<T>(items: T[], n: number, rng: Rng = Math.random): T[] {
  const pool = [...items];
  const out: T[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return out;
}

/** Estrae una notizia a caso e restituisce anche l'elenco senza di essa. */
export function drawNews(news: string[], rng: Rng = Math.random): { news: string; rest: string[] } | null {
  if (!news.length) return null;
  const i = Math.floor(rng() * news.length);
  return { news: news[i], rest: news.filter((_, j) => j !== i) };
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
