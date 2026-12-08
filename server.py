#!/usr/bin/env python3
"""
Toolbox – PDF, Bilder & mehr — Lokaler Produktions-Server
Startet die Anwendung ohne externe Abhängigkeiten auf macOS und Windows.
"""

import os
import re
import sys
import json
import mimetypes
import shutil
import socket
import subprocess
import threading
import uuid
import zipfile
import ssl
import tempfile
import webbrowser
import urllib.parse
import urllib.request
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

BASE_DIR = Path(__file__).resolve().parent
DIST_DIR = BASE_DIR / "dist"
GITHUB_RELEASE_API = "https://api.github.com/repos/pebe1965/PDF_Tool_ForAll/releases/latest"

IMAGE_EXTENSIONS = {
    ".jpg", ".jpeg", ".png", ".webp", ".gif", ".bmp",
    ".heic", ".heif", ".tif", ".tiff", ".avif",
}

FS_LOCK = threading.Lock()
ALLOWED_FS_FILES: set[str] = set()
ALLOWED_FS_DIRS: set[str] = set()


def _register_allowed_file(path: Path) -> str:
    resolved = str(path.resolve())
    with FS_LOCK:
        ALLOWED_FS_FILES.add(resolved)
    return resolved


def _register_allowed_dir(path: Path) -> str:
    resolved = str(path.resolve())
    with FS_LOCK:
        ALLOWED_FS_DIRS.add(resolved)
    return resolved


def _is_path_allowed(path: Path) -> bool:
    resolved = str(path.resolve())
    with FS_LOCK:
        if resolved in ALLOWED_FS_FILES:
            return True
        for d in ALLOWED_FS_DIRS:
            if resolved == d or resolved.startswith(d + os.sep):
                return True
    return False


def _pick_folder_native(prompt: str = "Ordner auswählen") -> tuple[str | None, bool, str | None]:
    """Öffnet den nativen Ordner-Auswahldialog (macOS/Windows).
    Rückgabe: (pfad, abgebrochen, fehler)
    """
    safe_prompt = prompt.replace('"', '\\"')
    try:
        if sys.platform == "darwin":
            script = f'POSIX path of (choose folder with prompt "{safe_prompt}")'
            res = subprocess.run(["osascript", "-e", script], capture_output=True, text=True)
            if res.returncode != 0:
                if "-128" in (res.stderr or ""):
                    return None, True, None
                return None, False, (res.stderr or "Ordner-Dialog fehlgeschlagen.").strip()
            folder = res.stdout.strip().rstrip("/")
            if not folder:
                return None, True, None
            return folder, False, None
        elif sys.platform == "win32":
            ps_script = (
                "Add-Type -AssemblyName System.Windows.Forms; "
                "$f = New-Object System.Windows.Forms.FolderBrowserDialog; "
                f"$f.Description = '{safe_prompt}'; "
                "if ($f.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { Write-Output $f.SelectedPath }"
            )
            res = subprocess.run(
                ["powershell", "-NoProfile", "-STA", "-Command", ps_script],
                capture_output=True, text=True
            )
            folder = res.stdout.strip()
            if not folder:
                return None, True, None
            return folder, False, None
        return None, False, "Nativer Ordner-Dialog wird auf diesem System nicht unterstützt."
    except Exception as exc:
        return None, False, str(exc)


def _pick_image_files_native(prompt: str = "Bilder auswählen") -> tuple[list[str], bool, str | None]:
    """Öffnet den nativen Mehrfach-Dateiauswahldialog für Bilder."""
    safe_prompt = prompt.replace('"', '\\"')
    try:
        if sys.platform == "darwin":
            script = (
                f'set chosen to choose file with prompt "{safe_prompt}" '
                'of type {"public.image"} with multiple selections allowed\n'
                'set out to ""\n'
                'repeat with f in chosen\n'
                '  set out to out & POSIX path of f & linefeed\n'
                'end repeat\n'
                'return out'
            )
            res = subprocess.run(["osascript", "-e", script], capture_output=True, text=True)
            if res.returncode != 0:
                if "-128" in (res.stderr or ""):
                    return [], True, None
                return [], False, (res.stderr or "Datei-Dialog fehlgeschlagen.").strip()
            paths = [line.strip() for line in res.stdout.splitlines() if line.strip()]
            return paths, len(paths) == 0, None
        elif sys.platform == "win32":
            ps_script = (
                "Add-Type -AssemblyName System.Windows.Forms; "
                "$d = New-Object System.Windows.Forms.OpenFileDialog; "
                "$d.Multiselect = $true; "
                f"$d.Title = '{safe_prompt}'; "
                "$d.Filter = 'Bilder|*.jpg;*.jpeg;*.png;*.webp;*.heic;*.heif;*.gif;*.bmp;*.tif;*.tiff;*.avif|Alle Dateien|*.*'; "
                "if ($d.ShowDialog() -eq [System.Windows.Forms.DialogResult]::OK) { $d.FileNames | ForEach-Object { Write-Output $_ } }"
            )
            res = subprocess.run(
                ["powershell", "-NoProfile", "-STA", "-Command", ps_script],
                capture_output=True, text=True
            )
            paths = [line.strip() for line in res.stdout.splitlines() if line.strip()]
            return paths, len(paths) == 0, None
        return [], False, "Nativer Datei-Dialog wird auf diesem System nicht unterstützt."
    except Exception as exc:
        return [], False, str(exc)


def _list_images_in_folder(folder: Path, recursive: bool = False) -> list[dict]:
    items = []
    iterator = folder.rglob("*") if recursive else folder.iterdir()
    for p in iterator:
        try:
            if not p.is_file():
                continue
            if p.name.startswith("."):
                continue
            if p.suffix.lower() not in IMAGE_EXTENSIONS:
                continue
            stat = p.stat()
            resolved = _register_allowed_file(p)
            items.append({
                "path": resolved,
                "name": p.name,
                "dir": str(p.parent),
                "size": stat.st_size,
                "lastModified": int(stat.st_mtime * 1000),
            })
        except OSError:
            continue
    items.sort(key=lambda x: x["name"].lower())
    return items


def _sanitize_rel_path(rel: str) -> Path | None:
    """Prüft einen relativen Zielpfad (Dateiname oder Unterordner/Dateiname) auf Sicherheit."""
    cleaned = rel.replace("\\", "/").strip("/")
    if not cleaned:
        return None
    parts = [p.strip() for p in cleaned.split("/") if p.strip()]
    if not parts:
        return None
    for part in parts:
        if part in (".", "..") or "\x00" in part:
            return None
    return Path(*parts)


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

        if self.path == "/api/fs/pick-folder":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                payload = json.loads(self.rfile.read(length).decode("utf-8")) if length > 0 else {}
                prompt = str(payload.get("prompt", "Ordner auswählen"))
                folder, cancelled, err = _pick_folder_native(prompt)
                if err:
                    self._send_json(500, {"ok": False, "error": err})
                    return
                if cancelled or not folder:
                    self._send_json(200, {"ok": True, "cancelled": True})
                    return
                folder_path = Path(folder)
                if not folder_path.is_dir():
                    self._send_json(400, {"ok": False, "error": "Der gewählte Ordner existiert nicht."})
                    return
                resolved = _register_allowed_dir(folder_path)
                self._send_json(200, {"ok": True, "cancelled": False, "path": resolved})
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

        if self.path == "/api/fs/pick-files":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                payload = json.loads(self.rfile.read(length).decode("utf-8")) if length > 0 else {}
                prompt = str(payload.get("prompt", "Bilder auswählen"))
                paths, cancelled, err = _pick_image_files_native(prompt)
                if err:
                    self._send_json(500, {"ok": False, "error": err})
                    return
                if cancelled or not paths:
                    self._send_json(200, {"ok": True, "cancelled": True, "files": []})
                    return
                files = []
                for raw in paths:
                    p = Path(raw)
                    if not p.is_file():
                        continue
                    stat = p.stat()
                    resolved = _register_allowed_file(p)
                    _register_allowed_dir(p.parent)
                    files.append({
                        "path": resolved,
                        "name": p.name,
                        "dir": str(p.parent),
                        "size": stat.st_size,
                        "lastModified": int(stat.st_mtime * 1000),
                    })
                self._send_json(200, {"ok": True, "cancelled": False, "files": files})
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

        if self.path == "/api/fs/list-images":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                payload = json.loads(self.rfile.read(length).decode("utf-8")) if length > 0 else {}
                folder_str = str(payload.get("path", "")).strip()
                recursive = bool(payload.get("recursive", False))
                folder = Path(folder_str)
                if not folder_str or not folder.is_dir():
                    self._send_json(400, {"ok": False, "error": "Ordner nicht gefunden."})
                    return
                if not _is_path_allowed(folder):
                    self._send_json(403, {"ok": False, "error": "Zugriff auf diesen Ordner nicht freigegeben."})
                    return
                files = _list_images_in_folder(folder, recursive=recursive)
                self._send_json(200, {"ok": True, "files": files})
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

        if self.path == "/api/fs/batch-rename":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length <= 0 or length > 20 * 1024 * 1024:
                    self._send_json(400, {"ok": False, "error": "Ungültige Anfragegröße."})
                    return
                payload = json.loads(self.rfile.read(length).decode("utf-8"))
                mode = str(payload.get("mode", "copy"))
                if mode not in ("rename", "copy", "move"):
                    self._send_json(400, {"ok": False, "error": "Ungültiger Modus."})
                    return
                target_dir_str = str(payload.get("targetDir", "")).strip()
                target_dir: Path | None = None
                if mode in ("copy", "move"):
                    if not target_dir_str:
                        self._send_json(400, {"ok": False, "error": "Kein Zielordner angegeben."})
                        return
                    target_dir = Path(target_dir_str)
                    if not target_dir.is_dir() or not _is_path_allowed(target_dir):
                        self._send_json(403, {"ok": False, "error": "Zielordner ist ungültig oder nicht freigegeben."})
                        return

                items = payload.get("items", [])
                if not isinstance(items, list) or not items:
                    self._send_json(400, {"ok": False, "error": "Keine Dateien zum Verarbeiten."})
                    return

                succeeded = []
                failed = []
                undo_log = []

                # Phase 1: Validieren und Zielpfade berechnen
                planned: list[tuple[Path, Path, str]] = []
                for entry in items:
                    src_str = str(entry.get("sourcePath", "")).strip()
                    rel_str = str(entry.get("targetRelativePath", "")).strip()
                    src = Path(src_str)
                    rel = _sanitize_rel_path(rel_str)
                    if not src_str or not src.is_file() or not _is_path_allowed(src):
                        failed.append({"sourcePath": src_str, "error": "Quelldatei nicht gefunden oder nicht freigegeben."})
                        continue
                    if rel is None:
                        failed.append({"sourcePath": src_str, "error": "Ungültiger Zielname."})
                        continue
                    base_dir = src.parent if mode == "rename" else target_dir
                    assert base_dir is not None
                    dst = base_dir / rel
                    planned.append((src, dst, rel_str))

                if mode == "copy":
                    for src, dst, _ in planned:
                        try:
                            dst.parent.mkdir(parents=True, exist_ok=True)
                            final_dst = dst
                            if final_dst.exists():
                                stem, suf = final_dst.stem, final_dst.suffix
                                idx = 2
                                while final_dst.exists():
                                    final_dst = final_dst.with_name(f"{stem}_{idx}{suf}")
                                    idx += 1
                            shutil.copy2(str(src), str(final_dst))
                            _register_allowed_file(final_dst)
                            succeeded.append({"sourcePath": str(src), "targetPath": str(final_dst)})
                            undo_log.append({"mode": "copy", "sourcePath": str(src), "targetPath": str(final_dst)})
                        except Exception as exc:
                            failed.append({"sourcePath": str(src), "error": str(exc)})
                else:
                    # Zwei-Phasen-Umbenennung/Verschiebung (sicher bei Case-Only-Renames & Tausch)
                    staged: list[tuple[Path, Path, Path]] = []
                    for src, dst, _ in planned:
                        try:
                            if str(src) == str(dst):
                                succeeded.append({"sourcePath": str(src), "targetPath": str(dst)})
                                continue
                            tmp_name = f".toolbox_tmp_{uuid.uuid4().hex[:10]}{src.suffix}"
                            tmp_path = src.parent / tmp_name
                            os.rename(str(src), str(tmp_path))
                            staged.append((src, tmp_path, dst))
                        except Exception as exc:
                            failed.append({"sourcePath": str(src), "error": str(exc)})

                    for orig_src, tmp_path, dst in staged:
                        try:
                            dst.parent.mkdir(parents=True, exist_ok=True)
                            final_dst = dst
                            if final_dst.exists():
                                stem, suf = final_dst.stem, final_dst.suffix
                                idx = 2
                                while final_dst.exists():
                                    final_dst = final_dst.with_name(f"{stem}_{idx}{suf}")
                                    idx += 1
                            shutil.move(str(tmp_path), str(final_dst))
                            _register_allowed_file(final_dst)
                            succeeded.append({"sourcePath": str(orig_src), "targetPath": str(final_dst)})
                            undo_log.append({"mode": mode, "sourcePath": str(orig_src), "targetPath": str(final_dst)})
                        except Exception as exc:
                            # Rollback dieser Datei versuchen
                            try:
                                if tmp_path.exists() and not orig_src.exists():
                                    os.rename(str(tmp_path), str(orig_src))
                            except Exception:
                                pass
                            failed.append({"sourcePath": str(orig_src), "error": str(exc)})

                self._send_json(200, {
                    "ok": True,
                    "succeeded": succeeded,
                    "failed": failed,
                    "undoLog": undo_log,
                })
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

        if self.path == "/api/fs/save-file":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                if length <= 0 or length > 120 * 1024 * 1024:
                    self._send_json(400, {"ok": False, "error": "Ungültige Dateigröße."})
                    return
                parsed_url = urllib.parse.urlparse(self.path)
                _ = parsed_url
                target_dir_str = urllib.parse.unquote(self.headers.get("X-Target-Dir", "")).strip()
                rel_str = urllib.parse.unquote(self.headers.get("X-Relative-Path", "")).strip()
                if not target_dir_str or not rel_str:
                    self._send_json(400, {"ok": False, "error": "Zielordner oder Dateiname fehlt."})
                    return
                target_dir = Path(target_dir_str)
                rel = _sanitize_rel_path(rel_str)
                if not target_dir.is_dir() or not _is_path_allowed(target_dir) or rel is None:
                    self._send_json(403, {"ok": False, "error": "Zielordner ungültig oder nicht freigegeben."})
                    return
                data = self.rfile.read(length)
                dst = target_dir / rel
                dst.parent.mkdir(parents=True, exist_ok=True)
                final_dst = dst
                if final_dst.exists():
                    stem, suf = final_dst.stem, final_dst.suffix
                    idx = 2
                    while final_dst.exists():
                        final_dst = final_dst.with_name(f"{stem}_{idx}{suf}")
                        idx += 1
                final_dst.write_bytes(data)
                _register_allowed_file(final_dst)
                self._send_json(200, {"ok": True, "targetPath": str(final_dst)})
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

        if self.path == "/api/fs/undo-rename":
            try:
                length = int(self.headers.get("Content-Length", "0"))
                payload = json.loads(self.rfile.read(length).decode("utf-8")) if length > 0 else {}
                undo_log = payload.get("undoLog", [])
                if not isinstance(undo_log, list) or not undo_log:
                    self._send_json(400, {"ok": False, "error": "Keine Rückgängig-Daten vorhanden."})
                    return

                restored = 0
                errors = []
                # Zwei-Phasen-Rollback für rename/move
                staged: list[tuple[Path, Path]] = []
                for entry in reversed(undo_log):
                    entry_mode = entry.get("mode", "")
                    src = Path(str(entry.get("sourcePath", "")))
                    dst = Path(str(entry.get("targetPath", "")))
                    if not _is_path_allowed(dst):
                        errors.append(f"Pfad nicht freigegeben: {dst.name}")
                        continue
                    try:
                        if entry_mode == "copy":
                            if dst.is_file():
                                dst.unlink()
                                restored += 1
                        else:
                            if dst.is_file():
                                tmp_path = dst.parent / f".toolbox_undo_{uuid.uuid4().hex[:10]}{dst.suffix}"
                                os.rename(str(dst), str(tmp_path))
                                staged.append((tmp_path, src))
                    except Exception as exc:
                        errors.append(f"{dst.name}: {exc}")

                for tmp_path, orig_src in staged:
                    try:
                        orig_src.parent.mkdir(parents=True, exist_ok=True)
                        shutil.move(str(tmp_path), str(orig_src))
                        _register_allowed_file(orig_src)
                        restored += 1
                    except Exception as exc:
                        errors.append(f"{orig_src.name}: {exc}")

                self._send_json(200, {"ok": True, "restored": restored, "errors": errors})
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

        self._send_json(404, {"ok": False, "error": "Not found"})

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/fs/capabilities":
            self._send_json(200, {
                "ok": True,
                "desktop": True,
                "platform": sys.platform,
            })
            return

        if parsed.path == "/api/fs/read-file":
            qs = urllib.parse.parse_qs(parsed.query)
            file_str = (qs.get("path") or [""])[0]
            if not file_str:
                self._send_json(400, {"ok": False, "error": "Kein Pfad angegeben."})
                return
            file_path = Path(file_str)
            if not file_path.is_file() or not _is_path_allowed(file_path):
                self._send_json(403, {"ok": False, "error": "Datei nicht gefunden oder nicht freigegeben."})
                return
            try:
                data = file_path.read_bytes()
                ctype, _ = mimetypes.guess_type(str(file_path))
                self.send_response(200)
                self.send_header("Content-Type", ctype or "application/octet-stream")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)
            except Exception as exc:
                self._send_json(500, {"ok": False, "error": str(exc)})
            return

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
