# ATLAS — Archive, Translation, Library & AI System

**Tahap 1: Fondasi Enterprise** — repository dokumen, workflow penerjemahan manual,
metadata, manajemen pengguna berbasis peran, dan dashboard modern.
**Belum termasuk OCR maupun AI otomatis** (direncanakan untuk tahap berikutnya).

## Tech Stack

| Layer      | Teknologi                                                                 |
| ---------- | -------------------------------------------------------------------------- |
| Frontend   | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui, Lucide Icons |
| Backend    | FastAPI, SQLAlchemy 2.0, Pydantic v2, JWT (python-jose), Passlib (bcrypt) |
| Database   | PostgreSQL 16                                                             |
| Infra      | Docker & Docker Compose                                                  |

## Fitur Tahap 1

- **Login** dengan JWT, 3 peran: **Administrator**, **Penerjemah**, **Pengguna Biasa**.
- **Dashboard** modern: sidebar + top navigation, statistik, grafik, aktivitas terbaru.
- **Dark mode** (light / dark / system) di seluruh aplikasi.
- **Repository**: pustaka arsip dengan pencarian & filter (status, kategori).
- **Upload**: unggah berkas + metadata dasar (tanpa OCR — teks asli & terjemahan berupa data contoh/dummy yang di-seed ke database).
- **Translation**: antrean & progres penerjemahan (khusus Administrator & Penerjemah).
- **Viewer dua panel**: panel kiri = dokumen/teks asli, panel kanan = hasil terjemahan (dapat diedit oleh Penerjemah/Administrator).
- **Resume**: ringkasan/abstrak per dokumen.
- **Metadata**: metadata katalogisasi (pengarang, subjek, klasifikasi, kondisi fisik, tingkat akses, dll).
- **AI Assistant**: halaman placeholder ("Segera Hadir — Tahap Berikutnya").
- **Master Data**: kelola kategori, jenis dokumen, bahasa, departemen (khusus Administrator).
- **Users**: kelola pengguna & peran akses (khusus Administrator).
- **Settings**: profil akun, ganti kata sandi, preferensi tema.

Data pada Repository, Viewer, Translation, Resume, dan Metadata berasal dari **data
dummy/seed** yang dimasukkan otomatis ke PostgreSQL saat backend pertama kali
dijalankan (lihat `backend/app/seed/seed_data.py`).

## Akun Demo

| Peran            | Email                       | Kata Sandi        |
| ---------------- | --------------------------- | ------------------ |
| Administrator    | admin@atlas.id              | admin123           |
| Penerjemah       | penerjemah@atlas.id         | penerjemah123      |
| Penerjemah (2)   | citra.penerjemah@atlas.id   | penerjemah123      |
| Pengguna Biasa   | pengguna@atlas.id           | pengguna123        |

## Struktur Folder

```
atlas/
├── docker-compose.yml
├── backend/                        # FastAPI + SQLAlchemy + PostgreSQL
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── .env.example
│   ├── uploads/                    # volume berkas unggahan (di-mount ke container)
│   └── app/
│       ├── main.py                 # entrypoint FastAPI, CORS, lifespan (create tables + seed)
│       ├── core/
│       │   ├── config.py           # Settings (pydantic-settings, baca dari env)
│       │   ├── security.py         # hashing password & JWT
│       │   └── roles.py            # konstanta nama peran
│       ├── db/
│       │   ├── base.py             # DeclarativeBase SQLAlchemy
│       │   └── session.py          # engine & session factory
│       ├── models/                 # model SQLAlchemy (1 file per tabel)
│       │   ├── role.py  user.py  department.py  language.py
│       │   ├── document_category.py  document_type.py
│       │   ├── document.py  document_page.py  translation.py
│       │   ├── document_metadata.py  document_summary.py
│       │   └── activity_log.py
│       ├── schemas/                # skema Pydantic (request/response)
│       │   ├── auth.py  user.py  master_data.py  document.py  dashboard.py
│       ├── api/
│       │   ├── deps.py             # dependency auth (get_current_user, require_roles)
│       │   └── routes/
│       │       ├── auth.py         # login, /auth/me
│       │       ├── users.py        # CRUD pengguna (Administrator)
│       │       ├── master_data.py  # CRUD kategori/jenis/bahasa/departemen
│       │       ├── documents.py    # repository, upload, metadata, resume, translation
│       │       └── dashboard.py    # statistik & aktivitas
│       └── seed/
│           └── seed_data.py        # data dummy: roles, users, dokumen, terjemahan, dst.
│
└── frontend/                       # Next.js App Router
    ├── Dockerfile
    ├── components.json             # konfigurasi shadcn/ui
    ├── .env.example
    └── src/
        ├── proxy.ts                # proteksi route (redirect ke /login jika belum login)
        ├── app/
        │   ├── layout.tsx          # ThemeProvider, AuthProvider, Toaster
        │   ├── page.tsx            # redirect ke /dashboard
        │   ├── login/page.tsx
        │   └── (app)/              # shell terproteksi: sidebar + top nav
        │       ├── layout.tsx
        │       ├── dashboard/page.tsx
        │       ├── repository/page.tsx
        │       ├── upload/page.tsx
        │       ├── translation/page.tsx
        │       ├── viewer/page.tsx        # daftar dokumen
        │       ├── viewer/[id]/page.tsx   # viewer dua panel
        │       ├── resume/page.tsx
        │       ├── metadata/page.tsx
        │       ├── ai-assistant/page.tsx  # placeholder
        │       ├── master-data/page.tsx
        │       ├── users/page.tsx
        │       └── settings/page.tsx
        ├── components/
        │   ├── layout/             # app-sidebar, top-nav, user-nav, theme-toggle
        │   ├── master-data/        # named-entity-manager, language-manager
        │   ├── shared/             # page-header, status-badge, require-role
        │   └── ui/                 # komponen shadcn/ui (button, table, dialog, sidebar, dll.)
        ├── context/auth-context.tsx
        ├── hooks/use-api.ts        # wrapper SWR
        └── lib/
            ├── api.ts              # fetch client ke backend (Bearer token)
            ├── types.ts            # tipe TypeScript (User, Document, dll.)
            ├── permissions.ts      # helper RBAC (canManageUsers, dst.)
            ├── nav-config.ts       # daftar menu sidebar per peran
            └── format.ts           # format tanggal/ukuran berkas
```

## Skema Database (PostgreSQL)

Tabel dibuat otomatis oleh SQLAlchemy (`Base.metadata.create_all`) saat backend
pertama kali start, lalu diisi data contoh oleh `seed_data.py`.

```
roles                      users                        departments
─────────────              ─────────────────────────    ─────────────
id PK                      id PK                         id PK
name (unique)              full_name                     name (unique)
description                email (unique)                description
                           password_hash
                           role_id FK → roles.id
                           department_id FK → departments.id
                           phone, avatar_url, is_active
                           created_at, updated_at

languages                  document_categories            document_types
─────────────              ─────────────────────────      ─────────────────────
id PK                      id PK                           id PK
code (unique)              name (unique)                   name (unique)
name                       description                     description

documents                                   document_pages
──────────────────────────────────────      ───────────────────────────
id PK                                        id PK
code (unique, mis. ANRI-1920-0045)           document_id FK → documents.id
title, description                          page_number
category_id      FK → document_categories   image_url
type_id          FK → document_types        original_text  (dummy, belum OCR)
source_language_id FK → languages
target_language_id FK → languages           translations
department_id    FK → departments           ───────────────────────────
uploaded_by      FK → users                 id PK
status  (draft | pending_translation |      document_id  FK → documents.id
         in_translation | translated |      page_id       FK → document_pages.id
         archived)                          translator_id  FK → users.id
page_count, file_name, file_path,           translated_text (manual/dummy)
file_size_kb, cover_thumbnail_url,          status (not_started | in_progress |
year_created, created_at, updated_at                review | completed)
                                             progress_percent
document_metadata                           updated_at
───────────────────────────
id PK                                       document_summaries
document_id FK → documents.id (unique)      ───────────────────────────
author, subject, classification_code,       id PK
keywords, source_institution,               document_id FK → documents.id (unique)
physical_condition, access_level, notes     summary_text
                                             created_by FK → users.id
activity_logs                               created_at
───────────────────────────
id PK
user_id FK → users.id
action, target_type, target_id
description, created_at
```

Relasi utama: `documents` adalah entitas pusat yang terhubung ke `document_pages`
(teks asli per halaman), `translations` (hasil terjemahan), `document_metadata`
(1–1), dan `document_summaries` (1–1). Data referensi (`roles`, `languages`,
`document_categories`, `document_types`, `departments`) dikelola lewat menu
**Master Data** dan **Users**.

> Catatan Tahap 1: migrasi dikelola lewat `create_all` + seed saat startup demi
> kesederhanaan. Alembic dapat ditambahkan pada tahap berikutnya jika diperlukan
> migrasi versi skema yang lebih ketat.

## Cara Menjalankan

### Opsi A — Docker Compose (direkomendasikan)

Prasyarat: Docker & Docker Compose terpasang.

```bash
git clone <repo-ini>
cd atlas
docker compose up -d --build
```

Setelah semua container sehat (`docker compose ps`):

- Frontend: <http://localhost:3000>
- Backend API (docs interaktif): <http://localhost:8000/docs>
- PostgreSQL: `localhost:5432` (user/password/db: `atlas` / `atlas` / `atlas`)

Backend otomatis membuat tabel dan mengisi data contoh (roles, pengguna demo,
dokumen, terjemahan, dst.) saat pertama kali start — tidak perlu migrasi manual.

Untuk menghentikan:

```bash
docker compose down          # hentikan & hapus container
docker compose down -v       # + hapus volume (reset database & berkas upload)
```

> Jika Docker Anda menjalankan build dengan BuildKit dan mengalami masalah di
> lingkungan tersandbox/nested, gunakan `DOCKER_BUILDKIT=0 docker compose build`
> sebagai alternatif. Pada instalasi Docker normal (bukan sandbox), perintah
> standar di atas sudah cukup.

### Opsi B — Menjalankan Manual (tanpa Docker)

**Backend**

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # sesuaikan DATABASE_URL ke Postgres lokal Anda
uvicorn app.main:app --reload --port 8000
```

**Frontend**

```bash
cd frontend
npm install
cp .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8000
npm run dev
```

Buka <http://localhost:3000> dan masuk menggunakan salah satu akun demo di atas.

## Batasan Tahap 1

- **Tidak ada OCR**: teks dokumen asli berupa data contoh (dummy) hasil seeding, bukan hasil ekstraksi otomatis dari berkas.
- **Tidak ada AI**: halaman AI Assistant hanya menampilkan pratinjau antarmuka; saran terjemahan/ringkasan otomatis direncanakan untuk tahap berikutnya.
- Migrasi skema database menggunakan `create_all` (belum Alembic).

Tahap 1 dihentikan di sini sesuai permintaan — belum lanjut ke pengembangan OCR/AI.
