# Project Spec: NewLine

## 1. Masalah & Tujuan
- **Masalah utama:** Manajemen timeline dan tracking progres project secara terstruktur agar tim kecil/internal dapat memecah pekerjaan (breakdown timeline) dan memantau statusnya dalam satu tempat.
- **Pengguna target:** Tim kecil / internal.
- **Tujuan MVP (v1.0.0):**
  1. Autentikasi pengguna (login) untuk akses internal tim.
  2. Manajemen Project dan Task (dengan estimasi jam/hari, tanggal mulai & selesai, serta deskripsi).
  3. Tampilan breakdown timeline project berdasarkan jadwal dan estimasi task.
- **Non-Goals (Belum dikerjakan sekarang):**
  - Integrasi flowchart informatif/interaktif (ditunda untuk iterasi setelah MVP/v1.1.0).
  - Multi-tenant / publik registration dan role permission kompleks.

## 2. Kendala Lingkungan & Tech Stack
- **Lingkungan lokal:** Homelab Linux ringan (hanya tools dasar seperti `git`/`ssh`, tanpa SDK berat di mesin lokal).
- **Struktur Repository:** Single repo (monorepo) dengan pemisahan folder:
  - `backend/` — API & business logic (Go: `chi` / `net/http`, `pgx` + `sqlc`, `goose` / `golang-migrate`, JWT + `bcrypt`/`argon2`)
  - `frontend/` — Web UI (Next.js App Router + TypeScript, Tailwind CSS, TanStack Query, Zod)
- **Build & CI/CD:** GitHub Actions (unit test, lint, build, dan release otomatis via tag `vMAJOR.MINOR.PATCH`).
- **Infra / Dev:** `Dockerfile` multi-stage + `docker-compose.yml` di root repo.
- **Penyimpanan Data:** PostgreSQL.

## 2.1 Prinsip UI & Desain (Classic Slate — Utility-First)
- **Tema:** *Classic Slate* (putih + abu-abu kebiruan tipis, aksen biru tenang, mirip gaya GitHub/tool kerja minimalis).
- **Anti-"AI Slop":** Flat & tajam dengan border tipis `1px`; hindari gradasi ungu/biru, *glassmorphism*, *drop shadow* tebal, sudut terlalu membulat, dan ikon/emoji dekoratif berlebihan.
- **Tipografi:** Font sans-serif bersih (*Inter* / *Geist Sans*) ukuran compact (`14px`) + font monospace (`tabular-nums`) khusus untuk estimasi (`4h`, `2d`) dan rentang tanggal.
- **Status & Timeline:** Status task menggunakan dot/badge minimalis; timeline menggunakan grid garis tipis per hari/minggu dengan bar task ramping yang mudah dibaca.
- **Ringan Secara Teknis:** Tailwind CSS + komponen simpel buatan sendiri (primitif ringan seperti Radix hanya jika benar-benar dibutuhkan untuk modal/dropdown).

## 3. Model Data Utama
- **User:**
  - `id`, `name`, `email`, `password_hash`, `created_at`, `updated_at`
- **Project:**
  - `id`, `name`, `description`, `owner_id` *(relasi ke User)*, `created_at`, `updated_at`
- **Task:**
  - `id`, `project_id` *(relasi ke Project)*, `assignee_id` *(opsional, relasi ke User)*, `title`, `description`, `estimate_value`, `estimate_unit` (`hours` | `days`), `start_date`, `end_date`, `status`, `created_at`, `updated_at`
- **SubTask / Action *(Direncanakan untuk v1.1.0)*:**
  - `id`, `task_id` *(relasi ke Task)*, `title`, `is_done`, `sort_order`, `created_at`, `updated_at`

## 4. Alur Utama (User Flows)
1. **Alur Inti (Create Project & Breakdown Timeline):**
   - User membuka aplikasi NewLine dan melakukan **Login**.
   - User membuat **Project** baru (atau memilih project yang sudah ada).
   - User menambahkan **Task** ke dalam project dengan mengisi judul, deskripsi, estimasi (`jam`/`hari`), `start_date`, dan `end_date`.
   - Sistem menyimpan data dan menampilkan daftar task beserta visualisasi **breakdown timeline** project.
2. **Skenario Kasus Khusus & Error:**
   - **Validasi tanggal:** `end_date` lebih awal dari `start_date` ditolak dengan pesan error yang jelas.
   - **Validasi input wajib:** Judul project/task kosong atau estimasi `<= 0` tidak dapat disimpan.
   - **Akses tidak sah / sesi habis:** Request tanpa token valid diarahkan kembali ke halaman login.
   - **Kegagalan koneksi API/DB:** Frontend menampilkan state error yang informatif tanpa menghilangkan input user.

## 5. Guardrails untuk Agent
- [x] Diskusi & konfirmasi rencana sebelum mengubah kode
- [x] Pisahkan business logic murni agar bisa di-unit test
- [x] Jaga backward-compatibility data lama (skema & migrasi database aman)
- [x] Jangan commit secret/token/keystore ke Git
- [x] Setiap rilis dipicu lewat Git tag `vMAJOR.MINOR.PATCH`
- [x] Gunakan single repo dengan pemisahan folder `backend/` (Go) dan `frontend/` (Next.js)

## 6. Milestone Rilis
- **v1.0.0 (MVP):**
  - Setup single repo (`backend/` Go + `frontend/` Next.js) & CI GitHub Actions.
  - Autentikasi login internal.
  - CRUD Project & Task (estimasi jam/hari, start/end date, deskripsi).
  - Tampilan breakdown timeline project.
- **v1.1.0:**
  - Penambahan fitur **Sub-task / Action** di dalam setiap Task beserta progres penyelesaiannya.
- **v1.2.0+ (Backlog / Rencana Lanjutan):**
  - Integrasi **Flowchart** yang memuat informasi alur/ketergantungan antar task dalam project.
