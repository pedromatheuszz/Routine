"""Camada de persistência do Routine usando MongoDB Atlas.

As credenciais nunca ficam no código-fonte. A conexão é configurada por meio das
variáveis MONGODB_URI e MONGODB_DB_NAME, normalmente definidas em um arquivo
.env ao lado do projeto ou do executável.
"""

from __future__ import annotations

import atexit
import datetime as dt
import os
import sys
from pathlib import Path
from threading import Lock
from typing import Optional

import certifi
from dotenv import load_dotenv
from pymongo import ASCENDING, MongoClient
from pymongo.database import Database


DEFAULT_DATABASE_NAME = "routine"
_client: Optional[MongoClient] = None
_database: Optional[Database] = None
_connection_lock = Lock()


class DatabaseConfigurationError(RuntimeError):
    """Indica que as variáveis necessárias para o MongoDB não foram definidas."""


def _load_environment() -> None:
    """Carrega o .env no desenvolvimento e também ao lado do executável."""
    candidates = [Path.cwd() / ".env", Path(__file__).resolve().parent / ".env"]

    if getattr(sys, "frozen", False):
        candidates.insert(0, Path(sys.executable).resolve().parent / ".env")

    loaded_paths = set()
    for dotenv_path in candidates:
        resolved_path = str(dotenv_path.resolve())
        if resolved_path not in loaded_paths and dotenv_path.is_file():
            load_dotenv(dotenv_path=dotenv_path, override=False)
            loaded_paths.add(resolved_path)


_load_environment()


def get_database_name() -> str:
    """Retorna e valida o nome lógico do banco usado pelo aplicativo."""
    database_name = os.getenv("MONGODB_DB_NAME", DEFAULT_DATABASE_NAME).strip()
    forbidden_characters = set('/\\.$"\0')

    if not database_name or any(char in database_name for char in forbidden_characters):
        raise DatabaseConfigurationError(
            "MONGODB_DB_NAME está vazio ou contém caracteres não permitidos."
        )

    return database_name


def get_db() -> Database:
    """Obtém uma conexão reutilizável e validada com o MongoDB Atlas."""
    global _client, _database

    if _database is not None:
        return _database

    with _connection_lock:
        if _database is not None:
            return _database

        mongodb_uri = os.getenv("MONGODB_URI", "").strip()
        if not mongodb_uri:
            raise DatabaseConfigurationError(
                "MONGODB_URI não foi configurada. Copie .env.example para .env "
                "e informe a string de conexão do MongoDB Atlas."
            )

        client = MongoClient(
            mongodb_uri,
            appname="Routine",
            serverSelectionTimeoutMS=8_000,
            connectTimeoutMS=8_000,
            socketTimeoutMS=10_000,
            retryWrites=True,
            tlsCAFile=certifi.where(),
        )

        # O ping força a validação imediata da URI, DNS, rede e credenciais.
        try:
            client.admin.command("ping")
        except Exception:
            client.close()
            raise

        _client = client
        _database = client[get_database_name()]
        return _database


def init_db() -> None:
    """Cria índices e dados iniciais de forma idempotente no MongoDB Atlas."""
    db = get_db()

    db.routines.create_index(
        [("active", ASCENDING), ("time", ASCENDING)],
        name="active_time_idx",
    )
    db.routine_completions.create_index(
        [("routine_id", ASCENDING), ("date", ASCENDING)],
        unique=True,
        name="routine_date_unique_idx",
    )
    db.events.create_index(
        [("date", ASCENDING), ("time", ASCENDING)],
        name="date_time_idx",
    )
    db.events.create_index(
        [("category", ASCENDING), ("date", ASCENDING), ("time", ASCENDING)],
        name="category_date_time_idx",
    )

    seed_default_data = os.getenv("SEED_DEFAULT_DATA", "true").strip().lower()
    if seed_default_data not in {"1", "true", "yes", "sim"}:
        return

    now = dt.datetime.now(dt.timezone.utc)

    if db.routines.count_documents({}, limit=1) == 0:
        db.routines.insert_many(
            [
                {"time": "07:00", "title": "Meditação e Alongamento", "category": "Saúde", "active": True, "created_at": now},
                {"time": "08:00", "title": "Café da Manhã Saudável", "category": "Saúde", "active": True, "created_at": now},
                {"time": "09:00", "title": "Alinhamento Diário (Daily Meeting)", "category": "Trabalho", "active": True, "created_at": now},
                {"time": "13:00", "title": "Leitura e Desenvolvimento", "category": "Pessoal", "active": True, "created_at": now},
                {"time": "14:00", "title": "Foco em Tarefas Críticas", "category": "Trabalho", "active": True, "created_at": now},
                {"time": "18:00", "title": "Exercício Físico", "category": "Saúde", "active": True, "created_at": now},
                {"time": "22:00", "title": "Planejamento do Dia Seguinte", "category": "Pessoal", "active": True, "created_at": now},
            ]
        )

    if db.events.count_documents({}, limit=1) == 0:
        today = dt.date.today()
        tomorrow = today + dt.timedelta(days=1)
        db.events.insert_many(
            [
                {
                    "title": "Reunião de Alinhamento Comercial",
                    "description": "Apresentação dos resultados trimestrais para a diretoria.",
                    "date": today.isoformat(),
                    "time": "10:00",
                    "category": "Reunião",
                    "completed": False,
                    "created_at": now,
                },
                {
                    "title": "Sessão de Mentoria Técnica",
                    "description": "Discussão sobre arquitetura do novo módulo da aplicação.",
                    "date": today.isoformat(),
                    "time": "15:30",
                    "category": "Reunião",
                    "completed": False,
                    "created_at": now,
                },
                {
                    "title": "Visita ao Dentista",
                    "description": "Exame de rotina semestral.",
                    "date": tomorrow.isoformat(),
                    "time": "09:00",
                    "category": "Pessoal",
                    "completed": False,
                    "created_at": now,
                },
                {
                    "title": "Revisão de Código (Pull Request)",
                    "description": "Revisar a implementação de segurança do time.",
                    "date": tomorrow.isoformat(),
                    "time": "14:00",
                    "category": "Trabalho",
                    "completed": False,
                    "created_at": now,
                },
            ]
        )


def close_db() -> None:
    """Fecha o pool de conexões no encerramento do processo."""
    global _client, _database

    if _client is not None:
        _client.close()

    _client = None
    _database = None


atexit.register(close_db)


if __name__ == "__main__":
    init_db()
    print(f"MongoDB Atlas conectado. Banco inicializado: {get_database_name()}")
