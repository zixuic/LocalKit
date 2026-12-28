import re
from pathlib import Path
import pymupdf


def _sanitize_stem(raw_name: str, fallback: str = "dokumen") -> str:
    stem = Path(raw_name).stem if raw_name else fallback
    cleaned = re.sub(r"[^A-Za-z0-9_-]+", "_", stem).strip("_")
    return (cleaned[:80] or fallback)


def _as_bool(value, default: bool = False) -> bool:
    if isinstance(value, bool):
        return value
    if value is None:
        return default
    if isinstance(value, (int, float)):
        return bool(value)
    text = str(value).strip().lower()
    if text in ("true", "1", "yes", "on"):
        return True
    if text in ("false", "0", "no", "off", ""):
        return False
    return default


def _build_permissions(opts: dict) -> int:
    perms = 0
    if _as_bool(opts.get("allowPrint"), True):
        perms |= pymupdf.PDF_PERM_PRINT
    if _as_bool(opts.get("allowCopy"), False):
        perms |= pymupdf.PDF_PERM_COPY
    if _as_bool(opts.get("allowModify"), False):
        perms |= pymupdf.PDF_PERM_MODIFY
    if _as_bool(opts.get("allowAnnotate"), False):
        perms |= pymupdf.PDF_PERM_ANNOTATE
    return perms


def run(job: dict, progress):
    inputs = job.get("inputs") or []
    if not inputs:
        raise ValueError("Pilih file PDF terlebih dahulu.")

    opts = job.get("options") or {}
    out_dir = Path(job["outDir"])
    in_entry = inputs[0]
    in_path = Path(in_entry["path"])
    display_name = in_entry.get("name") or in_path.name
    stem = _sanitize_stem(display_name)
    mode = str(opts.get("mode") or "protect").strip().lower()

    if mode == "protect":
        user_pw = str(opts.get("userPassword") or "")
        owner_pw_raw = str(opts.get("ownerPassword") or "")
        if not user_pw and not owner_pw_raw:
            raise ValueError("Masukkan password dokumen atau password pemilik terlebih dahulu.")

        owner_pw = owner_pw_raw or user_pw
        alg_raw = str(opts.get("algorithm") or "aes256").strip().lower()
        if alg_raw == "aes128":
            enc_method = pymupdf.PDF_ENCRYPT_AES_128
            alg_label = "AES-128"
        else:
            enc_method = pymupdf.PDF_ENCRYPT_AES_256
            alg_label = "AES-256"

        perms = _build_permissions(opts)

        progress(25, "Membuka dokumen PDF...")
        doc = pymupdf.open(in_path)
        try:
            if doc.is_encrypted:
                raise ValueError("PDF sudah terenkripsi. Buka password terlebih dahulu.")
            pages = doc.page_count
            if pages == 0:
                raise ValueError("File PDF tidak memiliki halaman.")

            out_name = f"{stem}_terkunci.pdf"
            out_path = out_dir / out_name
            progress(65, f"Mengenkripsi PDF dengan {alg_label}...")
            doc.save(
                out_path,
                encryption=enc_method,
                owner_pw=owner_pw,
                user_pw=user_pw,
                permissions=perms,
                deflate=True,
                garbage=3,
            )
        finally:
            doc.close()

        progress(95, "Menyelesaikan file terkunci...")
        return {
            "files": [{"name": out_name, "mime": "application/pdf"}],
            "meta": {
                "mode": "protect",
                "pages": pages,
                "algorithm": alg_label,
                "encrypted": True,
            },
        }

    if mode == "unlock":
        password = str(opts.get("password") or "")
        if not password:
            raise ValueError("Masukkan password PDF terlebih dahulu.")

        progress(25, "Membuka dokumen PDF...")
        doc = pymupdf.open(in_path)
        try:
            was_enc = bool(doc.is_encrypted)
            if was_enc:
                progress(50, "Memverifikasi password PDF...")
                if doc.authenticate(password) == 0:
                    raise ValueError("Password PDF salah atau tidak valid.")

            pages = doc.page_count
            if pages == 0:
                raise ValueError("File PDF tidak memiliki halaman.")

            out_name = f"{stem}_terbuka.pdf"
            out_path = out_dir / out_name
            progress(75, "Menyimpan PDF tanpa password...")
            doc.save(
                out_path,
                encryption=pymupdf.PDF_ENCRYPT_NONE,
                deflate=True,
                garbage=3,
            )
        finally:
            doc.close()

        progress(95, "Menyelesaikan file terbuka...")
        return {
            "files": [{"name": out_name, "mime": "application/pdf"}],
            "meta": {
                "mode": "unlock",
                "pages": pages,
                "wasEncrypted": was_enc,
            },
        }

    raise ValueError("Mode tidak dikenal. Pilih 'protect' atau 'unlock'.")
