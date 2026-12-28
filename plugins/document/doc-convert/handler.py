import html as html_lib
from pathlib import Path
from bs4 import BeautifulSoup
from docx import Document
import markdown as md_lib
import pymupdf


def _html_to_pdf(html_content: str, out_path: Path):
    styled = f"""<!doctype html>
<html><head><style>
body {{ font-family: sans-serif; font-size: 11pt; line-height: 1.5; color: #111827; }}
h1 {{ font-size: 20pt; margin-top: 0; }}
h2 {{ font-size: 15pt; margin-top: 16pt; }}
h3 {{ font-size: 12.5pt; margin-top: 12pt; }}
pre, code {{ font-family: monospace; background: #f3f4f6; padding: 2px 4px; }}
table {{ border-collapse: collapse; width: 100%; margin: 10pt 0; }}
th, td {{ border: 1px solid #cbd5e1; padding: 5pt 8pt; text-align: left; }}
th {{ background: #e2e8f0; }}
blockquote {{ border-left: 3px solid #0d9488; padding-left: 10pt; color: #475569; }}
</style></head><body>{html_content}</body></html>"""
    story = pymupdf.Story(html=styled)
    writer = pymupdf.DocumentWriter(str(out_path))
    mediabox = pymupdf.paper_rect("a4")
    where = mediabox + (48, 48, -48, -48)
    more = True
    while more:
        device = writer.begin_page(mediabox)
        more, _ = story.place(where)
        story.draw(device)
        writer.end_page()
    writer.close()


def _html_to_docx(html_content: str, out_path: Path):
    soup = BeautifulSoup(html_content, "html.parser")
    doc = Document()
    for el in soup.find_all(["h1", "h2", "h3", "p", "li", "pre"]):
        text = el.get_text(" ", strip=True)
        if not text:
            continue
        if el.name == "h1":
            doc.add_heading(text, level=1)
        elif el.name == "h2":
            doc.add_heading(text, level=2)
        elif el.name == "h3":
            doc.add_heading(text, level=3)
        elif el.name == "li":
            doc.add_paragraph(text, style="List Bullet")
        else:
            doc.add_paragraph(text)
    if not doc.paragraphs:
        doc.add_paragraph(soup.get_text("\n", strip=True))
    doc.save(str(out_path))


def run(job: dict, progress):
    inputs = job.get("inputs") or []
    opts = job.get("options") or {}
    out_dir = Path(job["outDir"])
    target = str(opts.get("to", "pdf")).lower()
    if target not in ("pdf", "docx", "html", "txt", "md"):
        target = "pdf"

    progress(20, "Membaca dokumen sumber...")
    raw_text = ""
    src_ext = str(opts.get("fromFormat", "md")).lower()
    stem = "dokumen"

    if inputs:
        in_path = Path(inputs[0]["path"])
        orig = inputs[0]["originalName"]
        stem = "".join(c if c.isalnum() or c in "-_" else "_" for c in Path(orig).stem)[:60] or "dokumen"
        src_ext = Path(orig).suffix.lower().lstrip(".")
        if src_ext == "docx":
            d = Document(str(in_path))
            parts = []
            for p in d.paragraphs:
                t = p.text.strip()
                if not t:
                    continue
                style_name = (p.style.name or "").lower()
                if "heading 1" in style_name:
                    parts.append(f"# {t}")
                elif "heading 2" in style_name:
                    parts.append(f"## {t}")
                elif "heading 3" in style_name:
                    parts.append(f"### {t}")
                else:
                    parts.append(t)
            raw_text = "\n\n".join(parts)
            src_ext = "md"
        else:
            raw_text = in_path.read_text(encoding="utf-8", errors="replace")
    else:
        raw_text = str(opts.get("text") or "")

    if not raw_text.strip():
        raise ValueError("Konten dokumen kosong.")

    # Normalize to HTML fragment
    if src_ext in ("html", "htm"):
        html_body = raw_text
    elif src_ext in ("md", "markdown"):
        html_body = md_lib.markdown(raw_text, extensions=["tables", "fenced_code"])
    else:
        html_body = "".join(f"<p>{html_lib.escape(line)}</p>" for line in raw_text.splitlines() if line.strip())

    progress(60, f"Mengonversi ke {target.upper()}...")
    out_name = f"{stem}.{target}"
    out_path = out_dir / out_name

    if target == "pdf":
        _html_to_pdf(html_body, out_path)
        return {"files": [{"name": out_name, "mime": "application/pdf"}], "meta": {"to": target}}
    if target == "docx":
        _html_to_docx(html_body, out_path)
        return {"files": [{"name": out_name}], "meta": {"to": target}}
    if target == "html":
        full_html = f"<!doctype html><html lang='id'><head><meta charset='utf-8'><title>{html_lib.escape(stem)}</title></head><body>{html_body}</body></html>"
        out_path.write_text(full_html, encoding="utf-8")
        return {"files": [{"name": out_name, "mime": "text/html"}], "meta": {"to": target, "text": full_html[:50000]}}
    if target == "md":
        if src_ext in ("md", "markdown"):
            md_out = raw_text
        else:
            md_out = BeautifulSoup(html_body, "html.parser").get_text("\n\n", strip=True)
        out_path.write_text(md_out, encoding="utf-8")
        return {"files": [{"name": out_name, "mime": "text/markdown"}], "meta": {"to": target, "text": md_out[:50000]}}

    plain = BeautifulSoup(html_body, "html.parser").get_text("\n", strip=True)
    out_path.write_text(plain, encoding="utf-8")
    return {"files": [{"name": out_name, "mime": "text/plain"}], "meta": {"to": target, "text": plain[:50000]}}
