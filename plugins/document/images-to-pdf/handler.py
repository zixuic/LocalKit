from io import BytesIO
from pathlib import Path
from PIL import Image
import pymupdf

PAGE_SIZES = {
    "a4": (595, 842),
    "letter": (612, 792),
}


def run(job: dict, progress):
    inputs = job.get("inputs") or []
    if not inputs:
        raise ValueError("Pilih minimal 1 gambar.")
    opts = job.get("options") or {}
    out_dir = Path(job["outDir"])
    size_key = str(opts.get("pageSize", "a4")).lower()
    landscape = str(opts.get("orientation", "portrait")) == "landscape"
    margin = max(0, min(72, int(opts.get("margin", 24))))

    doc = pymupdf.open()
    for idx, f in enumerate(inputs):
        with Image.open(f["path"]) as im:
            rgb = im.convert("RGB")
            iw, ih = rgb.size
            buf = BytesIO()
            rgb.save(buf, format="JPEG", quality=88)
            img_bytes = buf.getvalue()

        if size_key in PAGE_SIZES:
            pw, ph = PAGE_SIZES[size_key]
            if landscape:
                pw, ph = ph, pw
            page = doc.new_page(width=pw, height=ph)
            rect = pymupdf.Rect(margin, margin, pw - margin, ph - margin)
            page.insert_image(rect, stream=img_bytes, keep_proportion=True)
        else:
            page = doc.new_page(width=iw, height=ih)
            page.insert_image(pymupdf.Rect(0, 0, iw, ih), stream=img_bytes)

        progress(int(((idx + 1) / len(inputs)) * 90), f"Menambahkan gambar {idx + 1}/{len(inputs)}...")

    out_name = "gambar_ke_pdf.pdf"
    doc.save(out_dir / out_name, deflate=True)
    doc.close()
    return {"files": [{"name": out_name, "mime": "application/pdf"}], "meta": {"pages": len(inputs)}}
