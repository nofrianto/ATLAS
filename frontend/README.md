# ATLAS — Frontend

Frontend Next.js (App Router) untuk ATLAS Tahap 1. Lihat [README utama](../README.md)
di root repositori untuk gambaran arsitektur lengkap, skema database, dan cara
menjalankan seluruh sistem (frontend + backend + PostgreSQL) via Docker Compose.

## Menjalankan secara lokal

```bash
npm install
cp .env.example .env.local   # sesuaikan NEXT_PUBLIC_API_URL jika perlu
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000). Backend FastAPI harus berjalan
di `NEXT_PUBLIC_API_URL` (default `http://localhost:8000`).

## Skrip yang tersedia

- `npm run dev` — mode pengembangan (Turbopack)
- `npm run build` — build produksi
- `npm run start` — jalankan hasil build produksi
- `npm run lint` — ESLint
