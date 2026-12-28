from pathlib import Path
import pymupdf


def _parse_pages_set(expr: str, total: int) -> set[int]:
    out = set()
    if not expr or not expr.strip():
        return out
    for part in expr.split(","):
        p = part.strip()
        if not p:
            continue
        if "-" in p:
            a, b = p.split("-", 1)
            for n in range(max(1, int(a)), min(total, int(b)) + 1):
                out.add(n - 1)
        else:
            n = int(p)
            if 1 <= n <= total:
                out.add(n - 1)
    return out


def run(job: dict, progress):
    inputs = job.get("inputs") or []
    if not inputs:
        raise ValueError("Pilih file PDF.")
    opts = job.get("options") or {}
    out_dir = Path(job["outDir"])
    in_path = Path(inputs[0]["path"])
    in_size = in_path.stat().st_size

    rotate = int(opts.get("rotate", 0))
    if rotate not in (0, 90, 180, 270):
        rotate = 0
    delete_expr = str(opts.get("deletePages", ""))
    add_numbers = bool(opts.get("addPageNumbers", False))
    compress = bool(opts.get("compress", True))

    doc = pymupdf.open(in_path)
    progress(25, "Memproses halaman PDF...")

    to_delete = _parse_pages_set(delete_expr, len(doc))
    for idx in sorted(to_delete, reverse=True):
        if len(doc) > 1:
            doc.delete_page(idx)

    for i, page in enumerate(doc):
        if rotate:
            page.set_rotation((page.rotation + rotate) % 360)
        if add_numbers:
            rect = page.rect
            label = f"{i + 1} / {len(doc)}"
            page.insert_text(
                (rect.width / 2 - 18, rect.height - 18),
                label,
                fontsize=9,
                color=(0.35, 0.35, 0.35),
            )

    out_name = "pdf_diatur.pdf"
    out_path = out_dir / out_name
    progress(70, "Menyimpan & mengompres PDF...")
    doc.save(
        out_path,
        garbage=4 if compress else 1,
        deflate=compress,
        clean=compress,
    )
    doc.close()
    out_size = out_path.stat().st_size
    return {
        "files": [{"name": out_name, "mime": "application/pdf"}],
        "meta": {"inputSize": in_size, "outputSize": out_size, "rotate": rotate},
    }
