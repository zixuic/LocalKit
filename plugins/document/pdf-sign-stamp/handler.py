import base64
import io
from pathlib import Path
from PIL import Image
import pymupdf


MARGIN_PT = 40.0


def _clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def _load_signature_image(inputs: list, opts: dict) -> Image.Image:
    if len(inputs) >= 2 and inputs[1].get("path"):
        sig_path = Path(inputs[1]["path"])
        return Image.open(sig_path)

    data_url = str(opts.get("signatureDataUrl") or "").strip()
    if not data_url:
        raise ValueError("Gambar tanda tangan di canvas atau unggah file stempel PNG/WEBP.")

    if "," in data_url:
        header, b64_data = data_url.split(",", 1)
        if not header.startswith("data:image/"):
            raise ValueError("Format data tanda tangan tidak valid.")
    else:
        b64_data = data_url

    try:
        raw = base64.b64decode(b64_data)
    except Exception as exc:
        raise ValueError("Gagal membaca data tanda tangan.") from exc

    return Image.open(io.BytesIO(raw))


def _prepare_signature_png(img: Image.Image) -> tuple[bytes, int, int]:
    rgba = img.convert("RGBA")
    alpha = rgba.getchannel("A")
    bbox = alpha.getbbox()
    if bbox is None:
        raise ValueError("Gambar tanda tangan kosong. Silakan gambar ulang atau pilih PNG yang valid.")

    trimmed = rgba.crop(bbox)
    width, height = trimmed.size
    if width <= 0 or height <= 0:
        raise ValueError("Dimensi gambar tanda tangan tidak valid.")

    buf = io.BytesIO()
    trimmed.save(buf, format="PNG", optimize=True)
    return buf.getvalue(), width, height


def _resolve_target_pages(total: int, page_mode: str, page_number_raw) -> list[int]:
    if page_mode == "first":
        return [0]
    if page_mode == "all":
        return list(range(total))
    if page_mode == "specific":
        try:
            num = int(page_number_raw or 1)
        except (TypeError, ValueError):
            num = 1
        idx = max(0, min(total - 1, num - 1))
        return [idx]
    return [total - 1]


def _compute_rect(
    page_rect: pymupdf.Rect,
    im_w: int,
    im_h: int,
    position: str,
    width_percent: float,
    x_percent: float,
    y_percent: float,
) -> pymupdf.Rect:
    pw = page_rect.width
    ph = page_rect.height

    sig_w = pw * (width_percent / 100.0)
    aspect = im_h / im_w
    sig_h = sig_w * aspect

    max_h = max(24.0, ph - 2 * MARGIN_PT)
    if sig_h > max_h and position != "custom":
        scale = max_h / sig_h
        sig_w *= scale
        sig_h = max_h

    if position == "bottom-left":
        x0 = MARGIN_PT
        y0 = ph - MARGIN_PT - sig_h
    elif position == "bottom-center":
        x0 = (pw - sig_w) / 2.0
        y0 = ph - MARGIN_PT - sig_h
    elif position == "top-right":
        x0 = pw - MARGIN_PT - sig_w
        y0 = MARGIN_PT
    elif position == "top-left":
        x0 = MARGIN_PT
        y0 = MARGIN_PT
    elif position == "custom":
        x0 = pw * (x_percent / 100.0)
        y0 = ph * (y_percent / 100.0)
        x0 = _clamp(x0, 0.0, max(0.0, pw - sig_w))
        y0 = _clamp(y0, 0.0, max(0.0, ph - sig_h))
    else:
        # bottom-right (default)
        x0 = pw - MARGIN_PT - sig_w
        y0 = ph - MARGIN_PT - sig_h

    x0 = max(0.0, x0)
    y0 = max(0.0, y0)
    return pymupdf.Rect(x0, y0, x0 + sig_w, y0 + sig_h)


def run(job: dict, progress):
    inputs = job.get("inputs") or []
    if not inputs:
        raise ValueError("Pilih file PDF terlebih dahulu.")

    opts = job.get("options") or {}
    out_dir = Path(job["outDir"])
    in_path = Path(inputs[0]["path"])

    progress(15, "Memproses gambar tanda tangan...")
    sig_img = _load_signature_image(inputs, opts)
    sig_bytes, im_w, im_h = _prepare_signature_png(sig_img)

    page_mode = str(opts.get("pageMode") or "last").lower()
    page_number = opts.get("pageNumber", 1)
    position = str(opts.get("position") or "bottom-right").lower()

    try:
        width_percent = _clamp(float(opts.get("widthPercent", 24)), 8.0, 60.0)
    except (TypeError, ValueError):
        width_percent = 24.0

    try:
        x_percent = _clamp(float(opts.get("xPercent", 65)), 0.0, 95.0)
    except (TypeError, ValueError):
        x_percent = 65.0

    try:
        y_percent = _clamp(float(opts.get("yPercent", 80)), 0.0, 95.0)
    except (TypeError, ValueError):
        y_percent = 80.0

    progress(40, "Membuka dokumen PDF...")
    doc = pymupdf.open(in_path)
    try:
        total_pages = len(doc)
        if total_pages == 0:
            raise ValueError("File PDF tidak memiliki halaman.")

        target_pages = _resolve_target_pages(total_pages, page_mode, page_number)
        count = len(target_pages)

        for i, page_idx in enumerate(target_pages):
            pct = 45 + int(((i + 1) / max(1, count)) * 35)
            progress(pct, f"Menempelkan tanda tangan ke halaman {page_idx + 1}...")
            page = doc[page_idx]
            rect = _compute_rect(
                page.rect,
                im_w,
                im_h,
                position,
                width_percent,
                x_percent,
                y_percent,
            )
            page.insert_image(rect, stream=sig_bytes, keep_proportion=True, overlay=True)

        out_name = "dokumen_bertandatangan.pdf"
        out_path = out_dir / out_name
        progress(88, "Menyimpan PDF bertanda tangan...")
        doc.save(out_path, deflate=True, garbage=3)
    finally:
        doc.close()

    return {
        "files": [{"name": out_name, "mime": "application/pdf"}],
        "meta": {
            "pagesSigned": len(target_pages),
            "totalPages": total_pages,
        },
    }
