# Berkontribusi ke LocalKit

LocalKit dirancang dengan arsitektur **plugin modular berbasis folder**. Untuk menambahkan tool baru, Anda tidak perlu mengedit server inti maupun daftar menu UI — cukup tambahkan 1 folder di dalam `plugins/<kategori>/<id-tool>/`.

## Struktur Plugin

```text
plugins/<kategori>/<id-tool>/
├── manifest.json   # Wajib: metadata, kategori, engine, tag pencarian
├── ui.js           # Wajib: modul ES browser yang mengekspor mount(root, ctx)
├── handler.mjs     # Wajib untuk engine: node, ffmpeg, ytdlp, sapi
└── handler.py      # Wajib untuk engine: python
```

Kategori valid: `media`, `image`, `document`, `audio`, `utility`.

## Contoh `manifest.json`

```json
{
  "id": "my-tool",
  "name": "Nama Tool",
  "category": "utility",
  "order": 99,
  "icon": "wrench",
  "description": "Deskripsi singkat tool.",
  "engine": "browser",
  "requires": ["browser"],
  "offline": true,
  "accepts": [".txt"],
  "multiFile": false,
  "tags": ["kata", "kunci", "pencarian"]
}
```

## Validasi Plugin Baru

Jalankan perintah berikut sebelum membuka Pull Request:

```bash
npm run lint:plugins
npm test
```

Pastikan:
- Tidak ada penggunaan CDN eksternal (font/CSS/JS dari internet).
- Tidak ada eksekusi shell (`shell: true`) pada backend handler.
- Selalu sanitasi nama file keluaran dan tangani input kosong dengan pesan error bahasa Indonesia yang jelas.
