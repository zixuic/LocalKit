import csv
import io
import json
from pathlib import Path
import openpyxl


def _rows_from_input(inputs, opts):
    if inputs:
        in_path = Path(inputs[0]["path"])
        ext = Path(inputs[0]["originalName"]).suffix.lower()
        if ext == ".xlsx":
            wb = openpyxl.load_workbook(str(in_path), data_only=True, read_only=True)
            ws = wb.active
            rows = [[("" if v is None else v) for v in row] for row in ws.iter_rows(values_only=True)]
            wb.close()
            return rows
        text = in_path.read_text(encoding="utf-8-sig", errors="replace")
        if ext == ".json":
            return _rows_from_json(text)
        return list(csv.reader(io.StringIO(text)))

    text = str(opts.get("text") or "").strip()
    if not text:
        raise ValueError("Data tabel kosong.")
    if text.startswith("[") or text.startswith("{"):
        return _rows_from_json(text)
    return list(csv.reader(io.StringIO(text)))


def _rows_from_json(text: str):
    data = json.loads(text)
    if isinstance(data, dict):
        data = [data]
    if not isinstance(data, list) or not data:
        return []
    cols = []
    for item in data:
        if isinstance(item, dict):
            for k in item.keys():
                if k not in cols:
                    cols.append(k)
    rows = [cols]
    for item in data:
        if isinstance(item, dict):
            rows.append([item.get(c, "") for c in cols])
    return rows


def run(job: dict, progress):
    inputs = job.get("inputs") or []
    opts = job.get("options") or {}
    out_dir = Path(job["outDir"])
    target = str(opts.get("to", "csv")).lower()
    if target not in ("xlsx", "csv", "json", "md"):
        target = "csv"

    progress(25, "Membaca data tabel...")
    rows = _rows_from_input(inputs, opts)
    if not rows:
        raise ValueError("Tidak ada baris data ditemukan.")

    stem = "tabel"
    if inputs:
        stem = "".join(c if c.isalnum() or c in "-_" else "_" for c in Path(inputs[0]["originalName"]).stem)[:60] or "tabel"

    out_name = f"{stem}.{target}"
    out_path = out_dir / out_name
    progress(65, f"Menulis format {target.upper()}...")

    if target == "xlsx":
        wb = openpyxl.Workbook()
        ws = wb.active
        for r in rows:
            ws.append(list(r))
        wb.save(str(out_path))
        wb.close()
    elif target == "csv":
        buf = io.StringIO()
        w = csv.writer(buf)
        w.writerows(rows)
        out_path.write_text(buf.getvalue(), encoding="utf-8-sig")
    elif target == "json":
        headers = [str(h) for h in rows[0]]
        objs = [
            {headers[i]: (r[i] if i < len(r) else "") for i in range(len(headers))}
            for r in rows[1:]
        ]
        out_path.write_text(json.dumps(objs, indent=2, ensure_ascii=False, default=str), encoding="utf-8")
    else:
        headers = [str(h) for h in rows[0]]
        lines = [
            "| " + " | ".join(headers) + " |",
            "| " + " | ".join(["---"] * len(headers)) + " |",
        ]
        for r in rows[1:]:
            vals = [str(r[i] if i < len(r) else "").replace("|", "\\|") for i in range(len(headers))]
            lines.append("| " + " | ".join(vals) + " |")
        out_path.write_text("\n".join(lines), encoding="utf-8")

    preview = [[str(c) for c in r[:12]] for r in rows[:15]]
    return {
        "files": [{"name": out_name}],
        "meta": {"rows": len(rows), "preview": preview, "to": target},
    }
