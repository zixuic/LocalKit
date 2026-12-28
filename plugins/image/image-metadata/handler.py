import json
from pathlib import Path
from PIL import Image, ExifTags


def _safe_val(v):
    if isinstance(v, bytes):
        return f"<{len(v)} bytes>"
    if isinstance(v, (int, float, str, bool)) or v is None:
        return v
    return str(v)[:200]


def run(job: dict, progress):
    inputs = job.get("inputs") or []
    if not inputs:
        raise ValueError("Pilih file gambar terlebih dahulu.")
    opts = job.get("options") or {}
    out_dir = Path(job["outDir"])
    strip = bool(opts.get("strip", True))

    in_path = Path(inputs[0]["path"])
    exif_dict = {}
    with Image.open(in_path) as img:
        info = {
            "format": img.format,
            "mode": img.mode,
            "size": f"{img.width}x{img.height}",
        }
        try:
            raw_exif = img.getexif()
            for tag_id, val in raw_exif.items():
                name = ExifTags.TAGS.get(tag_id, str(tag_id))
                exif_dict[name] = _safe_val(val)
        except Exception:
            pass

        files = []
        if strip:
            progress(60, "Menghapus seluruh metadata EXIF...")
            ext = in_path.suffix.lower()
            fmt_map = {".jpg": ("JPEG", ".jpg"), ".jpeg": ("JPEG", ".jpg"), ".png": ("PNG", ".png"), ".webp": ("WEBP", ".webp"), ".tiff": ("TIFF", ".tiff")}
            pil_fmt, out_ext = fmt_map.get(Path(inputs[0]["originalName"]).suffix.lower(), ("PNG", ".png"))
            clean = Image.new(img.mode, img.size)
            clean.putdata(list(img.getdata()))
            stem = "".join(c if c.isalnum() or c in "-_" else "_" for c in Path(inputs[0]["originalName"]).stem)[:70] or "image"
            out_name = f"{stem}_clean{out_ext}"
            kwargs = {"quality": 95} if pil_fmt in ("JPEG", "WEBP") else {}
            clean.save(out_dir / out_name, format=pil_fmt, **kwargs)
            files.append({"name": out_name})

    return {
        "files": files,
        "meta": {"info": info, "exif": exif_dict, "exifCount": len(exif_dict), "text": json.dumps({"info": info, "exif": exif_dict}, indent=2)},
    }
