// Logger condiviso dei siti di Matteo (public/mf-log.js). Se manca, i log vengono ignorati.
type Fn = (area: string, msg: string, data?: unknown) => void;
interface MFLogApi { debug: Fn; info: Fn; warn: Fn; error: Fn; time: (area: string, what: string) => (extra?: unknown) => number }

declare global {
  interface Window { MFLog?: MFLogApi }
}

const noop = () => {};
export const log: MFLogApi = window.MFLog ?? { debug: noop, info: noop, warn: noop, error: noop, time: () => () => 0 };
