import logging
import threading
import time
import urllib.request


SERVER_URL = "http://127.0.0.1:5001"


def run_flask():
    from app import app

    logging.getLogger("werkzeug").setLevel(logging.ERROR)
    app.run(host="127.0.0.1", port=5001, debug=False, use_reloader=False)


def wait_for_server(timeout=20):
    """Aguarda o Flask responder antes de abrir a janela nativa."""
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            with urllib.request.urlopen(SERVER_URL, timeout=0.5) as response:
                if response.status == 200:
                    return
        except Exception:
            time.sleep(0.2)

    raise RuntimeError("O servidor interno do Routine não iniciou no tempo esperado.")


def main():
    print("==================================================")
    print("        ROUTINE - INICIANDO APLICAÇÃO REAL        ")
    print("==================================================")
    print("[1] Iniciando backend e conexão com MongoDB Atlas...")

    flask_thread = threading.Thread(target=run_flask, daemon=True)
    flask_thread.start()
    wait_for_server()

    print("[2] Inicializando interface nativa do sistema operacional...")

    try:
        import webview

        webview.create_window(
            title="Routine - Sua Rotina Inteligente",
            url=SERVER_URL,
            width=1280,
            height=800,
            resizable=True,
            min_size=(950, 650),
            background_color="#020617",
        )

        print("[3] Routine executando como aplicativo nativo standalone!")
        print("    Feche a janela para encerrar.")
        print("==================================================")
        webview.start()

    except Exception as error:
        print(
            "\n[AVISO] Não foi possível carregar a janela gráfica nativa "
            "neste ambiente."
        )
        print(f"Detalhes: {error}")
        print(f"Servidor de desenvolvimento: {SERVER_URL}")

        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            print("\nEncerrando Routine...")


if __name__ == "__main__":
    main()
