from pathlib import Path

_OCR_ENGINE = None


def run(job: dict, progress):
    global _OCR_ENGINE
    inputs = job.get("inputs") or []
    if not inputs:
        raise ValueError("Pilih gambar terlebih dahulu.")
    out_dir = Path(job["outDir"])

    progress(20, "Memuat model RapidOCR...")
    from rapidocr_onnxruntime import RapidOCR

    if _OCR_ENGINE is None:
        _OCR_ENGINE = RapidOCR()

    progress(50, "Membaca teks pada gambar...")
    result, _ = _OCR_ENGINE(inputs[0]["path"])
    lines = [item[1] for item in (result or []) if len(item) >= 2 and item[1]]
    text = "\n".join(lines)

    out_name = "ocr_hasil.txt"
    (out_dir / out_name).write_text(text, encoding="utf-8")
    progress(95, "Selesai membaca teks.")
    return {
        "files": [{"name": out_name, "mime": "text/plain; charset=utf-8"}],
        "meta": {"text": text, "lines": len(lines)},
    }
