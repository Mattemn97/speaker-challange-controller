import http.server
import socketserver
import threading
import webbrowser
import os
import time

# Configurazione
PORT = 8000
PAGES = ["display.html", "controller.html"]

def start_server():
    """Avvia il server HTTP locale nella cartella corrente."""
    handler = http.server.SimpleHTTPRequestHandler
    # Consente di riutilizzare la porta se lo script viene riavviato rapidamente
    socketserver.TCPServer.allow_reuse_address = True
    
    with socketserver.TCPServer(("", PORT), handler) as httpd:
        print(f"[INFO] Server locale attivo su http://localhost:{PORT}")
        print("[INFO] Premi CTRL+C per interrompere il server.")
        httpd.serve_forever()

def open_browser():
    """Attende un istante che il server sia pronto e apre le pagine web."""
    # Piccola pausa per garantire che il server sia già in ascolto
    time.sleep(0.5)
    
    base_url = f"http://localhost:{PORT}"
    
    for i, page in enumerate(PAGES):
        url = f"{base_url}/{page}"
        print(f"[Apertura] {url}")
        if i == 0:
            # Apre la prima pagina in una nuova finestra (se supportato dal browser)
            webbrowser.open_new(url)
        else:
            # Apre le pagine successive in nuove schede
            webbrowser.open_new_tab(url)

if __name__ == "__main__":
    # Verifica che i file esistano prima di lanciare il tutto
    missing_files = [p for p in PAGES if not os.path.exists(p)]
    if missing_files:
        print(f"[ERRORE] Impossibile trovare i seguenti file: {', '.join(missing_files)}")
        print("Assicurati che questo script sia nella stessa cartella dei file HTML.")
        exit(1)

    # Utilizziamo i thread per avviare il server e aprire il browser in contemporanea
    server_thread = threading.Thread(target=start_server, daemon=True)
    browser_thread = threading.Thread(target=open_browser)

    server_thread.start()
    browser_thread.start()

    # Mantiene vivo il thread principale finché il server è attivo
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("\n[INFO] Spegnimento del server in corso...")