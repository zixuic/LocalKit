"""On-demand NDJSON Python worker for LocalKit.

Reads JSON commands line-by-line from stdin, lazily imports the requested
plugin handler.py, emits progress events, and returns results over stdout.
Any stray print() calls inside third-party libraries are routed to stderr
so stdout always carries valid NDJSON messages.
"""

from __future__ import annotations

import contextlib
import importlib.util
import json
import os
import sys
import traceback
from pathlib import Path

# Keep native threads bounded for low-RAM / 2-core environments
os.environ.setdefault("OMP_NUM_THREADS", "2")
os.environ.setdefault("OPENBLAS_NUM_THREADS", "2")
os.environ.setdefault("MKL_NUM_THREADS", "2")

_STDOUT = sys.stdout
_MODULE_CACHE: dict[str, object] = {}


def emit(payload: dict) -> None:
    _STDOUT.write(json.dumps(payload, ensure_ascii=False) + "\n")
    _STDOUT.flush()


def load_plugin_module(plugin_path: str):
    resolved = str(Path(plugin_path).resolve())
    cached = _MODULE_CACHE.get(resolved)
    if cached is not None:
        return cached
    spec = importlib.util.spec_from_file_location(
        f"localkit_plugin_{abs(hash(resolved))}", resolved
    )
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Tidak dapat memuat modul plugin: {resolved}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    _MODULE_CACHE[resolved] = mod
    return mod


def handle_run(msg: dict) -> None:
    job_id = msg.get("jobId", "")
    plugin_path = msg.get("pluginPath", "")
    out_dir = msg.get("outDir", "")
    Path(out_dir).mkdir(parents=True, exist_ok=True)

    def progress(percent: int | float, stage: str = "") -> None:
        emit(
            {
                "type": "progress",
                "jobId": job_id,
                "percent": max(0, min(99, int(percent))),
                "stage": str(stage)[:120],
            }
        )

    try:
        with contextlib.redirect_stdout(sys.stderr):
            mod = load_plugin_module(plugin_path)
            if not hasattr(mod, "run"):
                raise RuntimeError("Plugin Python tidak memiliki fungsi run(job, progress).")
            result = mod.run(msg, progress) or {}

        raw_files = result.get("files") or []
        files = []
        for f in raw_files:
            name = f["name"] if isinstance(f, dict) else str(f)
            full = Path(out_dir) / name
            if full.is_file():
                entry = {"name": name, "size": full.stat().st_size}
                if isinstance(f, dict) and f.get("mime"):
                    entry["mime"] = f["mime"]
                files.append(entry)

        emit(
            {
                "type": "result",
                "jobId": job_id,
                "files": files,
                "meta": result.get("meta") or {},
            }
        )
    except ImportError as exc:
        emit(
            {
                "type": "error",
                "jobId": job_id,
                "code": "MISSING_DEP",
                "message": f"Dependensi Python belum terpasang ({exc.name}). Jalankan npm run setup:ai bila modul opsional.",
            }
        )
    except Exception as exc:
        traceback.print_exc(file=sys.stderr)
        emit(
            {
                "type": "error",
                "jobId": job_id,
                "code": "PLUGIN_ERROR",
                "message": str(exc)[:600] or "Gagal memproses di Python worker.",
            }
        )


def main() -> None:
    for raw_line in sys.stdin:
        line = raw_line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except json.JSONDecodeError:
            continue

        cmd = msg.get("cmd")
        if cmd == "shutdown":
            break
        if cmd == "ping":
            emit({"type": "pong", "jobId": msg.get("jobId", "")})
            continue
        if cmd == "run":
            handle_run(msg)


if __name__ == "__main__":
    main()
