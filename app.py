import json
import os
import threading
from pathlib import Path

from flask import (
    Flask,
    Response,
    abort,
    jsonify,
    render_template,
    request,
    send_file,
    url_for,
)

from redazione import list_redazione, resolve_redazione_photo
from storage import (
    ensure_giornalino_pages,
    get_giornalino,
    list_giornalini,
    list_podcast_sections,
    resolve_media_file,
)

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "voci-dal-corridoio-dev-change-me")

VIEWS_NAMESPACE = os.environ.get(
    "VIEWS_NAMESPACE",
    "leofiore542.github.io-giornalino-podcast",
)
VIEWS_FILE = Path(__file__).resolve().parent / ".views.json"
_VIEWS_LOCK = threading.Lock()


def _read_local_views_map() -> dict[str, int]:
    if not VIEWS_FILE.is_file():
        return {}
    try:
        raw = json.loads(VIEWS_FILE.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            return {
                str(k): int(v)
                for k, v in raw.items()
                if isinstance(v, int) and v >= 0
            }
    except (OSError, ValueError, TypeError):
        pass
    return {}


def _get_local_views(slug: str) -> int:
    """Return the aggregate integer view count for a volume without modifying it."""
    with _VIEWS_LOCK:
        return _read_local_views_map().get(slug, 0)


def _increment_local_views(slug: str) -> int:
    """Increment and persist only the aggregate integer view count for a volume."""
    with _VIEWS_LOCK:
        counts = _read_local_views_map()
        next_count = counts.get(slug, 0) + 1
        counts[slug] = next_count

        tmp_path = VIEWS_FILE.with_suffix(".json.tmp")
        tmp_path.write_text(
            json.dumps(counts, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        os.replace(tmp_path, VIEWS_FILE)
        return next_count


@app.route("/")
def index():
    giornalini = list_giornalini()
    podcast_sections = list_podcast_sections()
    podcast_total = sum(len(section["episodes"]) for section in podcast_sections)
    redazione_count = len(list_redazione())
    return render_template(
        "index.html",
        giornalini=giornalini,
        podcast_sections=podcast_sections,
        podcast_total=podcast_total,
        redazione_count=redazione_count,
    )


@app.route("/giornalino")
def giornalino():
    return render_template(
        "giornalino.html",
        items=list_giornalini(),
        static_export=bool(app.config.get("STATIC_EXPORT", False)),
        views_namespace=VIEWS_NAMESPACE,
    )


@app.route("/giornalino/<slug>")
def giornalino_reader(slug):
    item = get_giornalino(slug)
    if item is None or not item["file_ready"]:
        abort(404)
    book = ensure_giornalino_pages(item["slug"])
    if book is None or not book["pages"]:
        abort(404)
    return render_template(
        "flipbook.html",
        item=item,
        book=book,
        static_export=bool(app.config.get("STATIC_EXPORT", False)),
        views_namespace=VIEWS_NAMESPACE,
    )


@app.route("/api/views/<slug>", methods=["GET", "POST"])
def giornalino_views(slug):
    item = get_giornalino(slug)
    if item is None or not item["file_ready"]:
        abort(404)
    if request.method == "POST":
        count = _increment_local_views(item["slug"])
    else:
        count = _get_local_views(item["slug"])
    response = jsonify({"views": count})
    response.headers["Cache-Control"] = "no-store"
    return response


@app.route("/podcast")
def podcast():
    sections = list_podcast_sections()
    total = sum(len(section["episodes"]) for section in sections)
    return render_template("podcast.html", sections=sections, total=total)


@app.route("/redazione")
@app.route("/chi-siamo")
def chi_siamo():
    members = list_redazione()
    docenti = [m for m in members if m["ruolo"] == "docente"]
    studenti = [m for m in members if m["ruolo"] == "studente"]
    return render_template(
        "redazione.html",
        docenti=docenti,
        studenti=studenti,
    )


@app.route("/scarica-app")
def scarica_app():
    return render_template("scarica_app.html")


@app.route("/media/redazione/<path:filename>")
def media_redazione(filename):
    path = resolve_redazione_photo(filename)
    if path is None:
        abort(404)
    return send_file(path)


@app.route("/media/<kind>/<path:relpath>")
def media_file(kind, relpath):
    path = resolve_media_file(kind, relpath)
    if path is None:
        abort(404)
    return send_file(path)


@app.route("/privacy")
def privacy():
    return render_template("privacy.html")


@app.route("/accessibilita")
def accessibilita():
    return render_template("accessibilita.html")


@app.route("/note-legali")
def note_legali():
    return render_template("note_legali.html")


@app.route("/manifest.webmanifest")
def web_manifest():
    root_url = url_for("index")
    manifest = {
        "id": root_url,
        "name": "Voci dal corridoio — Giornalino & Podcast",
        "short_name": "Voci Labriola",
        "description": (
            "Il giornalino scolastico e il podcast degli studenti del "
            "Liceo Scientifico Statale Antonio Labriola."
        ),
        "lang": "it",
        "dir": "ltr",
        "start_url": root_url,
        "scope": root_url,
        "display": "standalone",
        "orientation": "any",
        "background_color": "#f7f5ef",
        "theme_color": "#102438",
        "categories": ["education", "news", "magazines"],
        "icons": [
            {
                "src": url_for("static", filename="icons/icon-192.png"),
                "sizes": "192x192",
                "type": "image/png",
                "purpose": "any",
            },
            {
                "src": url_for("static", filename="icons/icon-512.png"),
                "sizes": "512x512",
                "type": "image/png",
                "purpose": "any",
            },
            {
                "src": url_for("static", filename="icons/icon-maskable-192.png"),
                "sizes": "192x192",
                "type": "image/png",
                "purpose": "maskable",
            },
            {
                "src": url_for("static", filename="icons/icon-maskable-512.png"),
                "sizes": "512x512",
                "type": "image/png",
                "purpose": "maskable",
            },
        ],
        "shortcuts": [
            {
                "name": "Giornalino",
                "short_name": "Giornalino",
                "description": "Sfoglia i numeri del giornalino",
                "url": url_for("giornalino"),
                "icons": [
                    {
                        "src": url_for("static", filename="icons/icon-192.png"),
                        "sizes": "192x192",
                        "type": "image/png",
                    }
                ],
            },
            {
                "name": "Podcast",
                "short_name": "Podcast",
                "description": "Ascolta le puntate del podcast",
                "url": url_for("podcast"),
                "icons": [
                    {
                        "src": url_for("static", filename="icons/icon-192.png"),
                        "sizes": "192x192",
                        "type": "image/png",
                    }
                ],
            },
            {
                "name": "Chi siamo",
                "short_name": "Redazione",
                "description": "Scopri la redazione del Liceo Labriola",
                "url": url_for("chi_siamo"),
                "icons": [
                    {
                        "src": url_for("static", filename="icons/icon-192.png"),
                        "sizes": "192x192",
                        "type": "image/png",
                    }
                ],
            },
        ],
    }
    return Response(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        mimetype="application/manifest+json",
    )


@app.route("/sw.js")
def service_worker():
    sw_path = Path(__file__).resolve().parent / "sw.js"
    if not sw_path.is_file():
        abort(404)
    response = Response(
        sw_path.read_text(encoding="utf-8"),
        mimetype="application/javascript",
    )
    response.headers["Cache-Control"] = "no-cache"
    return response


if __name__ == "__main__":
    app.run(debug=True, port=5001)
