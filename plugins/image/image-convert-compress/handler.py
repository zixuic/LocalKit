from pathlib import Path
import zipfile
from PIL import Image

ALLOWED = {"png": "PNG", "jpg": "JPEG", "jpeg": "JPEG", "webp": "WEBP", "bmp": "BMP", "tiff": "TIFF", "avif": "AVIF"}


def _safe_stem(name: str) -> str:
    stem = Path(name).stem
    return "".join(c if c.isalnum() or c in "-_." else "_" for c in stem)[:80] or "image"


def run(job: dict, progress):
    inputs = job.get("inputs") or []
    if not inputs:
        raise ValueError("Pilih minimal 1 gambar.")
    opts = job.get("options") or {}
    out_dir = Path(job["outDir"])
    fmt = str(opts.get("format", "webp")).lower()
    if fmt not in ALLOWED:
        fmt = "webp"
    pil_fmt = ALLOWED[fmt]
    quality = max(10, min(100, int(opts.get("quality", 82))))

    out_paths = []
    in_total = 0
    out_total = 0

    for idx, f in enumerate(inputs):
        in_path = Path(f["path"])
        in_total += in_path.stat().st_size
        with Image.open(in_path) as img:
            if pil_fmt in ("JPEG", "BMP") and img.mode in ("RGBA", "LA", "P"):
                bg = Image.new("RGB", img.size, (255, 255, 255))
                alpha = img.convert("RGBA")
                bg.paste(alpha, mask=alpha.split()[3])
                img = bg
            elif pil_fmt == "JPEG" and img.mode != "RGB":
                img = img.convert("RGB")

            out_name = f"{_safe_stem(f['originalName'])}_{idx + 1}.{fmt}" if len(inputs) > 1 else f"{_safe_stem(f['originalName'])}.{fmt}"
            out_path = out_dir / out_name
            kwargs = {}
            if pil_fmt in ("JPEG", "WEBP", "AVIF"):
                kwargs["quality"] = quality
            if pil_fmt == "PNG":
                kwargs["optimize"] = True
            if pil_fmt == "JPEG":
                kwargs["optimize"] = True
            img.save(out_path, format=pil_fmt, **kwargs)
            out_total += out_path.stat().st_size
            out_paths.append(out_path)
        progress(int(((idx + 1) / len(inputs)) * 90), f"Mengonversi {f['originalName']}...")

    if len(out_paths) > 1:
        zip_name = "gambar_hasil.zip"
        zip_path = out_dir / zip_name
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
            for p in out_paths:
                zf.write(p, arcname=p.name)
                p.unlink(missing_ok=True)
        return {
            "files": [{"name": zip_name, "mime": "application/zip"}],
            "meta": {"count": len(out_paths), "inputSize": in_total, "outputSize": out_total, "format": fmt},
        }

    return {
        "files": [{"name": out_paths[0].name}],
        "meta": {"count": 1, "inputSize": in_total, "outputSize": out_total, "format": fmt},
    }
