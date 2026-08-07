import os
import shutil
import subprocess
import sys


def install_dependencies():
    """Garante todas as dependências de execução e empacotamento."""
    required_modules = (
        "flask",
        "webview",
        "PIL",
        "pymongo",
        "dns",
        "dotenv",
        "certifi",
        "PyInstaller",
    )

    missing_modules = []
    for module_name in required_modules:
        try:
            __import__(module_name)
        except ImportError:
            missing_modules.append(module_name)

    if not missing_modules:
        print("[✓] Todas as dependências já estão instaladas.")
        return

    print(
        "[!] Dependências ausentes detectadas: "
        + ", ".join(missing_modules)
        + ". Instalando..."
    )
    subprocess.check_call(
        [sys.executable, "-m", "pip", "install", "-r", "requirements.txt"]
    )
    print("[✓] Dependências instaladas com sucesso!")


def convert_logo_to_ico():
    """Converte a logo oficial para um ícone Windows multirresolução."""
    png_path = os.path.join("static", "logo-512.png")
    ico_path = os.path.join("static", "logo.ico")

    print("[i] Convertendo a logo oficial para o formato nativo do Windows...")
    try:
        from PIL import Image

        with Image.open(png_path) as image:
            sizes = [
                (16, 16),
                (32, 32),
                (48, 48),
                (64, 64),
                (128, 128),
                (256, 256),
            ]
            image.save(ico_path, format="ICO", sizes=sizes)
        print("[✓] Ícone 'static/logo.ico' gerado com sucesso!")
        return True
    except Exception as error:
        print(f"[!] Não foi possível gerar o ícone. Detalhes: {error}")
        return False


def copy_distribution_files():
    """Entrega o modelo de configuração ao lado do executável, sem credenciais."""
    distribution_directory = "dist"
    os.makedirs(distribution_directory, exist_ok=True)

    for filename in (".env.example", "README_MONGODB.md"):
        if os.path.isfile(filename):
            shutil.copy2(filename, os.path.join(distribution_directory, filename))


def build():
    print("==================================================")
    print("        COMPILADOR DO ROUTINE PARA .EXE           ")
    print("==================================================")

    install_dependencies()
    has_ico = convert_logo_to_ico()
    separator = ";" if os.name == "nt" else ":"

    command = [
        sys.executable,
        "-m",
        "PyInstaller",
        "--onefile",
        "--noconsole",
        f"--add-data=templates{separator}templates",
        f"--add-data=static{separator}static",
        "--collect-submodules=pymongo",
        "--collect-submodules=dns",
        "--collect-data=certifi",
        "--name=Routine",
    ]

    if has_ico:
        command.append(f"--icon={os.path.join('static', 'logo.ico')}")

    command.append("main.py")

    print("\n[i] Iniciando a compilação...")
    print(f"Executando comando: {' '.join(command)}")
    print("Isso pode levar de 1 a 3 minutos. Aguarde...")
    print("==================================================")

    try:
        subprocess.check_call(command)
        copy_distribution_files()
        print("\n==================================================")
        print("    [✓] COMPILAÇÃO CONCLUÍDA COM SUCESSO!         ")
        print("==================================================")
        print(f"Executável: {os.path.join(os.getcwd(), 'dist', 'Routine.exe')}")
        print("Antes de abrir, copie '.env.example' para '.env' dentro da")
        print("pasta dist e preencha a conexão segura do MongoDB Atlas.")
        print("==================================================")
    except (OSError, subprocess.CalledProcessError) as error:
        print("\n==================================================")
        print(f"    [X] ERRO DURANTE A COMPILAÇÃO: {error}")
        print("==================================================")
        sys.exit(1)


if __name__ == "__main__":
    build()
