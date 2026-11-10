// Esegue un piano di prova: avanza le fasi con un orologio senza deriva, gestisce volumi,
// cambi di brano, notizia lampo e gong, e pubblica lo stato per regia e display.
import { AudioEngine } from './audio';
import type { LiveState } from './channel';
import { IDLE_STATE } from './channel';
import type { Plan } from './plan';
import { MODES, type Settings } from './settings';
import type { Track } from './library';
import { log } from './log';

export interface RunOptions {
  plan: Plan;
  tracks: Track[];
  settings: Settings;
  /** notizia già estratta per l'improvvisazione (o null) */
  news: string | null;
  onState: (s: LiveState) => void;
}

export class Runner {
  private audio = new AudioEngine();
  private tick: number | null = null;
  private openUrls: { url: string; track: Track }[] = [];
  /** cambia a ogni avvio o stop: una prova vecchia si accorge di essere stata superata */
  private runId = 0;
  state: LiveState = { ...IDLE_STATE };

  get running(): boolean {
    return this.state.status === 'running';
  }

  async start(o: RunOptions): Promise<void> {
    this.stop(false);
    const id = this.runId;
    const alive = () => id === this.runId;
    const { plan, tracks, settings } = o;
    const modeLabel = MODES.find((m) => m.id === plan.mode)?.label ?? plan.mode;
    const vol = (v: 'max' | 'min') => (v === 'max' ? settings.volMax : settings.volMin);
    const end = log.time('prova', `Prova ${modeLabel} (${plan.totalSec}s)`);
    log.info('prova', `Avvio ${modeLabel}`, { fasi: plan.phases.map((p) => `${p.label} ${p.sec}s`), brani: tracks.map((t) => t.name) });

    let totalLeft = plan.totalSec;
    const emit = (patch: Partial<LiveState>) => {
      if (!alive()) return;
      this.state = { ...this.state, ...patch };
      o.onState(this.state);
    };
    emit({ ...IDLE_STATE, status: 'running', mode: plan.mode, modeLabel, phaseCount: plan.phases.length, totalRemaining: totalLeft });

    try {
      let currentTrack = -1;
      for (let i = 0; i < plan.phases.length; i++) {
        const p = plan.phases[i];
        if (!alive()) return;
        // cambio brano se la fase lo richiede
        if (p.track !== undefined && p.track !== currentTrack) {
          if (currentTrack >= 0) await this.audio.fadeTo(0, settings.fadeSec);
          const t = tracks[p.track];
          const url = await t.open();
          this.openUrls.push({ url, track: t });
          await this.audio.load(url, t.name);
          await this.audio.play();
          currentTrack = p.track;
        }
        if (!alive()) return;
        const later = plan.phases.slice(i + 1).find((x) => x.track !== undefined && x.track !== currentTrack);
        emit({
          phaseKind: p.kind,
          phaseLabel: p.label,
          phaseIndex: i,
          phaseSec: p.sec,
          remaining: p.sec,
          track: tracks[currentTrack]?.name ?? '',
          nextTrack: later ? tracks[later.track!].name : '',
        });
        log.info('prova', `Fase ${i + 1}/${plan.phases.length}: ${p.label} (${p.sec}s)`);
        void this.audio.fadeTo(vol(p.volume), settings.fadeSec);

        await this.countdown(p.sec, (left, elapsed) => {
          const patch: Partial<LiveState> = { remaining: left, totalRemaining: totalLeft - (p.sec - left) };
          if (p.newsAt !== undefined && elapsed >= p.newsAt && !this.state.news && o.news) {
            patch.news = o.news;
            log.info('prova', 'Notizia lampo mostrata');
          }
          emit(patch);
        });
        totalLeft -= p.sec;
      }
      if (!alive()) return;
      await this.audio.fadeTo(0, settings.fadeSec);
      this.audio.stop();
      this.audio.gong();
      emit({ status: 'done', phaseKind: null, phaseLabel: 'Prova completata', remaining: 0, totalRemaining: 0 });
      end();
    } catch (err) {
      // fermata o sostituita da un'altra prova mentre partiva: niente da segnalare
      if (!alive() || (err as Error).name === 'AbortError') {
        log.debug('prova', `Avvio di ${modeLabel} annullato`);
        return;
      }
      log.error('prova', `Prova interrotta da un errore: ${(err as Error).message}`, (err as Error).stack);
      emit({ status: 'stopped', phaseLabel: (err as Error).message });
      this.stop(false);
      throw err;
    } finally {
      if (alive()) this.releaseUrls();
    }
  }

  /** Ferma tutto. */
  stop(publish = true, onState?: (s: LiveState) => void): void {
    this.runId++;
    if (this.tick !== null) {
      clearInterval(this.tick);
      this.tick = null;
    }
    this.resolveCountdown?.();
    this.audio.stop();
    this.releaseUrls();
    if (publish && this.state.status === 'running') {
      log.info('prova', 'Prova fermata dalla regia');
      this.state = { ...this.state, status: 'stopped', phaseLabel: 'Prova fermata', remaining: 0 };
      onState?.(this.state);
    }
  }

  private resolveCountdown: (() => void) | null = null;

  private countdown(sec: number, onTick: (left: number, elapsed: number) => void): Promise<void> {
    return new Promise((resolve) => {
      const start = performance.now();
      let lastShown = -1;
      this.resolveCountdown = resolve;
      this.tick = window.setInterval(() => {
        const elapsed = (performance.now() - start) / 1000;
        const left = Math.max(0, sec - elapsed);
        const shown = Math.ceil(left);
        if (shown !== lastShown) {
          lastShown = shown;
          onTick(shown, Math.floor(elapsed));
        }
        if (left <= 0) {
          clearInterval(this.tick!);
          this.tick = null;
          this.resolveCountdown = null;
          resolve();
        }
      }, 100);
    });
  }

  private releaseUrls(): void {
    for (const { url, track } of this.openUrls) track.release?.(url);
    this.openUrls = [];
  }
}
