import os
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageOps

_WORKER_DIR = str(Path(__file__).resolve().parents[3] / "worker")
if _WORKER_DIR not in sys.path:
    sys.path.insert(0, _WORKER_DIR)

from bg_remover import remove_background

# Exact 300 DPI official Indonesian ID photo sizes (width, height)
PHOTO_SIZES = {
    "2x3": (236, 354),
    "3x4": (354, 472),
    "4x6": (472, 709),
}

SHEET_4R_SIZE = (1200, 1800)
SHEET_GAP = 28
CUT_GUIDE_COLOR = "#d6d3d1"


def _as_bool(value, default: bool = True) -> bool:
    if isinstance(value, bool):
        return value
    if value is None:
        return default
    if isinstance(value, (int, float)):
        return bool(value)
    text = str(value).strip().lower()
    if text in ("false", "0", "no", "off", ""):
        return False
    if text in ("true", "1", "yes", "on"):
        return True
    return default


def _normalize_hex(raw: str, default: str = "#db1514") -> str:
    h = (raw or default).strip().lstrip("#")
    if len(h) == 3 and all(c in "0123456789abcdefABCDEF" for c in h):
        h = "".join(c * 2 for c in h)
    if len(h) != 6 or not all(c in "0123456789abcdefABCDEF" for c in h):
        h = default.lstrip("#")
    return f"#{h.lower()}"


def _hex_to_rgb(h: str) -> tuple[int, int, int]:
    norm = _normalize_hex(h)
    return (int(norm[1:3], 16), int(norm[3:5], 16), int(norm[5:7], 16))


def _smart_portrait_crop(img: Image.Image, target_w: int, target_h: int) -> Image.Image:
    """Cover-fit crop centered horizontally and slightly top-weighted for portraits."""
    src_w, src_h = img.size
    if src_w <= 0 or src_h <= 0:
        raise ValueError("Dimensi gambar tidak valid.")

    target_ratio = target_w / target_h
    src_ratio = src_w / src_h

    if src_ratio > target_ratio:
        crop_h = src_h
        crop_w = max(1, min(src_w, round(src_h * target_ratio)))
        x_offset = max(0, (src_w - crop_w) // 2)
        y_offset = 0
    else:
        crop_w = src_w
        crop_h = max(1, min(src_h, round(src_w / target_ratio)))
        x_offset = 0
        y_offset = max(0, min(src_h - crop_h, int((src_h - crop_h) * 0.22)))

    cropped = img.crop((x_offset, y_offset, x_offset + crop_w, y_offset + crop_h))
    return cropped.resize((target_w, target_h), Image.Resampling.LANCZOS)


def _build_4r_sheet(photo: Image.Image) -> tuple[Image.Image, int]:
    """Tile copies of the photo onto a white 1200x1800 4R sheet with cut guides."""
    sheet_w, sheet_h = SHEET_4R_SIZE
    tile_w, tile_h = photo.size
    gap = SHEET_GAP

    cols = max(1, (sheet_w - gap) // (tile_w + gap))
    rows = max(1, (sheet_h - gap) // (tile_h + gap))

    grid_w = cols * tile_w + (cols - 1) * gap
    grid_h = rows * tile_h + (rows - 1) * gap
    start_x = (sheet_w - grid_w) // 2
    start_y = (sheet_h - grid_h) // 2

    sheet = Image.new("RGB", (sheet_w, sheet_h), (255, 255, 255))
    draw = ImageDraw.Draw(sheet)

    count = 0
    for r in range(rows):
        for c in range(cols):
            x = start_x + c * (tile_w + gap)
            y = start_y + r * (tile_h + gap)
            sheet.paste(photo, (x, y))
            draw.rectangle(
                [x - 1, y - 1, x + tile_w, y + tile_h],
                outline=CUT_GUIDE_COLOR,
                width=1,
            )
            count += 1

    return sheet, count


def run(job: dict, progress):
    inputs = job.get("inputs") or []
    if not inputs:
        raise ValueError("Pilih foto terlebih dahulu.")

    opts = job.get("options") or {}
    out_dir = Path(job["outDir"])
    out_dir.mkdir(parents=True, exist_ok=True)

    size = str(opts.get("size", "3x4")).strip().lower()
    if size not in PHOTO_SIZES:
        size = "3x4"
    target_w, target_h = PHOTO_SIZES[size]

    bg_color = _normalize_hex(str(opts.get("bgColor", "#db1514")))
    bg_rgb = _hex_to_rgb(bg_color)
    remove_bg = _as_bool(opts.get("removeBg"), True)
    print_sheet = _as_bool(opts.get("printSheet"), True)

    output_format = str(opts.get("outputFormat", "jpg")).strip().lower()
    if output_format == "jpeg":
        output_format = "jpg"
    if output_format not in ("jpg", "png"):
        output_format = "jpg"

    in_path = Path(inputs[0]["path"])
    progress(15, "Membaca foto sumber...")
    with Image.open(in_path) as raw_img:
        img = ImageOps.exif_transpose(raw_img).copy()

    if remove_bg:
        progress(40, "Menghapus latar belakang secara offline (u2netp)...")
        models_dir = os.environ.get("LOCALKIT_MODELS_DIR")
        cutout = remove_background(img, model_name="u2netp", models_dir=models_dir)
        bg = Image.new("RGBA", cutout.size, (*bg_rgb, 255))
        bg.alpha_composite(cutout)
        composed = bg.convert("RGB")
    else:
        progress(40, "Menyiapkan gambar tanpa hapus background...")
        if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
            bg = Image.new("RGBA", img.size, (*bg_rgb, 255))
            bg.alpha_composite(img.convert("RGBA"))
            composed = bg.convert("RGB")
        else:
            composed = img.convert("RGB")

    progress(70, f"Memotong pas foto ukuran {size.replace('x', '×')} cm (300 DPI)...")
    pas_foto = _smart_portrait_crop(composed, target_w, target_h)

    ext = "png" if output_format == "png" else "jpg"
    mime = "image/png" if output_format == "png" else "image/jpeg"
    primary_name = f"pasfoto_{size}.{ext}"
    primary_path = out_dir / primary_name

    if output_format == "png":
        pas_foto.save(primary_path, format="PNG", dpi=(300, 300))
    else:
        pas_foto.save(primary_path, format="JPEG", quality=95, subsampling=0, dpi=(300, 300))

    files = [{"name": primary_name, "mime": mime}]
    sheet_count = 0

    if print_sheet:
        progress(88, "Menyusun lembar cetak 4R siap print...")
        sheet, sheet_count = _build_4r_sheet(pas_foto)
        sheet_name = f"pasfoto_{size}_cetak_4R.jpg"
        sheet.save(out_dir / sheet_name, format="JPEG", quality=95, dpi=(300, 300))
        files.append({"name": sheet_name, "mime": "image/jpeg"})

    progress(98, "Selesai menyiapkan pas foto...")
    return {
        "files": files,
        "meta": {
            "size": size,
            "dimensions": f"{target_w}x{target_h}",
            "sheetCount": sheet_count,
            "bgColor": bg_color,
        },
    }
