# Risk Register FMSGA

Aplikasi web manajemen risiko untuk FMSGA Mayapada Hospital Kuningan, berbasis matriks risiko 5×5. Aplikasi ini membantu mencatat, menilai, dan memantau risiko operasional beserta tindak lanjutnya secara terstruktur, termasuk konsolidasi risiko, penentuan prioritas, dan evaluasi berkala.

## Fitur utama

- Penilaian risiko (risk assessment) berbasis matriks 5×5, dengan tampilan seluruh risiko maupun risiko prioritas.
- Consolidated risk untuk melihat risiko secara gabungan.
- Evaluasi semester, termasuk evaluasi risiko prioritas.
- Indikator mutu prioritas.
- PCRA (Pre-Construction Risk Assessment).
- Dashboard ringkasan risiko dengan grafik dan filter level risiko.
- Pencarian cerdas dan penyaringan per kolom.
- Editor risiko dan pencatatan keputusan (decision audit).
- Ekspor laporan ke Excel dan PDF, serta sinkronisasi Google Sheets.
- Login dengan PIN dan pengelolaan akses admin.
- Halaman referensi untuk panduan penilaian risiko.

## Teknologi

- React 19 + TypeScript, dibangun dengan Vite
- Tailwind CSS 4 untuk antarmuka, Lucide untuk ikon, Motion untuk animasi
- Express sebagai server pendamping
- Firebase (termasuk Firestore) untuk layanan backend
- Recharts untuk grafik, ExcelJS/SheetJS untuk ekspor Excel, jsPDF untuk ekspor PDF

## Menjalankan secara lokal

Prasyarat: [Bun](https://bun.sh) (repo ini memakai `bun.lock`).

```bash
bun install
bun run dev
```

Perintah lain yang tersedia di `package.json`:

```bash
bun run build    # build produksi dengan Vite
bun run start    # menjalankan server
bun run lint     # pemeriksaan TypeScript (tsc --noEmit)
```

Salin `.env.example` menjadi `.env` dan isi nilainya sesuai konfigurasi lokal Anda sebelum menjalankan aplikasi. Jangan pernah meng-commit file `.env` yang berisi kredensial.

## Catatan

- Gunakan data contoh/dummy untuk demo, screenshot, dan pengujian.
- Jangan commit data risiko nyata, data operasional, atau kredensial apa pun ke repo ini.

## Status

Aplikasi internal dalam pengembangan aktif.
