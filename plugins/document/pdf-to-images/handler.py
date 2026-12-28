from pathlib import Path
import zipfile
import pymupdf


def run(job: dict, progress):
    inputs = job.get("inputs") or []
    if not inputs:
        raise ValueError("Pilih file PDF.")
    opts = job.get("options") or {}
    out_dir = Path(job["outDir"])
    fmt = "jpg" if str(opts.get("format", "png")).lower() == "jpg" else "png"
    dpi = max(72, min(300, int(opts.get("dpi", 150))))
    zoom = dpi / 72.0
    mat = pymupdf.Matrix(zoom, zoom)

    doc = pymupdf.open(inputs[0]["path"])
    total = len(doc)
    out_paths = []
    for i, page in enumerate(doc):
        pix = page.get_pixmap(matrix=mat, alpha=False)
        out_name = f"halaman_{i + 1:03d}.{fmt}"
        out_path = out_dir / out_name
        pix.save(str(out_path))
        out_paths.append(out_path)
        progress(int(((i + 1) / total) * 90), f"Merender halaman {i + 1}/{total}...")
    doc.close()

    if len(out_paths) > 1:
        zip_name = "pdf_gambar.zip"
        with zipfile.ZipFile(out_dir / zip_name, "w", zipfile.ZIP_DEFLATED) as zf:
            for p in out_paths:
                zf.write(p, arcname=p.name)
                p.unlink(missing_ok=True)
        return {"files": [{"name": zip_name, "mime": "application/zip"}], "meta": {"pages": total, "dpi": dpi}}

    return {"files": [{"name": out_paths[0].name}], "meta": {"pages": 1, "dpi": dpi}}
