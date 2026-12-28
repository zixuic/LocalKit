import json
from pathlib import Path
import zipfile
from PIL import Image


def _square_fit(img: Image.Image, size: int) -> Image.Image:
    im = img.convert("RGBA")
    side = max(im.size)
    canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    canvas.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    return canvas.resize((size, size), Image.Resampling.LANCZOS)


def run(job: dict, progress):
    inputs = job.get("inputs") or []
    if not inputs:
        raise ValueError("Pilih gambar sumber terlebih dahulu.")
    out_dir = Path(job["outDir"])
    progress(20, "Membuat ikon multi-resolusi...")

    with Image.open(inputs[0]["path"]) as src:
        base_256 = _square_fit(src, 256)
        ico_path = out_dir / "favicon.ico"
        base_256.save(
            ico_path,
            format="ICO",
            sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
        )

        zip_path = out_dir / "favicon-bundle.zip"
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.write(ico_path, arcname="favicon.ico")
            for sz, fname in [
                (16, "favicon-16x16.png"),
                (32, "favicon-32x32.png"),
                (180, "apple-touch-icon.png"),
                (192, "icon-192.png"),
                (512, "icon-512.png"),
            ]:
                p = out_dir / f".tmp_{fname}"
                _square_fit(src, sz).save(p, format="PNG")
                zf.write(p, arcname=fname)
                p.unlink(missing_ok=True)
            manifest = {
                "icons": [
                    {"src": "/icon-192.png", "sizes": "192x192", "type": "image/png"},
                    {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png"},
                ]
            }
            zf.writestr("site.webmanifest", json.dumps(manifest, indent=2))

    progress(95, "Paket favicon siap.")
    return {
        "files": [
            {"name": "favicon.ico", "mime": "image/x-icon"},
            {"name": "favicon-bundle.zip", "mime": "application/zip"},
        ],
        "meta": {"sizes": [16, 32, 48, 64, 128, 256]},
    }
