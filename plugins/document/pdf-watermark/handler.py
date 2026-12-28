import io
import re
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import pymupdf


FONT_CANDIDATES = (
    r"C:\Windows\Fonts\arialbd.ttf",
    r"C:\Windows\Fonts\segoeuib.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
)

HEX_COLOR_RE = re.compile(r"^#?(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")
VALID_LAYOUTS = ("center", "tile", "header_footer")
VALID_PAGE_MODES = ("all", "first", "last", "custom")


def _clamp(value: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, value))


def _parse_hex_color(raw: object, default: str = "#1473e6") -> tuple[int, int, int]:
    val = str(raw or "").strip() or default
    if not HEX_COLOR_RE.match(val):
        raise ValueError("Format warna hex tidak valid (contoh: #1473e6).")
    h = val.lstrip("#")
    if len(h) == 3:
        h = "".join(c * 2 for c in h)
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def _load_font(size_px: int) -> ImageFont.ImageFont | ImageFont.FreeTypeFont:
    for path in FONT_CANDIDATES:
        if Path(path).is_file():
            try:
                return ImageFont.truetype(path, size=size_px)
            except OSError:
                continue
    try:
        return ImageFont.load_default(size=size_px)
    except TypeError:
        return ImageFont.load_default()


def _parse_page_range(raw: str, total: int) -> list[int]:
    cleaned = raw.strip()
    if not cleaned:
        raise ValueError("Masukkan rentang halaman (contoh: 1-3,5).")

    indices: set[int] = set()
    for part in cleaned.split(","):
        token = part.strip()
        if not token:
            continue
        if "-" in token:
            pieces = token.split("-")
            if len(pieces) != 2:
                raise ValueError(f"Format rentang halaman tidak valid: '{token}'.")
            try:
                start = int(pieces[0].strip())
                end = int(pieces[1].strip())
            except ValueError as exc:
                raise ValueError(f"Nomor halaman harus berupa angka: '{token}'.") from exc
            if start < 1 or end < 1:
                raise ValueError("Nomor halaman harus mulai dari 1.")
            lo, hi = min(start, end), max(start, end)
            if lo > total:
                continue
            for p in range(lo, min(hi, total) + 1):
                indices.add(p - 1)
        else:
            try:
                num = int(token)
            except ValueError as exc:
                raise ValueError(f"Nomor halaman tidak valid: '{token}'.") from exc
            if num < 1:
                raise ValueError("Nomor halaman harus mulai dari 1.")
            if num <= total:
                indices.add(num - 1)

    if not indices:
        raise ValueError(f"Tidak ada halaman valid dalam rentang '{cleaned}' (total {total} halaman).")
    return sorted(indices)


def _resolve_target_pages(total: int, mode: str, page_range: str) -> list[int]:
    if mode == "first":
        return [0]
    if mode == "last":
        return [total - 1]
    if mode == "custom":
        return _parse_page_range(page_range, total)
    return list(range(total))


def _render_watermark_png(
    text: str,
    rgb: tuple[int, int, int],
    opacity: float,
    angle: float,
    font_size_pt: float,
) -> tuple[bytes, float, float]:
    """Render watermark text at 2x scale as transparent RGBA PNG with true alpha."""
    scale = 2
    font_px = max(12, int(round(font_size_pt * scale)))
    font = _load_font(font_px)

    probe = Image.new("RGBA", (1, 1), (0, 0, 0, 0))
    probe_draw = ImageDraw.Draw(probe)
    bbox = probe_draw.textbbox((0, 0), text, font=font)
    text_w = max(1, bbox[2] - bbox[0])
    text_h = max(1, bbox[3] - bbox[1])

    pad = max(10, int(round(font_px * 0.22)))
    canvas = Image.new("RGBA", (text_w + pad * 2, text_h + pad * 2), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    alpha = int(round(_clamp(opacity, 0.05, 0.85) * 255))
    draw.text((pad - bbox[0], pad - bbox[1]), text, font=font, fill=(rgb[0], rgb[1], rgb[2], alpha))

    # Pillow rotates counter-clockwise for positive angles; negate so it matches CSS rotate(deg).
    if abs(angle) > 0.01:
        rotated = canvas.rotate(-angle, resample=Image.BICUBIC, expand=True)
    else:
        rotated = canvas

    buf = io.BytesIO()
    rotated.save(buf, format="PNG", optimize=True)
    return buf.getvalue(), rotated.width / scale, rotated.height / scale


def _fit_size(w_pt: float, h_pt: float, max_w: float, max_h: float) -> tuple[float, float]:
    if w_pt <= 0 or h_pt <= 0:
        return max_w, max_h
    ratio = min(1.0, max_w / w_pt, max_h / h_pt)
    return w_pt * ratio, h_pt * ratio


def _apply_center(page: pymupdf.Page, png_bytes: bytes, w_pt: float, h_pt: float) -> None:
    pw = page.rect.width
    ph = page.rect.height
    draw_w, draw_h = _fit_size(w_pt, h_pt, pw * 0.92, ph * 0.92)
    x0 = (pw - draw_w) / 2.0
    y0 = (ph - draw_h) / 2.0
    rect = pymupdf.Rect(x0, y0, x0 + draw_w, y0 + draw_h)
    page.insert_image(rect, stream=png_bytes, overlay=True)


def _apply_tile(page: pymupdf.Page, png_bytes: bytes, w_pt: float, h_pt: float) -> None:
    pw = page.rect.width
    ph = page.rect.height
    draw_w, draw_h = _fit_size(w_pt, h_pt, pw * 0.46, ph * 0.34)
    step_x = max(draw_w + 34.0, pw / 3.0)
    step_y = max(draw_h + 36.0, ph / 4.2)

    row = 0
    y = -draw_h * 0.25
    while y < ph + draw_h * 0.25:
        x_offset = (step_x * 0.5) if (row % 2 == 1) else 0.0
        x = -draw_w * 0.35 + x_offset
        while x < pw + draw_w * 0.35:
            rect = pymupdf.Rect(x, y, x + draw_w, y + draw_h)
            page.insert_image(rect, stream=png_bytes, overlay=True)
            x += step_x
        y += step_y
        row += 1


def _apply_header_footer(page: pymupdf.Page, png_bytes: bytes, w_pt: float, h_pt: float) -> None:
    pw = page.rect.width
    ph = page.rect.height
    margin = 16.0
    draw_w, draw_h = _fit_size(w_pt, h_pt, pw * 0.88, max(20.0, ph * 0.1))
    x0 = (pw - draw_w) / 2.0

    top_rect = pymupdf.Rect(x0, margin, x0 + draw_w, margin + draw_h)
    bot_y0 = max(margin, ph - margin - draw_h)
    bot_rect = pymupdf.Rect(x0, bot_y0, x0 + draw_w, bot_y0 + draw_h)

    page.insert_image(top_rect, stream=png_bytes, overlay=True)
    page.insert_image(bot_rect, stream=png_bytes, overlay=True)


def run(job: dict, progress):
    inputs = job.get("inputs") or []
    if not inputs:
        raise ValueError("Pilih file PDF terlebih dahulu.")

    opts = job.get("options") or {}
    out_dir = Path(job["outDir"])
    in_path = Path(inputs[0]["path"])
    orig_name = inputs[0].get("originalName") or in_path.name
    stem = "".join(c if c.isalnum() or c in "-_" else "_" for c in Path(orig_name).stem)[:60] or "dokumen"

    text = str(opts.get("text") or "").strip()
    if not text:
        raise ValueError("Teks watermark wajib diisi.")
    if len(text) > 80:
        text = text[:80].strip()

    rgb = _parse_hex_color(opts.get("color"), default="#1473e6")

    try:
        opacity = _clamp(float(opts.get("opacity", 0.22)), 0.05, 0.85)
    except (TypeError, ValueError):
        opacity = 0.22

    try:
        angle = _clamp(float(opts.get("angle", -35)), -60.0, 60.0)
    except (TypeError, ValueError):
        angle = -35.0

    try:
        font_size = _clamp(float(opts.get("fontSize", 52)), 18.0, 110.0)
    except (TypeError, ValueError):
        font_size = 52.0

    layout = str(opts.get("layout") or "center").strip().lower()
    if layout not in VALID_LAYOUTS:
        layout = "center"

    page_mode = str(opts.get("pages") or "all").strip().lower()
    if page_mode not in VALID_PAGE_MODES:
        page_mode = "all"
    page_range = str(opts.get("pageRange") or "").strip()

    progress(18, "Merender lapisan watermark transparan...")
    render_angle = 0.0 if layout == "header_footer" else angle
    render_size = max(14.0, font_size * 0.55) if layout == "header_footer" else (font_size * 0.62 if layout == "tile" else font_size)
    png_bytes, wm_w, wm_h = _render_watermark_png(
        text=text,
        rgb=rgb,
        opacity=opacity,
        angle=render_angle,
        font_size_pt=render_size,
    )

    progress(38, "Membuka dokumen PDF...")
    doc = pymupdf.open(in_path)
    try:
        total_pages = len(doc)
        if total_pages == 0:
            raise ValueError("File PDF tidak memiliki halaman.")

        target_pages = _resolve_target_pages(total_pages, page_mode, page_range)
        count = len(target_pages)

        for i, page_idx in enumerate(target_pages):
            pct = 42 + int(((i + 1) / max(1, count)) * 42)
            progress(pct, f"Menempelkan watermark ke halaman {page_idx + 1}...")
            page = doc[page_idx]
            if layout == "tile":
                _apply_tile(page, png_bytes, wm_w, wm_h)
            elif layout == "header_footer":
                _apply_header_footer(page, png_bytes, wm_w, wm_h)
            else:
                _apply_center(page, png_bytes, wm_w, wm_h)

        out_name = f"{stem}_watermark.pdf"
        out_path = out_dir / out_name
        progress(90, "Menyimpan PDF ber-watermark...")
        doc.save(out_path, deflate=True, garbage=3)
    finally:
        doc.close()

    return {
        "files": [{"name": out_name}],
        "meta": {
            "pagesTotal": total_pages,
            "pagesWatermarked": len(target_pages),
            "layout": layout,
            "text": text,
        },
    }
