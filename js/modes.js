/**
 * js/modes.js
 * Logica specifica per le singole modalità di prova ed emissione eventi di regia.
 */

/**
 * Gestore centralizzato dei countdown sul controller.
 * Aggiorna lo stato e lo invia via broadcast al display.
 */
function runTimerAsync(displayElementId, seconds, colorClass, onTick = null) {
    return new Promise((resolve) => {
        let remaining = seconds;
        
        // Aggiorna localmente se l'elemento esiste, poi spara il broadcast
        const localTimer = document.getElementById(displayElementId);
        if (localTimer) {
            localTimer.innerText = formattaTempo(remaining);
            localTimer.className = `timer-display ${colorClass || ''}`;
        }

        channel.postMessage({
            type: 'UPDATE_TIMER',
            elementId: displayElementId,
            value: formattaTempo(remaining),
            colorClass: colorClass
        });

        currentTimerInterval = setInterval(() => {
            remaining--;
            if (remaining >= 0) {
                if (localTimer) localTimer.innerText = formattaTempo(remaining);
                
                channel.postMessage({
                    type: 'UPDATE_TIMER',
                    elementId: displayElementId,
                    value: formattaTempo(remaining),
                    colorClass: colorClass
                });
                if (onTick) onTick(remaining);
            }

            if (remaining <= 0) {
                clearInterval(currentTimerInterval);
                resolve();
            }
        }, 1000);
    });
}

/**
 * Ottiene un file a caso dall'input della regia
 */
function getRandomFileFromInput(inputId) {
    const input = document.getElementById(inputId);
    if (!input || !input.files || input.files.length === 0) {
        alert("Nessun file caricato per questa modalità nella scheda Impostazioni della regia!");
        return null;
    }
    return sceltaCasuale(Array.from(input.files));
}

/**
 * Helper sicuro per aggiornare i testi sia sul display (via broadcast) che sul controller (se presenti)
 */
function safeUpdateText(elementId, value) {
    const localEl = document.getElementById(elementId);
    if (localEl) {
        localEl.innerText = value;
    }
    channel.postMessage({
        type: 'UPDATE_TEXT',
        elementId: elementId,
        value: value
    });
}

// ==========================================
// MODALITÀ: INTERVISTA
// ==========================================
async function startIntervista() {
    stopAll();
    channel.postMessage({ type: 'CHANGE_TAB', tabName: 'Intervista' });
    
    const config = ConfigManager.getConfig();
    const file = getRandomFileFromInput('fileIntervista');
    if (!file) return;

    const nomeTraccia = estraiNomeFile(file);
    aggiornaStatoRegia(`Intervista - In corso (${nomeTraccia})`);
    
    // Aggiorna il testo in modo sicuro senza rompere il codice
    safeUpdateText('trackIntervista', `IN RIPRODUZIONE: ${nomeTraccia}`);

    globalPlayer.loadSong(file);
    globalPlayer.playSong();
    await fadeIn(globalPlayer);

    // Countdown della prova
    await runTimerAsync('timerIntervista', config.intervistaTime, '');

    await fadeOut(globalPlayer);
    playGong();
    
    safeUpdateText('trackIntervista', "Prova Terminata");
    aggiornaStatoRegia("Intervista - Conclusa");
}

// ==========================================
// MODALITÀ: IMPROVVISAZIONE
// ==========================================
async function startImprovvisazione() {
    stopAll();
    channel.postMessage({ type: 'CHANGE_TAB', tabName: 'Improvvisazione' });
    
    const config = ConfigManager.getConfig();
    const file = getRandomFileFromInput('fileImprovvisazione');
    if (!file) return;

    let newsLocali = [...config.newsArray];
    const nomeTraccia = estraiNomeFile(file);
    aggiornaStatoRegia(`Improvvisazione - In corso (${nomeTraccia})`);
    
    safeUpdateText('trackImprovvisazione', `IN RIPRODUZIONE: ${nomeTraccia}`);

    globalPlayer.loadSong(file);
    globalPlayer.playSong();
    await fadeIn(globalPlayer);

    // Momento di comparsa della news (a metà tempo)
    const momentoNews = Math.floor(config.improvvisazioneTime / 2);

    await runTimerAsync('timerImprovvisazione', config.improvvisazioneTime, '', (rimanenti) => {
        if (rimanenti === momentoNews && newsLocali.length > 0) {
            const estratta = estraiNewsCasuale(newsLocali);
            if (estratta) {
                channel.postMessage({ type: 'SHOW_NEWS', text: estratta.news });
                newsLocali = estratta.remainingNews;
            }
        }
    });

    await fadeOut(globalPlayer);
    playGong();
    
    safeUpdateText('trackImprovvisazione', "Prova Terminata");
    aggiornaStatoRegia("Improvvisazione - Conclusa");
}

// ==========================================
// MODALITÀ: BACK2BACK (Aggiornata con Brano A e Brano B)
// ==========================================
async function startBack2Back() {
    stopAll();
    channel.postMessage({ type: 'CHANGE_TAB', tabName: 'Back2Back' });
    
    const config = ConfigManager.getConfig();
    
    // Recuperiamo i due input distinti
    const inputA = document.getElementById('fileBack2BackA');
    const inputB = document.getElementById('fileBack2BackB');
    
    // Controllo di sicurezza che entrambi i brani siano presenti
    if (!inputA || !inputA.files || inputA.files.length === 0 || 
        !inputB || !inputB.files || inputB.files.length === 0) {
        alert("Per avviare il Back2Back devi selezionare sia il Brano A che il Brano B nelle Impostazioni!");
        return;
    }

    const file1 = inputA.files[0];
    const file2 = inputB.files[0];

    const halfTime = Math.floor(config.back2backTime / 2);
    aggiornaStatoRegia(`Back2Back - Brano A: ${estraiNomeFile(file1)}`);

    safeUpdateText('trackBack2Back', `ATTUALE (A): ${estraiNomeFile(file1)}`);
    safeUpdateText('trackNextBack2Back', `PROSSIMO (B): ${estraiNomeFile(file2)}`);

    globalPlayer.loadSong(file1);
    globalPlayer.playSong();
    
    // Countdown prima metà (Brano A)
    await runTimerAsync('timerBack2Back', halfTime, '');

    // CAMBIO BRANO IN CORSO (Passaggio a Brano B)
    aggiornaStatoRegia(`Back2Back - Brano B: ${estraiNomeFile(file2)}`);
    safeUpdateText('trackBack2Back', `ATTUALE (B): ${estraiNomeFile(file2)}`);
    safeUpdateText('trackNextBack2Back', "PROSSIMO: ---");

    globalPlayer.loadSong(file2);
    globalPlayer.playSong();

    // Countdown seconda metà (Brano B) con colore di avviso attivo
    await runTimerAsync('timerBack2Back', halfTime, 'timer-warning');

    await fadeOut(globalPlayer);
    playGong();

    safeUpdateText('trackBack2Back', "Prova Terminata");
    aggiornaStatoRegia("Back2Back - Concluso");
}

// ==========================================
// MODALITÀ: ARTICOLO
// ==========================================
async function startArticolo() {
    stopAll();
    channel.postMessage({ type: 'CHANGE_TAB', tabName: 'Articolo' });
    
    const config = ConfigManager.getConfig();
    const file = getRandomFileFromInput('fileArticolo');
    if (!file) return;

    const nomeTraccia = estraiNomeFile(file);
    aggiornaStatoRegia(`Articolo - Preparazione (${nomeTraccia})`);
    safeUpdateText('trackArticolo', `PREPARAZIONE AUDIO: ${nomeTraccia}`);

    globalPlayer.loadSong(file);
    globalPlayer.playSong();
    await fadeIn(globalPlayer);

    // Countdown preparazione (15s)
    await runTimerAsync('timerArticolo', 15, 'timer-prep');
    
    await fadeOut(globalPlayer);
    
    safeUpdateText('trackArticolo', "PARLA ORA (Sottofondo sfumato)");
    aggiornaStatoRegia("Articolo - Al microfono lo speaker");

    // Countdown della prova effettiva
    await runTimerAsync('timerArticolo', config.articoloTime, '');

    playGong();
    safeUpdateText('trackArticolo', "Prova Terminata");
    aggiornaStatoRegia("Articolo - Concluso");
}