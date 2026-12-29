# ARSIKA

Aplikasi web untuk mengelola arsip digital dan fisik PT Kereta Api Indonesia, dari pendaftaran sampai pelestarian atau pemusnahan. Setiap arsip punya satu nomor identitas, misalnya `ARS-2026-000033-4`, yang dipakai bersama oleh file digital dan berkas fisiknya.

Versi ini berjalan sepenuhnya di browser. Belum ada server, login, atau integrasi dengan aplikasi lain.

## Menjalankan

Perlu Node.js 22 atau lebih baru.

```bash
npm install
npm run dev
```

Untuk hasil produksi, jalankan `npm run build` lalu `npm run preview`. Server statis yang dipakai harus mengarahkan semua alamat ke `index.html`.

| Perintah | Kegunaan |
| --- | --- |
| `npm run lint` | ESLint |
| `npm run typecheck` | Pemeriksaan TypeScript |
| `npm test` | Uji logika inti dan layanan |
| `npm run build` | Hasil produksi di `dist/` |

Aset OCR dan PDF disalin dari `node_modules` ke `public/vendor` oleh `scripts/copy-assets.mjs` sebelum `dev` dan `build`. Aplikasi tidak memuat apa pun dari CDN.

## Yang bisa dilakukan

- **Unggah**: banyak file sekaligus, seret dan lepas, folder, atau foto dari ponsel. Antrean tetap ada setelah halaman dimuat ulang.
- **Ekstraksi**: teks dan metadata PDF, DOCX, XLSX, PPTX, JPG, PNG, dan TIFF, dengan OCR Indonesia dan Inggris untuk pindaian. Setiap isian menunjukkan asal nilainya.
- **Duplikat**: file identik dikenali dari SHA-256. Kemungkinan duplikat dinilai dari isi, nomor dokumen, judul, dan kemiripan gambar.
- **Verifikasi dan validasi**: dilakukan dua orang berbeda. Mengubah arsip yang sudah diperiksa membuka lagi pemeriksaannya.
- **Siklus hidup**: lokasi dan peminjaman fisik, retensi, usulan sampai pelaksanaan pemusnahan, arsip permanen, vital, dan terjaga.
- **Jejak audit**: setiap perubahan dicatat dalam transaksi yang sama dengan datanya, dan entrinya terkait lewat hash.

Tekan `Ctrl K` (atau `⌘ K`) untuk palet perintah dan `?` untuk daftar pintasan.

## Struktur kode

| Folder | Isi |
| --- | --- |
| `src/domain` | Aturan murni: nomor identitas, duplikat, klasifikasi, retensi, status, izin, audit |
| `src/data` | Antarmuka penyimpanan `ArchiveStore`, implementasi IndexedDB, data contoh |
| `src/services` | Semua tindakan pengguna beserta pemeriksaan izin dan pencatatan audit, serta pencarian |
| `src/intake` | Antrean unggah, pengenalan format, ekstraksi, dan OCR |
| `src/ui`, `src/pages` | Komponen dan layar |

### Mengganti penyimpanan dengan server

Layar dan layanan hanya mengenal antarmuka `ArchiveStore` di `src/data/store.ts`. Buat implementasi baru yang memanggil API, lalu ganti satu baris di `src/data/index.ts`. Tiga hal harus dipindahkan ke server:

- `commit` menyimpan perubahan dan entri audit dalam satu transaksi, dan menolak versi arsip yang sudah usang.
- `nextSequence` memberi nomor urut yang tidak pernah berulang.
- Izin di `src/domain/access.ts` harus diperiksa ulang, karena pemeriksaan di browser bisa dilewati.

## Batasan

- Data hanya ada di satu browser pada satu perangkat. Menghapus data situs menghapus seluruh arsip.
- Akun dan peran adalah simulasi untuk mencoba alur kerja, bukan pengamanan. File tidak dienkripsi.
- Rantai audit mengungkap perubahan yang tidak disengaja atau ceroboh, tetapi orang yang menguasai browser bisa menulis ulang seluruh rantainya.
- Saran klasifikasi memakai kecocokan kata kunci, bukan model AI. Pencarian mencocokkan kata, bukan makna.
- Klasifikasi dan jadwal retensi bawaan adalah contoh, bukan jadwal retensi resmi. Sesuaikan sebelum dipakai untuk arsip sebenarnya.
- Pratinjau DOCX, XLSX, dan PPTX hanya menampilkan isi teks dan tabel. Format Office lama, CAD, dan format lain diterima dan disimpan, tetapi isinya tidak dibaca.
- Hasil OCR bergantung pada mutu pindaian. Tulisan tangan tidak didukung.
- Ukuran maksimal 200 MB per file.
