"""Role name constants shared across the backend."""

ADMINISTRATOR = "Administrator"
PENERJEMAH = "Penerjemah"
PENGGUNA_BIASA = "Pengguna Biasa"

ALL_ROLES = [ADMINISTRATOR, PENERJEMAH, PENGGUNA_BIASA]

ROLE_DESCRIPTIONS = {
    ADMINISTRATOR: "Akses penuh: kelola pengguna, master data, dan seluruh sistem.",
    PENERJEMAH: "Mengelola proses penerjemahan dokumen arsip.",
    PENGGUNA_BIASA: "Dapat menelusuri, membaca, dan mengunggah dokumen arsip.",
}
