from pathlib import Path
import zipfile
from pypdf import PdfReader, PdfWriter


def _parse_ranges(expr: str, total: int) -> list[int]:
    if not expr or not expr.strip():
        return list(range(total))
    pages = []
    for part in expr.split(","):
        p = part.strip()
        if not p:
            continue
        if "-" in p:
            a, b = p.split("-", 1)
            start = max(1, int(a.strip()))
            end = min(total, int(b.strip()))
            if start <= end:
                pages.extend(range(start - 1, end))
        else:
            num = int(p)
            if 1 <= num <= total:
                pages.append(num - 1)
    return pages


def run(job: dict, progress):
    inputs = job.get("inputs") or []
    if not inputs:
        raise ValueError("Pilih minimal 1 file PDF.")
    opts = job.get("options") or {}
    out_dir = Path(job["outDir"])
    mode = str(opts.get("mode", "merge"))

    if mode == "merge":
        if len(inputs) < 2:
            raise ValueError("Pilih minimal 2 file PDF untuk digabung.")
        writer = PdfWriter()
        for idx, f in enumerate(inputs):
            reader = PdfReader(f["path"])
            for page in reader.pages:
                writer.add_page(page)
            progress(int(((idx + 1) / len(inputs)) * 90), f"Menggabungkan {f['originalName']}...")
        out_name = "pdf_gabungan.pdf"
        with open(out_dir / out_name, "wb") as fp:
            writer.write(fp)
        return {"files": [{"name": out_name, "mime": "application/pdf"}], "meta": {"pages": len(writer.pages), "mode": "merge"}}

    reader = PdfReader(inputs[0]["path"])
    total = len(reader.pages)
    ranges_str = str(opts.get("ranges", ""))
    if mode == "split-each":
        zip_name = "pdf_per_halaman.zip"
        with zipfile.ZipFile(out_dir / zip_name, "w", zipfile.ZIP_DEFLATED) as zf:
            for i in range(total):
                w = PdfWriter()
                w.add_page(reader.pages[i])
                tmp = out_dir / f".p_{i + 1}.pdf"
                with open(tmp, "wb") as fp:
                    w.write(fp)
                zf.write(tmp, arcname=f"halaman_{i + 1:03d}.pdf")
                tmp.unlink(missing_ok=True)
                progress(int(((i + 1) / total) * 90), f"Memisahkan halaman {i + 1}/{total}...")
        return {"files": [{"name": zip_name, "mime": "application/zip"}], "meta": {"pages": total, "mode": "split-each"}}

    picked = _parse_ranges(ranges_str, total)
    if not picked:
        raise ValueError("Tidak ada halaman valid pada rentang yang dimasukkan.")
    writer = PdfWriter()
    for i in picked:
        writer.add_page(reader.pages[i])
    out_name = "pdf_ekstrak.pdf"
    with open(out_dir / out_name, "wb") as fp:
        writer.write(fp)
    return {"files": [{"name": out_name, "mime": "application/pdf"}], "meta": {"pages": len(picked), "mode": "extract"}}
