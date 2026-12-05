#!/usr/bin/env python3
"""
Toolbox – PDF, Bilder & mehr — Lokaler Produktions-Server
Startet die Anwendung ohne externe Abhängigkeiten auf macOS und Windows.
"""

import os
import re
import sys
import json
import shutil
import socket
import subprocess
import zipfile
import ssl
import tempfile
import webbrowser
import urllib.request
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

BASE_DIR = Path(__file__).resolve().parent
DIST_DIR = BASE_DIR / "dist"
GITHUB_RELEASE_API = "https://api.github.com/repos/pebe1965/PDF_Tool_ForAll/releases/latest"


def make_ssl_context():
    """SSL-Kontext mit Stammzertifikaten.

    Das Python von python.org bringt auf macOS keine Zertifikate mit (solange
    "Install Certificates.command" nicht ausgeführt wurde). Dann schlägt jede
    HTTPS-Verbindung mit CERTIFICATE_VERIFY_FAILED fehl. Daher greifen wir
    nacheinander auf certifi und die Zertifikatsdateien des Systems zurück.
    """
    ctx = ssl.create_default_context()
    if ctx.cert_store_stats().get("x509_ca", 0) > 0:
        return ctx
    candidates = []
    try:
        import certifi  # optional
        candidates.append(certifi.where())
    except Exception:
        pass
    candidates += [
        "/etc/ssl/cert.pem",                    # macOS
        "/private/etc/ssl/cert.pem",
        "/etc/ssl/certs/ca-certificates.crt",   # Debian/Ubuntu
        "/etc/pki/tls/certs/ca-bundle.crt",     # Fedora/RHEL
    ]
    for path in candidates:
        try:
            if path and os.path.isfile(path):
                ctx.load_verify_locations(cafile=path)
                if ctx.cert_store_stats().get("x509_ca", 0) > 0:
                    return ctx
        except Exception:
            continue
    return ctx


SSL_CONTEXT = make_ssl_context()

def find_free_port(preferred_ports=(5173, 8080, 8000)):
    for port in preferred_ports:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            try:
                s.bind(('127.0.0.1', port))
                return port
            except OSError:
                continue
    # Let OS assign random free port
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(('127.0.0.1', 0))
        return s.getsockname()[1]

class SinglePageAppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(DIST_DIR), **kwargs)

    def log_message(self, format, *args):
        # Quiet terminal logging
        pass

    def end_headers(self):
        # Enable CORS and caching headers
        self.send_header('Cache-Control', 'no-cache, must-revalidate')
        super().end_headers()

    def _send_json(self, status_code, payload):
        body = json.dumps(payload).encode('utf-8')
        self.send_response(status_code)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        if self.path == "/api/self-update":
            try:
                req = urllib.request.Request(
                    GITHUB_RELEASE_API,
                    headers={"Accept": "application/vnd.github.v3+json", "User-Agent": "Toolbox-Updater"}
                )
                with urllib.request.urlopen(req, timeout=20, context=SSL_CONTEXT) as resp:
                    release_data = json.loads(resp.read().decode("utf-8"))

                tag_name = release_data.get("tag_name", "").lstrip("vV")
                assets = release_data.get("assets", [])
                zip_url = None
                for asset in assets:
                    name = asset.get("name", "").lower()
                    if name.endswith(".zip"):
                        zip_url = asset.get("browser_download_url")
                        break

                if not zip_url:
                    self._send_json(400, {"ok": False, "error": "Kein Update-Archiv (.zip) im GitHub Release gefunden."})
                    return

                with tempfile.TemporaryDirectory() as tmpdir:
                    tmp_path = Path(tmpdir)
                    zip_file_path = tmp_path / "update.zip"
                    dl_req = urllib.request.Request(zip_url, headers={"User-Agent": "Toolbox-Updater"})
                    with urllib.request.urlopen(dl_req, timeout=60, context=SSL_CONTEXT) as dl_resp, open(zip_file_path, "wb") as out_f:
                        shutil.copyfileobj(dl_resp, out_f)

                    extract_dir = tmp_path / "extracted"
                    with zipfile.ZipFile(zip_file_path, "r") as zf:
                        zf.extractall(extract_dir)

                    new_dist = extract_dir / "dist"
                    if not new_dist.exists() or not (new_dist / "index.html").exists():
                        self._send_json(400, {"ok": False, "error": "Ungültiges Update-Paket (dist/index.html fehlt)."})
                        return

                    # Replace dist/ directory atomically via backup
                    backup_dist = BASE_DIR / "dist_backup"
                    if backup_dist.exists():
                        shutil.rmtree(backup_dist, ignore_errors=True)
                    if DIST_DIR.exists():
                        shutil.move(str(DIST_DIR), str(backup_dist))
                    shutil.copytree(str(new_dist), str(DIST_DIR))
                    shutil.rmtree(backup_dist, ignore_errors=True)

                    # Also update server.py if included
                    new_server = extract_dir / "server.py"
                    if new_server.exists():
                        shutil.copy2(str(new_server), str(BASE_DIR / "server.py"))

                self._send_json(200, {"ok": True, "version": tag_name})
            except Exception as exc:
                msg = str(exc)
                if "CERTIFICATE_VERIFY_FAILED" in msg:
                    msg = ("Die sichere Verbindung zu GitHub konnte nicht geprüft werden "
                           "(Zertifikate fehlen). Bitte das Update einmal über den "
                           "Download-Knopf installieren.")
                self._send_json(500, {"ok": False, "error": msg})
            return

        if self.path == "/api/signature-open-mail":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length <= 0 or length > 10 * 1024 * 1024:
                    self._send_json(400, {"ok": False, "error": "Ungültige Dateigröße."})
                    return
                payload = json.loads(self.rfile.read(length).decode("utf-8"))
                eml_content = payload.get("eml", "")
                raw_name = payload.get("filename", "Signatur")
                if not isinstance(eml_content, str) or not eml_content.strip():
                    self._send_json(400, {"ok": False, "error": "Keine E-Mail-Daten erhalten."})
                    return
                safe_name = re.sub(r"[^A-Za-z0-9._-]+", "_", str(raw_name)).strip("._") or "Signatur"
                if not safe_name.lower().endswith(".eml"):
                    safe_name += ".eml"
                target = Path(tempfile.gettempdir()) / f"Toolbox_{safe_name}"
                target.write_text(eml_content, encoding="utf-8")
                if sys.platform == "darwin":
                    subprocess.Popen(["open", "-a", "Mail", str(target)])
                elif sys.platform == "win32":
                    os.startfile(str(target))  # type: ignore[attr-defined]
                else:
                    subprocess.Popen(["xdg-open", str(target)])
                self._send_json(200, {"ok": True, "path": str(target)})
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

        if self.path == "/api/signature-copy-rtf":
            try:
                if sys.platform != "darwin":
                    self._send_json(400, {"ok": False, "error": "Nur unter macOS verfügbar."})
                    return
                length = int(self.headers.get("Content-Length", "0"))
                if length <= 0 or length > 8 * 1024 * 1024:
                    self._send_json(400, {"ok": False, "error": "Ungültige Größe."})
                    return
                payload = json.loads(self.rfile.read(length).decode("utf-8"))
                html_str = payload.get("html", "")
                if not isinstance(html_str, str) or not html_str.strip():
                    self._send_json(400, {"ok": False, "error": "Kein HTML erhalten."})
                    return
                doc_html = f'<!doctype html><html><head><meta charset="utf-8"></head><body>{html_str}</body></html>'
                conv = subprocess.run(
                    ["textutil", "-convert", "rtf", "-stdin", "-stdout", "-format", "html", "-inputencoding", "UTF-8"],
                    input=doc_html.encode("utf-8"),
                    capture_output=True,
                    check=True,
                )
                subprocess.run(["pbcopy"], input=conv.stdout, check=True)
                self._send_json(200, {"ok": True})
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

        self._send_json(404, {"ok": False, "error": "Not found"})

    def do_GET(self):
        # SPA routing: if path doesn't point to an existing file, serve index.html
        path = self.translate_path(self.path)
        if not os.path.exists(path) or os.path.isdir(path):
            self.path = "/index.html"
        return super().do_GET()

def main():
    if not DIST_DIR.exists() or not (DIST_DIR / "index.html").exists():
        print("❌ Das 'dist'-Verzeichnis wurde nicht gefunden.")
        print("Bitte führe zuerst './start.sh' oder 'npm run build' aus.")
        sys.exit(1)

    port = find_free_port()
    url = f"http://localhost:{port}"

    server = ThreadingHTTPServer(('127.0.0.1', port), SinglePageAppHandler)
    print("=" * 60)
    print("🚀 Toolbox – PDF, Bilder & mehr — Lokale Desktop-Engine läuft!")
    print(f"🌐 Geöffnet auf: {url}")
    print("🔒 100 % lokal, ohne Cloud & ohne Datenübertragung.")
    print("Drücke [Ctrl + C] im Terminal, um das Tool zu beenden.")
    print("=" * 60)

    # Automatically open browser if not --no-browser
    if "--no-browser" not in sys.argv:
        try:
            webbrowser.open(url)
        except Exception:
            pass

    import signal
    def _sigterm_handler(signum, frame):
        server.server_close()
        sys.exit(0)

    try:
        signal.signal(signal.SIGTERM, _sigterm_handler)
    except Exception:
        pass

    try:
        server.serve_forever()
    except (KeyboardInterrupt, SystemExit):
        print("\n👋 Toolbox – PDF, Bilder & mehr beendet. Auf Wiedersehen!")
        server.server_close()

if __name__ == "__main__":
    main()
