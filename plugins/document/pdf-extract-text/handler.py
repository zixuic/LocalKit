from pathlib import Path
import zipfile
import pymupdf


def run(job: dict, progress):
    inputs = job.get("inputs") or []
    if not inputs:
        raise ValueError("Pilih file PDF.")
    opts = job.get("options") or {}
    out_dir = Path(job["outDir"])
    mode = str(opts.get("mode", "text"))

    doc = pymupdf.open(inputs[0]["path"])
    total = len(doc)

    if mode == "images":
        zip_name = "pdf_gambar_tertanam.zip"
        img_count = 0
        with zipfile.ZipFile(out_dir / zip_name, "w", zipfile.ZIP_DEFLATED) as zf:
            seen_xref = set()
            for pi, page in enumerate(doc):
                for img in page.get_images(full=True):
                    xref = img[0]
                    if xref in seen_xref:
                        continue
                    seen_xref.add(xref)
                    base = doc.extract_image(xref)
                    ext = base.get("ext", "png")
                    img_count += 1
                    zf.writestr(f"gambar_{img_count:03d}.{ext}", base["image"])
                progress(int(((pi + 1) / max(1, total)) * 90), f"Memindai halaman {pi + 1}/{total}...")
        doc.close()
        if img_count == 0:
            raise ValueError("Tidak ada gambar tertanam di dalam PDF ini.")
        return {"files": [{"name": zip_name, "mime": "application/zip"}], "meta": {"images": img_count}}

    chunks = []
    for i, page in enumerate(doc):
        txt = page.get_text("text").strip()
        if mode == "md":
            chunks.append(f"## Halaman {i + 1}\n\n{txt}")
        else:
            chunks.append(f"--- Halaman {i + 1} ---\n{txt}")
        progress(int(((i + 1) / max(1, total)) * 90), f"Mengekstrak halaman {i + 1}/{total}...")
    doc.close()

    full_text = "\n\n".join(chunks)
    ext = "md" if mode == "md" else "txt"
    out_name = f"ekstrak_pdf.{ext}"
    (out_dir / out_name).write_text(full_text, encoding="utf-8")
    return {
        "files": [{"name": out_name, "mime": "text/plain; charset=utf-8"}],
        "meta": {"pages": total, "text": full_text[:100000]},
    }
