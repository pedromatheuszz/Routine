import datetime
import json
import os
import sys
import urllib.request

from bson import ObjectId
from bson.errors import InvalidId
from flask import Flask, jsonify, render_template, request, send_from_directory
from pymongo import ASCENDING
from pymongo.errors import DuplicateKeyError, PyMongoError

from database import (
    DatabaseConfigurationError,
    get_database_name,
    get_db,
    init_db,
)


CURRENT_VERSION = "1.1.0"


def get_resource_path(relative_path):
    """Retorna o caminho correto em desenvolvimento e no pacote PyInstaller."""
    try:
        base_path = sys._MEIPASS
    except AttributeError:
        base_path = os.path.abspath(".")
    return os.path.join(base_path, relative_path)


template_dir = get_resource_path("templates")
static_dir = get_resource_path("static")
app = Flask(__name__, static_folder=static_dir, template_folder=template_dir)

# Valida a conexão e cria os índices ao iniciar. Caso o .env ainda não esteja
# configurado, a interface abre normalmente e as APIs explicam o que falta.
try:
    init_db()
except (DatabaseConfigurationError, PyMongoError) as startup_error:
    app.logger.warning("MongoDB Atlas ainda não está disponível: %s", startup_error)


def parse_object_id(value):
    """Converte um id público em ObjectId sem permitir ids malformados."""
    try:
        return ObjectId(value)
    except (InvalidId, TypeError):
        return None


def valid_date(value):
    try:
        datetime.date.fromisoformat(value)
        return True
    except (TypeError, ValueError):
        return False


def valid_time(value):
    try:
        datetime.datetime.strptime(value, "%H:%M")
        return True
    except (TypeError, ValueError):
        return False


def version_key(value):
    """Converte uma versão semântica simples em uma tupla comparável."""
    try:
        return tuple(int(part) for part in str(value).split("-", 1)[0].split("."))
    except (TypeError, ValueError):
        return (0,)


def routine_to_json(document, completed=False):
    return {
        "id": str(document["_id"]),
        "time": document.get("time", ""),
        "title": document.get("title", ""),
        "category": document.get("category", "Pessoal"),
        "active": 1 if document.get("active", True) else 0,
        "completed": 1 if completed else 0,
    }


def event_to_json(document):
    return {
        "id": str(document["_id"]),
        "title": document.get("title", ""),
        "description": document.get("description", ""),
        "date": document.get("date", ""),
        "time": document.get("time", ""),
        "category": document.get("category", "Tarefa"),
        "completed": 1 if document.get("completed", False) else 0,
    }


@app.errorhandler(DatabaseConfigurationError)
def handle_database_configuration_error(error):
    return jsonify(
        {
            "error": "MongoDB Atlas não configurado.",
            "message": str(error),
        }
    ), 503


@app.errorhandler(PyMongoError)
def handle_mongodb_error(error):
    app.logger.exception("Falha de comunicação com o MongoDB Atlas: %s", error)
    return jsonify(
        {
            "error": "Banco de dados temporariamente indisponível.",
            "message": "Verifique a conexão com o MongoDB Atlas e tente novamente.",
        }
    ), 503


@app.route("/")
def index():
    return render_template("index.html")


@app.route("/manifest.json")
def serve_manifest():
    return send_from_directory(
        static_dir, "manifest.json", mimetype="application/manifest+json"
    )


@app.route("/service-worker.js")
def serve_service_worker():
    return send_from_directory(
        static_dir, "service-worker.js", mimetype="application/javascript"
    )


@app.route("/api/health", methods=["GET"])
def health_check():
    db = get_db()
    db.command("ping")
    return jsonify(
        {
            "status": "ok",
            "database": "connected",
            "provider": "MongoDB Atlas",
            "database_name": get_database_name(),
            "version": CURRENT_VERSION,
        }
    )


@app.route("/api/check_update", methods=["GET"])
def check_update():
    remote_version_url = (
        "https://raw.githubusercontent.com/username/routine-app/main/version.json"
    )

    try:
        update_request = urllib.request.Request(
            remote_version_url, headers={"User-Agent": "Routine-App-Updater"}
        )
        with urllib.request.urlopen(update_request, timeout=2.5) as response:
            data = json.loads(response.read().decode("utf-8"))
            latest_version = data.get("version", CURRENT_VERSION)
            return jsonify(
                {
                    "current_version": CURRENT_VERSION,
                    "latest_version": latest_version,
                    "has_update": version_key(latest_version) > version_key(CURRENT_VERSION),
                    "download_url": data.get("download_url", ""),
                    "changelog": data.get(
                        "changelog",
                        "Melhorias gerais de performance e estabilidade.",
                    ),
                }
            )
    except Exception as error:
        return jsonify(
            {
                "current_version": CURRENT_VERSION,
                "latest_version": CURRENT_VERSION,
                "has_update": False,
                "message": "Não foi possível conectar ao servidor de atualizações.",
                "error_details": str(error),
            }
        )


# ==========================================
# ROTINAS
# ==========================================

@app.route("/api/routines", methods=["GET"])
def get_routines():
    date_str = request.args.get("date") or datetime.date.today().isoformat()
    if not valid_date(date_str):
        return jsonify({"error": "Data inválida. Use o formato AAAA-MM-DD."}), 400

    db = get_db()
    completion_ids = {
        completion["routine_id"]
        for completion in db.routine_completions.find(
            {"date": date_str}, {"routine_id": 1}
        )
    }
    documents = db.routines.find({"active": True}).sort("time", ASCENDING)
    return jsonify(
        [
            routine_to_json(document, document["_id"] in completion_ids)
            for document in documents
        ]
    )


@app.route("/api/routines", methods=["POST"])
def create_routine():
    data = request.get_json(silent=True) or {}
    time_str = str(data.get("time", "")).strip()
    title = str(data.get("title", "")).strip()
    category = str(data.get("category", "Pessoal")).strip() or "Pessoal"

    if not title or not valid_time(time_str):
        return jsonify({"error": "Título e horário válido são obrigatórios."}), 400

    result = get_db().routines.insert_one(
        {
            "time": time_str,
            "title": title,
            "category": category,
            "active": True,
            "created_at": datetime.datetime.now(datetime.timezone.utc),
            "updated_at": datetime.datetime.now(datetime.timezone.utc),
        }
    )
    return jsonify(
        {
            "success": True,
            "id": str(result.inserted_id),
            "message": "Hábito de rotina adicionado!",
        }
    ), 201


@app.route("/api/routines/<routine_id>", methods=["PUT"])
def update_routine(routine_id):
    object_id = parse_object_id(routine_id)
    if object_id is None:
        return jsonify({"error": "Identificador de rotina inválido."}), 400

    data = request.get_json(silent=True) or {}
    time_str = str(data.get("time", "")).strip()
    title = str(data.get("title", "")).strip()
    category = str(data.get("category", "Pessoal")).strip() or "Pessoal"

    if not title or not valid_time(time_str):
        return jsonify({"error": "Título e horário válido são obrigatórios."}), 400

    result = get_db().routines.update_one(
        {"_id": object_id},
        {
            "$set": {
                "time": time_str,
                "title": title,
                "category": category,
                "updated_at": datetime.datetime.now(datetime.timezone.utc),
            }
        },
    )
    if result.matched_count == 0:
        return jsonify({"error": "Rotina não encontrada."}), 404

    return jsonify({"success": True, "message": "Rotina atualizada com sucesso!"})


@app.route("/api/routines/<routine_id>", methods=["DELETE"])
def delete_routine(routine_id):
    object_id = parse_object_id(routine_id)
    if object_id is None:
        return jsonify({"error": "Identificador de rotina inválido."}), 400

    db = get_db()
    result = db.routines.delete_one({"_id": object_id})
    if result.deleted_count == 0:
        return jsonify({"error": "Rotina não encontrada."}), 404

    db.routine_completions.delete_many({"routine_id": object_id})
    return jsonify({"success": True, "message": "Hábito de rotina removido!"})


@app.route("/api/routines/<routine_id>/toggle", methods=["POST"])
def toggle_routine(routine_id):
    object_id = parse_object_id(routine_id)
    if object_id is None:
        return jsonify({"error": "Identificador de rotina inválido."}), 400

    data = request.get_json(silent=True) or {}
    date_str = data.get("date") or datetime.date.today().isoformat()
    if not valid_date(date_str):
        return jsonify({"error": "Data inválida. Use o formato AAAA-MM-DD."}), 400

    db = get_db()
    if db.routines.count_documents({"_id": object_id, "active": True}, limit=1) == 0:
        return jsonify({"error": "Rotina não encontrada."}), 404

    completion_filter = {"routine_id": object_id, "date": date_str}
    existing = db.routine_completions.find_one_and_delete(completion_filter)

    if existing:
        completed = False
    else:
        try:
            db.routine_completions.insert_one(
                {
                    **completion_filter,
                    "completed": True,
                    "created_at": datetime.datetime.now(datetime.timezone.utc),
                }
            )
        except DuplicateKeyError:
            # Uma segunda requisição simultânea já registrou a conclusão.
            pass
        completed = True

    return jsonify(
        {"success": True, "completed": completed, "message": "Status alterado!"}
    )


# ==========================================
# EVENTOS E REUNIÕES
# ==========================================

@app.route("/api/events", methods=["GET"])
def get_events():
    date_str = request.args.get("date", "").strip()
    category_filter = request.args.get("category", "").strip()

    if date_str and not valid_date(date_str):
        return jsonify({"error": "Data inválida. Use o formato AAAA-MM-DD."}), 400

    query = {}
    if date_str:
        query["date"] = date_str
    if category_filter:
        query["category"] = category_filter

    documents = get_db().events.find(query).sort(
        [("date", ASCENDING), ("time", ASCENDING)]
    )
    return jsonify([event_to_json(document) for document in documents])


@app.route("/api/events", methods=["POST"])
def create_event():
    data = request.get_json(silent=True) or {}
    title = str(data.get("title", "")).strip()
    description = str(data.get("description", "")).strip()
    date_str = str(data.get("date", "")).strip()
    time_str = str(data.get("time", "")).strip()
    category = str(data.get("category", "Tarefa")).strip() or "Tarefa"

    if not title or not valid_date(date_str) or not valid_time(time_str):
        return jsonify(
            {"error": "Título, data e horário válidos são obrigatórios."}
        ), 400

    now = datetime.datetime.now(datetime.timezone.utc)
    result = get_db().events.insert_one(
        {
            "title": title,
            "description": description,
            "date": date_str,
            "time": time_str,
            "category": category,
            "completed": False,
            "created_at": now,
            "updated_at": now,
        }
    )
    return jsonify(
        {
            "success": True,
            "id": str(result.inserted_id),
            "message": "Compromisso agendado com sucesso!",
        }
    ), 201


@app.route("/api/events/<event_id>", methods=["PUT"])
def update_event(event_id):
    object_id = parse_object_id(event_id)
    if object_id is None:
        return jsonify({"error": "Identificador de evento inválido."}), 400

    data = request.get_json(silent=True) or {}
    title = str(data.get("title", "")).strip()
    description = str(data.get("description", "")).strip()
    date_str = str(data.get("date", "")).strip()
    time_str = str(data.get("time", "")).strip()
    category = str(data.get("category", "Tarefa")).strip() or "Tarefa"

    if not title or not valid_date(date_str) or not valid_time(time_str):
        return jsonify(
            {"error": "Título, data e horário válidos são obrigatórios."}
        ), 400

    result = get_db().events.update_one(
        {"_id": object_id},
        {
            "$set": {
                "title": title,
                "description": description,
                "date": date_str,
                "time": time_str,
                "category": category,
                "updated_at": datetime.datetime.now(datetime.timezone.utc),
            }
        },
    )
    if result.matched_count == 0:
        return jsonify({"error": "Compromisso não encontrado."}), 404

    return jsonify({"success": True, "message": "Compromisso atualizado!"})


@app.route("/api/events/<event_id>", methods=["DELETE"])
def delete_event(event_id):
    object_id = parse_object_id(event_id)
    if object_id is None:
        return jsonify({"error": "Identificador de evento inválido."}), 400

    result = get_db().events.delete_one({"_id": object_id})
    if result.deleted_count == 0:
        return jsonify({"error": "Compromisso não encontrado."}), 404

    return jsonify({"success": True, "message": "Compromisso cancelado!"})


@app.route("/api/events/<event_id>/toggle", methods=["POST"])
def toggle_event(event_id):
    object_id = parse_object_id(event_id)
    if object_id is None:
        return jsonify({"error": "Identificador de evento inválido."}), 400

    db = get_db()
    event = db.events.find_one({"_id": object_id}, {"completed": 1})
    if not event:
        return jsonify({"error": "Compromisso não encontrado."}), 404

    new_status = not bool(event.get("completed", False))
    db.events.update_one(
        {"_id": object_id},
        {
            "$set": {
                "completed": new_status,
                "updated_at": datetime.datetime.now(datetime.timezone.utc),
            }
        },
    )
    return jsonify(
        {
            "success": True,
            "completed": new_status,
            "message": "Status do compromisso atualizado!",
        }
    )


# ==========================================
# ESTATÍSTICAS
# ==========================================

@app.route("/api/stats", methods=["GET"])
def get_stats():
    date_str = request.args.get("date") or datetime.date.today().isoformat()
    if not valid_date(date_str):
        return jsonify({"error": "Data inválida. Use o formato AAAA-MM-DD."}), 400

    db = get_db()
    active_routine_ids = [
        document["_id"]
        for document in db.routines.find({"active": True}, {"_id": 1})
    ]
    total_routines = len(active_routine_ids)
    completed_routines = (
        db.routine_completions.count_documents(
            {"date": date_str, "routine_id": {"$in": active_routine_ids}}
        )
        if active_routine_ids
        else 0
    )

    total_events_today = db.events.count_documents({"date": date_str})
    completed_events_today = db.events.count_documents(
        {"date": date_str, "completed": True}
    )

    now_time = datetime.datetime.now().strftime("%H:%M")
    next_event_document = db.events.find_one(
        {
            "completed": {"$ne": True},
            "$or": [
                {"date": {"$gt": date_str}},
                {"date": date_str, "time": {"$gte": now_time}},
            ],
        },
        sort=[("date", ASCENDING), ("time", ASCENDING)],
    )

    return jsonify(
        {
            "routines": {
                "total": total_routines,
                "completed": completed_routines,
                "percentage": round(
                    completed_routines / total_routines * 100, 1
                )
                if total_routines > 0
                else 0,
            },
            "events_today": {
                "total": total_events_today,
                "completed": completed_events_today,
                "pending": total_events_today - completed_events_today,
            },
            "next_event": event_to_json(next_event_document)
            if next_event_document
            else None,
        }
    )


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000, debug=True)
