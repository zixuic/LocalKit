from pathlib import Path
import zipfile
from PIL import Image, ImageDraw, ImageFont


def _hex_to_rgb(h: str):
    h = (h or "#ffffff").lstrip("#")
    if len(h) != 6:
        return (255, 255, 255)
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


def _load_font(size: int):
    for cand in [
        "arial.ttf",
        "DejaVuSans.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "C:/Windows/Fonts/arial.ttf",
    ]:
        try:
            return ImageFont.truetype(cand, size)
        except Exception:
            continue
    return ImageFont.load_default()


def run(job: dict, progress):
    inputs = job.get("inputs") or []
    if not inputs:
        raise ValueError("Pilih minimal 1 gambar.")
    opts = job.get("options") or {}
    out_dir = Path(job["outDir"])
    text = str(opts.get("text") or "LocalKit").strip()
    opacity = max(5, min(100, int(opts.get("opacity", 45))))
    size = max(12, min(200, int(opts.get("fontSize", 36))))
    position = str(opts.get("position", "bottom-right"))
    r, g, b = _hex_to_rgb(str(opts.get("color", "#ffffff")))
    alpha = int((opacity / 100.0) * 255)
    font = _load_font(size)

    out_paths = []
    for idx, f in enumerate(inputs):
        with Image.open(f["path"]).convert("RGBA") as base:
            overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))
            draw = ImageDraw.Draw(overlay)
            bbox = draw.textbbox((0, 0), text, font=font)
            tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
            bw, bh = base.size

            if position == "tiled":
                step_x = max(tw + 60, 120)
                step_y = max(th + 80, 100)
                for y in range(0, bh, step_y):
                    for x in range(0, bw, step_x):
                        draw.text((x, y), text, fill=(r, g, b, alpha), font=font)
            else:
                pad = max(16, min(bw, bh) // 30)
                pos_map = {
                    "top-left": (pad, pad),
                    "top-right": (max(pad, bw - tw - pad), pad),
                    "center": ((bw - tw) // 2, (bh - th) // 2),
                    "bottom-left": (pad, max(pad, bh - th - pad)),
                    "bottom-right": (max(pad, bw - tw - pad), max(pad, bh - th - pad)),
                }
                xy = pos_map.get(position, pos_map["bottom-right"])
                draw.text(xy, text, fill=(r, g, b, alpha), font=font)

            merged = Image.alpha_composite(base, overlay)
            stem = "".join(c if c.isalnum() or c in "-_" else "_" for c in Path(f["originalName"]).stem)[:70] or "img"
            out_name = f"{stem}_wm_{idx + 1}.png" if len(inputs) > 1 else f"{stem}_wm.png"
            out_path = out_dir / out_name
            merged.save(out_path, format="PNG")
            out_paths.append(out_path)
        progress(int(((idx + 1) / len(inputs)) * 90), "Menambahkan watermark...")

    if len(out_paths) > 1:
        zip_name = "watermark_hasil.zip"
        with zipfile.ZipFile(out_dir / zip_name, "w", zipfile.ZIP_DEFLATED) as zf:
            for p in out_paths:
                zf.write(p, arcname=p.name)
                p.unlink(missing_ok=True)
        return {"files": [{"name": zip_name, "mime": "application/zip"}], "meta": {"count": len(out_paths)}}

    return {"files": [{"name": out_paths[0].name}], "meta": {"count": 1}}
