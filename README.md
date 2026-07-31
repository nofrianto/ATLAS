# Papan Kanban Sederhana

Aplikasi Kanban board sederhana yang berjalan **100% di browser** — tidak ada backend, tidak ada koneksi ke database. Semua data (kolom & kartu) disimpan secara lokal di browser kamu menggunakan `localStorage`.

## Fitur

- ✅ Tiga kolom default: **Belum Dikerjakan**, **Sedang Dikerjakan**, **Selesai**
- ➕ Tambah, edit, dan hapus kartu (judul, deskripsi, prioritas, tenggat waktu)
- ➕ Tambah dan hapus kolom, serta ubah nama kolom secara langsung
- 🖱️ Drag & drop kartu antar kolom
- 🔍 Pencarian kartu secara real-time
- 💾 Data otomatis tersimpan di `localStorage` browser (tetap ada walau browser ditutup/dibuka lagi)
- ♻️ Tombol reset untuk mengembalikan papan ke kondisi awal
- 📱 Tampilan responsif untuk desktop maupun mobile

## Cara Menjalankan

Karena aplikasi ini murni HTML/CSS/JavaScript tanpa proses build, kamu hanya perlu membuka `index.html` di browser, atau menjalankannya lewat server statis sederhana:

```bash
# Opsi 1: buka langsung
open index.html          # macOS
xdg-open index.html      # Linux

# Opsi 2: jalankan server statis (disarankan agar semua fitur browser bekerja normal)
python3 -m http.server 8000
# lalu buka http://localhost:8000 di browser
```

## Struktur Proyek

```
.
├── index.html        # Struktur halaman & modal tambah/edit kartu
├── css/
│   └── style.css      # Tampilan (tema gelap modern)
└── js/
    └── app.js          # Logika aplikasi, state, dan penyimpanan localStorage
```

## Catatan

- Karena data disimpan di `localStorage`, data hanya tersedia di browser & perangkat yang sama tempat kamu membuka aplikasi ini. Membuka di browser lain atau mode incognito akan menampilkan papan default lagi.
- Tidak ada data yang dikirim ke server mana pun — cocok untuk kebutuhan personal/offline tanpa perlu setup database.
