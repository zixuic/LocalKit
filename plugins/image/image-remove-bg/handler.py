import os
import sys
from pathlib import Path
from PIL import Image

_WORKER_DIR = str(Path(__file__).resolve().parents[3] / "worker")
if _WORKER_DIR not in sys.path:
    sys.path.insert(0, _WORKER_DIR)

from bg_remover import remove_background


def _hex_to_rgb(h: str):
    h = (h or "#ffffff").lstrip("#")
    if len(h) != 6:
        return (255, 255, 255)
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def run(job: dict, progress):
    inputs = job.get("inputs") or []
    if not inputs:
        raise ValueError("Pilih gambar terlebih dahulu.")
    opts = job.get("options") or {}
    out_dir = Path(job["outDir"])
    model_name = str(opts.get("model", "u2netp"))
    if model_name not in ("u2netp", "isnet-general-use", "u2net"):
        model_name = "u2netp"
    bg_mode = str(opts.get("bgMode", "transparent"))
    bg_color = str(opts.get("bgColor", "#ffffff"))

    progress(20, f"Memuat model AI {model_name}...")
    models_dir = os.environ.get("LOCALKIT_MODELS_DIR")

    in_path = Path(inputs[0]["path"])
    with Image.open(in_path) as img:
        progress(50, "Menghapus latar belakang secara offline...")
        cutout = remove_background(img, model_name=model_name, models_dir=models_dir)

    if bg_mode == "solid":
        bg = Image.new("RGBA", cutout.size, (*_hex_to_rgb(bg_color), 255))
        bg.alpha_composite(cutout)
        final = bg.convert("RGB")
    else:
        final = cutout

    stem = "".join(c if c.isalnum() or c in "-_" else "_" for c in Path(inputs[0]["originalName"]).stem)[:70] or "image"
    out_name = f"{stem}_nobg.png"
    final.save(out_dir / out_name, format="PNG")
    progress(95, "Menyimpan hasil...")
    return {"files": [{"name": out_name, "mime": "image/png"}], "meta": {"model": model_name, "bgMode": bg_mode}}
