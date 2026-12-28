# Arsip Style LocalKit (`V17` & `V18`)

Folder ini menyimpan salinan lengkap dari dua tema utama **LocalKit** (beserta seluruh 41 ilustrasi SVG dan dokumen `MASTER.md`) agar mudah dipelajari atau dipakai ulang kapan saja tanpa mengganggu runtime aplikasi.

| Versi | Nama Desain | Referensi & Karakter | Palet Utama | Commit | Git Tag |
| --- | --- | --- | --- | --- | --- |
| **V18** *(Aktif di `HEAD`)* | **Swiss Technical Instrument** | Teenage Engineering (OP-1 / TX-6), Braun / Dieter Rams, Nothing OS, Linear, Vercel Geist; garis `1px`, readout OLED gelap, label mono | Light `#ecebe6`/`#f8f7f3`, Dark `#0e0e0e`/`#181818`, Signal `#ff5a1f` | `8cd1dbf` | `style-v18-swiss-instrument` |
| **V17** | **Adobe Royal Blue & Sky 2D Neo-Brutalism** | Adobe Spectrum 2 × Gumroad × Risograph poster; border `2px`, shadow offset solid, aksen dot poster statis, UI/UX Pro Max §1–§10 | Light `#fafcff`/`#ffffff`, Dark `#1c222e`/`#283042`, Primary `#1473e6` | `e816dcd` | `style-v17-adobe-neobrutal` |

## Cara Cepat Berganti Style (PowerShell)

### Kembali ke Style **V17 (Adobe Royal Blue & Sky Neo-Brutalism)**
```powershell
git checkout style-v17-adobe-neobrutal -- public/styles public/index.html public/assets/illustrations design-system/localkit/MASTER.md plugins/document/pdf-watermark/ui.js plugins/media/media-recorder/ui.js
```

### Kembali ke Style **V18 (Swiss Technical Instrument)**
```powershell
git checkout style-v18-swiss-instrument -- public/styles public/index.html public/assets/illustrations design-system/localkit/MASTER.md plugins/document/pdf-watermark/ui.js plugins/media/media-recorder/ui.js
```

> Catatan: Snapshot di folder ini disimpan khusus untuk arsip & perbandingan desain (tidak diserve oleh `server/index.mjs`).
