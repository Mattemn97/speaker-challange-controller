/**
 * js/main.js
 * Gestione dello stato globale, sincronizzazione BroadcastChannel e Tab.
 */

// Inizializzazione del canale di comunicazione Broadcast
const channel = new BroadcastChannel('speaker_challenge_channel');

// Variabile globale per il timer attivo (usata solo dal controller)
let currentTimerInterval = null;

/**
 * Cambia la scheda (Tab) visiva.
 * Se chiamata sul controller, invia il comando anche al display.
 */
function openTab(evt, tabName) {
    // Nasconde tutti i contenuti
    const tabcontent = document.getElementsByClassName("tab-content");
    for (let i = 0; i < tabcontent.length; i++) {
        tabcontent[i].style.display = "none";
    }
    
    // Rimuove la classe attiva da tutti i bottoni
    const tablinks = document.getElementsByClassName("tablink");
    for (let i = 0; i < tablinks.length; i++) {
        tablinks[i].className = tablinks[i].className.replace(" w3-red", "");
    }
    
    // Mostra la scheda corrente
    const targetTab = document.getElementById(tabName);
    if (targetTab) targetTab.style.display = "block";
    
    if (evt && evt.currentTarget) {
        evt.currentTarget.className += " w3-red";
    }
}

/**
 * Interrompe l'audio e azzera lo stato (chiamato dalla Regia)
 */
function stopAll() {
    // Ferma l'audio locale sulla regia
    if (typeof globalPlayer !== 'undefined') {
        globalPlayer.stopSong();
    }
    
    // Blocca i cicli di clock dei timer sul controller
    if (currentTimerInterval) {
        clearInterval(currentTimerInterval);
        currentTimerInterval = null;
    }

    // Invia il comando di reset totale al display
    channel.postMessage({
        type: 'STOP_ALL'
    });

    // Aggiorna anche l'interfaccia locale del controller (opzionale)
    aggiornaStatoRegia("In attesa (Interrotto)");
}

/**
 * Funzione di utilità per aggiornare i testi di stato nella regia
 */
function aggiornaStatoRegia(testo) {
    const ids = ['regiaTrackArticolo', 'regiaTrackBack2Back', 'regiaTrackImprovvisazione', 'regiaTrackIntervista'];
    ids.forEach(id => {
        const el = document.getElementById(id);
        if (el) el.innerText = `Stato: ${testo}`;
    });
}

// ========================================================
// ASCOLTO DEI MESSAGGI (Logica specifica per il DISPLAY)
// ========================================================
channel.onmessage = (event) => {
    const data = event.data;

    switch (data.type) {
        case 'CHANGE_TAB':
            openTab(null, data.tabName);
            break;

        case 'UPDATE_TIMER':
            const timerEl = document.getElementById(data.elementId);
            if (timerEl) {
                timerEl.innerText = data.value;
                // Gestione dinamica delle classi di colore (es. timer-prep, timer-warning)
                timerEl.className = `timer-display ${data.colorClass || ''}`;
            }
            break;

        case 'UPDATE_TEXT':
            const textEl = document.getElementById(data.elementId);
            if (textEl) textEl.innerText = data.value;
            break;

        case 'SHOW_NEWS':
            const newsDisplay = document.getElementById("newsDisplay");
            const newsContent = document.getElementById("newsContent");
            if (newsDisplay && newsContent) {
                newsContent.innerText = data.text;
                newsDisplay.classList.remove("hidden");
                newsDisplay.style.display = "block";
            }
            break;

        case 'STOP_ALL':
            // Svuota e resetta graficamente il display
            if (document.getElementById("newsDisplay")) {
                document.getElementById("newsDisplay").style.display = "none";
            }
            const timers = document.querySelectorAll(".timer-display");
            timers.forEach(t => {
                t.innerText = "00:00";
                t.className = "timer-display";
            });
            const pTexts = document.querySelectorAll(".tab-content p");
            pTexts.forEach(p => {
                if (p.id.startsWith('trackNext')) p.innerText = "Prossimo brano: ---";
                else if (p.id.startsWith('track')) p.innerText = "Nessun brano in riproduzione";
            });
            break;
    }
};

// Inizializzazione iniziale delle impostazioni se siamo sul controller
document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('configForm')) {
        ConfigManager.loadConfig();
        document.getElementById('configForm').addEventListener('submit', (e) => {
            e.preventDefault();
            ConfigManager.saveConfig();
            alert('Impostazioni salvate nel browser!');
        });
    }
});