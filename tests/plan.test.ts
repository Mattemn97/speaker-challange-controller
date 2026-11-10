import { describe, expect, it } from 'vitest';
import { buildPlan, drawNews, formatTime, pickDistinct, randInt } from '../src/shared/plan';
import { DEFAULT_SETTINGS, normalizeSettings, parseNews, type Settings } from '../src/shared/settings';

const seq = (...vals: number[]) => { let i = 0; return () => vals[i++ % vals.length]; };
const s = (patch: Partial<Settings> = {}): Settings => ({ ...structuredClone(DEFAULT_SETTINGS), ...patch });

describe('randInt', () => {
  it('resta negli estremi inclusi', () => {
    expect(randInt(3, 7, () => 0)).toBe(3);
    expect(randInt(3, 7, () => 0.9999)).toBe(7);
    expect(randInt(7, 3, () => 0)).toBe(3);
  });
});

describe('buildPlan', () => {
  it('articolo: preparazione al volume pieno, poi prova sul sottofondo', () => {
    const p = buildPlan('articolo', s(), () => 0);
    expect(p.phases.map((x) => [x.kind, x.sec, x.volume])).toEqual([['prep', 15, 'max'], ['prova', 90, 'min']]);
    expect(p.totalSec).toBe(105);
    expect(p.tracks).toBe(1);
  });

  it('senza preparazione la prova avvia direttamente il brano', () => {
    const p = buildPlan('intervista', s({ prepSec: 0 }));
    expect(p.phases).toHaveLength(1);
    expect(p.phases[0]).toMatchObject({ kind: 'prova', sec: 180, track: 0 });
  });

  it('improvvisazione: la notizia cade dentro la prova', () => {
    const p = buildPlan('improvvisazione', s({ improvvisazione: { tot: 30, newsMin: 55, newsMax: 65 } }), () => 0.5);
    const prova = p.phases.find((x) => x.kind === 'prova')!;
    expect(prova.newsAt).toBe(25); // tot - 5
    expect(prova.newsAt!).toBeLessThan(prova.sec);
  });

  it('back2back: due brani e fasi che sommano alla durata totale', () => {
    for (const r of [0, 0.3, 0.7, 0.9999]) {
      const p = buildPlan('back2back', s(), seq(r));
      expect(p.tracks).toBe(2);
      expect(p.phases.map((x) => x.kind)).toEqual(['brano', 'transizione', 'brano']);
      expect(p.totalSec).toBe(90);
      expect(p.phases.every((x) => x.sec >= 1)).toBe(true);
      expect(p.phases[2].track).toBe(1);
    }
  });

  it('back2back regge durate molto corte', () => {
    const p = buildPlan('back2back', s({ back2back: { tot: 10, lowMin: 45, lowMax: 60 } }), () => 0.5);
    expect(p.totalSec).toBe(10);
    expect(p.phases.every((x) => x.sec >= 1)).toBe(true);
  });
});

describe('notizie', () => {
  it('estrae una notizia e la toglie dall\'elenco', () => {
    const r = drawNews(['a', 'b', 'c'], () => 0.5)!;
    expect(r.news).toBe('b');
    expect(r.rest).toEqual(['a', 'c']);
    expect(drawNews([])).toBeNull();
  });
  it('legge news.txt ignorando righe vuote e a capo di Windows', () => {
    expect(parseNews('uno\r\n\r\n due \ntre\n')).toEqual(['uno', 'due', 'tre']);
  });
});

describe('impostazioni', () => {
  it('scarta valori non validi e corregge intervalli invertiti', () => {
    const n = normalizeSettings({ volMax: 3, prepSec: 'x', articolo: { min: 200, max: 100 }, news: ['ok', '', 4] });
    expect(n.volMax).toBe(1);
    expect(n.prepSec).toBe(15);
    expect(n.articolo).toEqual({ min: 100, max: 200 });
    expect(n.news).toEqual(['ok']);
  });
});

it('formatTime', () => {
  expect(formatTime(0)).toBe('00:00');
  expect(formatTime(89.2)).toBe('01:30');
  expect(formatTime(-3)).toBe('00:00');
});

it('pickDistinct non ripete elementi', () => {
  const r = pickDistinct([1, 2, 3], 2, () => 0);
  expect(new Set(r).size).toBe(2);
});
