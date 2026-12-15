# 🎙️ Speaker Challenge Controller

Regia e display per allenarsi come speaker radiofonici. La regia gestisce tappeto musicale, tempi, notizie lampo e gong; il display mostra a chi parla timer, fase e notizia, anche su un secondo schermo.

**▶ Provalo subito nel browser: [matteo-filippini.it/speaker-challange-controller](https://www.matteo-filippini.it/speaker-challange-controller/)**
**⬇ App desktop per Windows: [ultima release](https://github.com/Mattemn97/speaker-challange-controller/releases/latest)** (file `.exe` portatile, non serve installarlo)

Questa repo unisce le due versioni precedenti: il controller da terminale in Python e la versione web `speaker-challange-controller-web`. Ora è un solo progetto TypeScript con lo stesso codice per web e desktop.

## Modalità

| Modalità | Come funziona |
|---|---|
| **Articolo** | Preparazione con il brano a volume pieno, poi il tappeto si abbassa e hai un tempo casuale (es. 90–120 s) per esporre un testo. |
| **Back2Back** | Due brani a caso: parli nella transizione tra il primo e il secondo, sul tappeto abbassato. |
| **Improvvisazione** | Durante la prova compare a sorpresa una notizia lampo a cui devi reagire. |
| **Intervista** | Tempo fisso (es. 180 s) per simulare i ritmi di un talk show. |

A fine prova suona un gong. Le notizie già usate possono essere tolte dall'elenco per non ripeterle.

## Web e desktop

| | Versione web | App desktop |
|---|---|---|
| Brani | caricati dal browser e salvati lì (IndexedDB), restano dopo la chiusura | come il web, **più** una cartella del disco per ogni modalità |
| Display | si apre in una finestra a parte (consenti i popup) | si apre da solo a tutto schermo sul secondo monitor, se c'è |
| Impostazioni | tempi, volumi e notizie salvati nel browser | idem |

Tasti utili: `Esc` nella regia ferma tutto, `F` nel display passa a schermo intero.

## Sviluppo

Serve Node.js 20 o successivo.

```bash
npm install
npm run dev        # versione web in locale con ricarica automatica
npm test           # test della logica dei tempi (vitest)
npm run typecheck  # controlli TypeScript
npm run desktop    # build e avvio dell'app desktop
npm run dist       # crea l'eseguibile portatile in release/
```

```text
index.html, display.html   pagine della regia e del display
src/regia.ts, display.ts   interfaccia
src/shared/                logica comune: impostazioni, piano delle fasi, motore audio,
                           esecuzione della prova, libreria dei brani, canale regia ↔ display
electron/                  app desktop (finestre, cartelle, protocollo app://)
public/news.txt            notizie lampo di esempio
tests/                     test unitari
```

Ogni push su `main` esegue i test, pubblica la versione web su GitHub Pages e crea una release con l'eseguibile per Windows.

## Licenza

MIT
