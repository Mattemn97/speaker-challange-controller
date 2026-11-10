// Motore audio: un brano alla volta con dissolvenze, più il gong di fine prova.
// Equivale all'AudioEngine (pygame.mixer) della versione Python.
import { log } from './log';

export class AudioEngine {
  private el = new Audio();
  private fadeTimer: number | null = null;
  private ctx: AudioContext | null = null;

  async load(url: string, name: string): Promise<void> {
    this.cancelFade();
    this.el.pause();
    this.el.src = url;
    this.el.loop = true;
    this.el.volume = 0;
    log.info('audio', `Brano caricato: ${name}`);
  }

  async play(): Promise<void> {
    let timer = 0;
    // play() può restare in attesa per sempre (file illeggibile, scheda mai mostrata):
    // meglio un errore chiaro che una regia bloccata "in onda"
    const timeout = new Promise<never>((_, reject) => {
      timer = window.setTimeout(() => reject(Object.assign(new Error('timeout'), { name: 'TimeoutError' })), 8000);
    });
    try {
      await Promise.race([this.el.play(), timeout]);
    } catch (err) {
      const e = err as Error;
      if (e.name === 'AbortError') throw e; // riproduzione sostituita da un'altra: non è un errore per l'utente
      log.error('audio', `Riproduzione non partita (${e.name}): ${e.message}`, { src: this.el.currentSrc, readyState: this.el.readyState, errore: this.el.error?.message });
      if (e.name === 'NotAllowedError') throw new Error('Il browser ha bloccato l\'audio: clicca sulla pagina della regia e riprova.');
      if (e.name === 'NotSupportedError' || this.el.error) throw new Error('Questo file audio non è leggibile dal browser: prova un MP3 o un WAV.');
      throw new Error('L\'audio non parte: tieni la regia in primo piano e riprova.');
    } finally {
      clearTimeout(timer);
    }
  }

  stop(): void {
    this.cancelFade();
    this.el.pause();
    this.el.currentTime = 0;
  }

  setVolume(v: number): void {
    this.el.volume = Math.min(1, Math.max(0, v));
  }

  /** Porta il volume a `to` in `sec` secondi. */
  fadeTo(to: number, sec: number): Promise<void> {
    this.cancelFade();
    const from = this.el.volume;
    if (sec <= 0 || Math.abs(from - to) < 0.001) {
      this.setVolume(to);
      return Promise.resolve();
    }
    const start = performance.now();
    return new Promise((resolve) => {
      this.fadeTimer = window.setInterval(() => {
        const p = Math.min(1, (performance.now() - start) / (sec * 1000));
        this.setVolume(from + (to - from) * p);
        if (p >= 1) {
          this.cancelFade();
          resolve();
        }
      }, 30);
    });
  }

  private cancelFade(): void {
    if (this.fadeTimer !== null) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
  }

  /** Gong sintetico: più armoniche che decadono, senza bisogno di file audio. */
  gong(): void {
    try {
      this.ctx ??= new AudioContext();
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.9, now);
      master.gain.exponentialRampToValueAtTime(0.001, now + 4.5);
      master.connect(ctx.destination);
      [[110, 1], [220, 0.5], [293, 0.35], [415, 0.25], [587, 0.15]].forEach(([f, g]) => {
        const o = ctx.createOscillator();
        const gain = ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f, now);
        o.frequency.exponentialRampToValueAtTime(f * 0.98, now + 4);
        gain.gain.setValueAtTime(g, now);
        o.connect(gain).connect(master);
        o.start(now);
        o.stop(now + 4.6);
      });
    } catch (err) {
      log.warn('audio', `Gong non riprodotto: ${(err as Error).message}`);
    }
  }
}
