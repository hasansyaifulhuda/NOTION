# Shanz Workspace Design Direction

Reading this as: workspace catatan pribadi untuk pembaca publik dan penulis tunggal di shanz.my.id, bergaya kertas editorial organik minimalis, dial ENERGY 1 / RHYTHM 2 / MOTION 1.

Dial: ENERGY 1 / RHYTHM 2 / MOTION 1

## Identitas & Alasan Keputusan (R-31)

- **Palet kertas hangat + aksen hijau lumut (`#FAF8F4`, `#F2EFE9`, `#1F1E1B`, `#2F5D4A`)**: mengurangi silau bacaan panjang, terasa seperti buku catatan kertas, dan bebas dari gradien biru/ungu generik.
- **Mode gelap arang hangat + sage (`#171614`, `#201E1B`, `#F1EDE4`, `#6FB396`)**: tersedia lewat toggle yang bekerja penuh agar pembaca malam tetap mendapat kontras >= 7:1.
- **Tipografi (`Newsreader` + `Plus Jakarta Sans` + `IBM Plex Mono`)**: serif editorial untuk judul halaman memberi karakter tulisan pribadi, sans humanis menjaga keterbacaan teks Bahasa Indonesia, mono khusus potongan kode dan Markdown.
- **Ikon (`lucide-react`, `strokeWidth={1.75}`)**: digunakan sesuai spesifikasi proyek hanya pada kontrol nyata, selalu disertai label teks atau `aria-label`.
- **Radius & elevasi**: radius kecil terkendali (`6px` kontrol, `10px` dialog/panel) tanpa gaya serba pil; permukaan duduk rata dengan batas halus, bayangan hanya pada modal agar hierarki jelas.
- **Motif identitas**: penanda halaman aktif berupa garis aksen vertikal 2px di sisi kiri item sidebar aktif (bermakna state aktif, bukan dekorasi) dan judul serif pada kanvas baca.
- **Spasi & ritme**: sidebar tetap ramping (260px di desktop, drawer di mobile) agar kanvas baca utama (maksimal 72ch) menjadi satu-satunya titik fokus di layar.
- **Gerakan (MOTION 1)**: hanya transisi warna hover/fokus singkat dan berhenti total pada `prefers-reduced-motion: reduce`.
