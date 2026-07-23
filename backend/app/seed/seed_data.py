"""Seeds the database with dummy/demo data for Phase 1.

Since OCR and AI modules are not built yet, document original text and
translations are populated with realistic placeholder ("dummy") content so
the Repository and two-panel Viewer screens have something meaningful to
show.
"""
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from app.core.roles import ADMINISTRATOR, PENERJEMAH, PENGGUNA_BIASA, ROLE_DESCRIPTIONS
from app.core.security import hash_password
from app.models.activity_log import ActivityLog
from app.models.department import Department
from app.models.document import Document, DocumentStatus
from app.models.document_category import DocumentCategory
from app.models.document_metadata import DocumentMetadata
from app.models.document_page import DocumentPage
from app.models.document_summary import DocumentSummary
from app.models.document_type import DocumentType
from app.models.language import Language
from app.models.role import Role
from app.models.translation import Translation, TranslationStatus
from app.models.user import User


def _get_or_create(db: Session, model, defaults: dict | None = None, **kwargs):
    instance = db.query(model).filter_by(**kwargs).first()
    if instance:
        return instance
    params = {**kwargs, **(defaults or {})}
    instance = model(**params)
    db.add(instance)
    db.flush()
    return instance


def seed_all(db: Session) -> None:
    if db.query(User).first():
        return  # already seeded

    # --- Roles -----------------------------------------------------------
    roles = {
        name: _get_or_create(db, Role, name=name, defaults={"description": desc})
        for name, desc in ROLE_DESCRIPTIONS.items()
    }

    # --- Departments -------------------------------------------------------
    departments = {
        name: _get_or_create(db, Department, name=name)
        for name in [
            "Divisi Arsip Nasional",
            "Divisi Naskah Kuno",
            "Divisi Perpustakaan",
            "Divisi Penerjemahan",
        ]
    }

    # --- Languages -----------------------------------------------------
    languages = {
        code: _get_or_create(db, Language, code=code, defaults={"name": name})
        for code, name in [
            ("id", "Bahasa Indonesia"),
            ("en", "Bahasa Inggris"),
            ("nl", "Bahasa Belanda"),
            ("ar", "Bahasa Arab"),
            ("zh", "Bahasa Mandarin"),
            ("jv", "Bahasa Jawa Kuno"),
        ]
    }

    # --- Document categories & types ----------------------------------
    categories = {
        name: _get_or_create(db, DocumentCategory, name=name)
        for name in [
            "Arsip Kolonial",
            "Naskah Kuno",
            "Surat Resmi",
            "Peta & Kartografi",
            "Foto & Dokumentasi",
            "Laporan Pemerintahan",
        ]
    }
    types = {
        name: _get_or_create(db, DocumentType, name=name)
        for name in ["Manuskrip", "Surat", "Peta", "Foto", "Laporan", "Buku"]
    }

    # --- Users -----------------------------------------------------------
    users_seed = [
        dict(
            full_name="Andi Wijaya",
            email="admin@atlas.id",
            password="admin123",
            role=ADMINISTRATOR,
            department="Divisi Arsip Nasional",
            phone="081200000001",
        ),
        dict(
            full_name="Sri Rahayu",
            email="penerjemah@atlas.id",
            password="penerjemah123",
            role=PENERJEMAH,
            department="Divisi Penerjemahan",
            phone="081200000002",
        ),
        dict(
            full_name="Budi Santoso",
            email="pengguna@atlas.id",
            password="pengguna123",
            role=PENGGUNA_BIASA,
            department="Divisi Perpustakaan",
            phone="081200000003",
        ),
        dict(
            full_name="Citra Dewi",
            email="citra.penerjemah@atlas.id",
            password="penerjemah123",
            role=PENERJEMAH,
            department="Divisi Penerjemahan",
            phone="081200000004",
        ),
    ]
    users: dict[str, User] = {}
    for u in users_seed:
        user = User(
            full_name=u["full_name"],
            email=u["email"],
            password_hash=hash_password(u["password"]),
            role_id=roles[u["role"]].id,
            department_id=departments[u["department"]].id,
            phone=u["phone"],
        )
        db.add(user)
        db.flush()
        users[u["email"]] = user

    # --- Documents (dummy repository + viewer content) --------------------
    documents_seed = [
        dict(
            code="ANRI-1920-0045",
            title="Surat Perjanjian Tanam Paksa Karesidenan Semarang",
            description=(
                "Korespondensi resmi mengenai pelaksanaan sistem tanam paksa di "
                "Karesidenan Semarang pada awal abad ke-20."
            ),
            category="Arsip Kolonial",
            type="Surat",
            source_lang="nl",
            target_lang="id",
            department="Divisi Arsip Nasional",
            year=1920,
            status=DocumentStatus.TRANSLATED,
            pages=3,
            original="Aan den Resident van Semarang. Wij hebben de eer U te berichten dat de uitvoering van het stelsel van gedwongen teelt in deze afdeling volgens plan verloopt.",
            translated="Kepada Residen Semarang. Kami memiliki kehormatan untuk melaporkan bahwa pelaksanaan sistem tanam paksa di wilayah ini berjalan sesuai rencana.",
            translation_status=TranslationStatus.COMPLETED,
            progress=100,
            summary="Dokumen ini berisi laporan resmi Residen Semarang mengenai penerapan sistem tanam paksa, mencakup target produksi dan kondisi tenaga kerja pada tahun 1920.",
        ),
        dict(
            code="ANRI-1875-0012",
            title="Naskah Babad Tanah Jawi Fragmen III",
            description="Fragmen naskah babad berisi silsilah dan kronik kerajaan Mataram.",
            category="Naskah Kuno",
            type="Manuskrip",
            source_lang="jv",
            target_lang="id",
            department="Divisi Naskah Kuno",
            year=1875,
            status=DocumentStatus.IN_TRANSLATION,
            pages=12,
            original="Kacarita ing nagari Mataram, wonten ratu ingkang jumeneng kanthi wicaksana...",
            translated="Diceritakan di negeri Mataram, terdapat seorang raja yang memerintah dengan bijaksana...",
            translation_status=TranslationStatus.IN_PROGRESS,
            progress=45,
            summary="Fragmen naskah babad yang mengisahkan silsilah raja-raja Mataram dan peristiwa penting pada masanya.",
        ),
        dict(
            code="ANRI-1943-0078",
            title="Laporan Militer Pendudukan Jepang di Batavia",
            description="Laporan administratif pemerintahan militer Jepang di wilayah Batavia.",
            category="Laporan Pemerintahan",
            type="Laporan",
            source_lang="en",
            target_lang="id",
            department="Divisi Arsip Nasional",
            year=1943,
            status=DocumentStatus.PENDING_TRANSLATION,
            pages=8,
            original="This report summarizes the administrative status of the Batavia region under the current military government for the month of March.",
            translated=None,
            translation_status=TranslationStatus.NOT_STARTED,
            progress=0,
            summary=None,
        ),
        dict(
            code="ANRI-1901-0033",
            title="Peta Wilayah Karesidenan Priangan",
            description="Peta administratif wilayah Priangan yang digunakan pemerintah kolonial.",
            category="Peta & Kartografi",
            type="Peta",
            source_lang="nl",
            target_lang="id",
            department="Divisi Arsip Nasional",
            year=1901,
            status=DocumentStatus.DRAFT,
            pages=1,
            original="Kaart van de Residentie Preanger Regentschappen, opgemaakt door het Kadaster.",
            translated=None,
            translation_status=TranslationStatus.NOT_STARTED,
            progress=0,
            summary=None,
        ),
        dict(
            code="ANRI-1889-0091",
            title="Foto Dokumentasi Pembangunan Jalur Kereta Api",
            description="Kumpulan foto dokumentasi pembangunan jalur kereta api Batavia-Bogor.",
            category="Foto & Dokumentasi",
            type="Foto",
            source_lang="nl",
            target_lang="id",
            department="Divisi Perpustakaan",
            year=1889,
            status=DocumentStatus.ARCHIVED,
            pages=6,
            original="Foto genomen tijdens de aanleg van de spoorlijn Batavia-Buitenzorg, 1889.",
            translated="Foto yang diambil selama pembangunan jalur kereta api Batavia-Buitenzorg, 1889.",
            translation_status=TranslationStatus.COMPLETED,
            progress=100,
            summary="Kumpulan foto yang mendokumentasikan proses pembangunan jalur kereta api pertama yang menghubungkan Batavia dan Buitenzorg (Bogor).",
        ),
        dict(
            code="ANRI-1956-0102",
            title="Korespondensi Diplomatik Konferensi Asia-Afrika",
            description="Surat-menyurat persiapan penyelenggaraan Konferensi Asia-Afrika di Bandung.",
            category="Surat Resmi",
            type="Surat",
            source_lang="en",
            target_lang="id",
            department="Divisi Penerjemahan",
            year=1955,
            status=DocumentStatus.IN_TRANSLATION,
            pages=4,
            original="We are pleased to confirm the attendance of our delegation to the upcoming Asian-African Conference in Bandung.",
            translated="Dengan senang hati kami mengonfirmasi kehadiran delegasi kami pada Konferensi Asia-Afrika mendatang di Bandung.",
            translation_status=TranslationStatus.REVIEW,
            progress=80,
            summary="Kumpulan surat diplomatik antar negara peserta dalam rangka persiapan Konferensi Asia-Afrika 1955 di Bandung.",
        ),
        dict(
            code="ANRI-1932-0067",
            title="Buku Panduan Administrasi Pemerintahan Hindia Belanda",
            description="Buku panduan tata kelola administrasi wilayah jajahan.",
            category="Laporan Pemerintahan",
            type="Buku",
            source_lang="nl",
            target_lang="id",
            department="Divisi Arsip Nasional",
            year=1932,
            status=DocumentStatus.PENDING_TRANSLATION,
            pages=45,
            original="Handleiding voor de administratie van het binnenlands bestuur in Nederlandsch-Indie.",
            translated=None,
            translation_status=TranslationStatus.NOT_STARTED,
            progress=0,
            summary=None,
        ),
        dict(
            code="ANRI-1810-0004",
            title="Naskah Kuno Perjanjian Kesultanan Banten",
            description="Naskah perjanjian antara Kesultanan Banten dan pedagang asing.",
            category="Naskah Kuno",
            type="Manuskrip",
            source_lang="ar",
            target_lang="id",
            department="Divisi Naskah Kuno",
            year=1810,
            status=DocumentStatus.DRAFT,
            pages=2,
            original="بسم الله الرحمن الرحيم، هذا عهد بين سلطان بنتن والتجار الأجانب على شروط التجارة.",
            translated=None,
            translation_status=TranslationStatus.NOT_STARTED,
            progress=0,
            summary=None,
        ),
    ]

    now = datetime.utcnow()
    for idx, d in enumerate(documents_seed):
        translator = users["penerjemah@atlas.id"] if idx % 2 == 0 else users["citra.penerjemah@atlas.id"]
        document = Document(
            code=d["code"],
            title=d["title"],
            description=d["description"],
            category_id=categories[d["category"]].id,
            type_id=types[d["type"]].id,
            source_language_id=languages[d["source_lang"]].id,
            target_language_id=languages[d["target_lang"]].id,
            department_id=departments[d["department"]].id,
            uploaded_by=users["admin@atlas.id"].id,
            status=d["status"],
            page_count=d["pages"],
            file_name=f"{d['code']}.pdf",
            file_size_kb=1200 + idx * 137,
            year_created=d["year"],
            created_at=now - timedelta(days=(len(documents_seed) - idx) * 5),
        )
        db.add(document)
        db.flush()

        db.add(
            DocumentPage(
                document_id=document.id,
                page_number=1,
                original_text=d["original"],
            )
        )

        translation_status = d["translation_status"]
        db.add(
            Translation(
                document_id=document.id,
                translator_id=translator.id
                if translation_status != TranslationStatus.NOT_STARTED
                else None,
                translated_text=d["translated"],
                status=translation_status,
                progress_percent=d["progress"],
            )
        )

        db.add(
            DocumentMetadata(
                document_id=document.id,
                author="Tidak diketahui" if idx % 3 == 0 else "Kantor Kearsipan Hindia Belanda",
                subject=d["category"],
                classification_code=f"KLS-{100 + idx}",
                keywords=f"{d['category']}, {d['type']}, arsip sejarah",
                source_institution="Arsip Nasional Republik Indonesia",
                physical_condition="Baik" if idx % 2 == 0 else "Perlu Restorasi",
                access_level="Publik" if idx % 3 != 0 else "Terbatas",
                notes="Data metadata awal, dapat diperbarui oleh penerjemah atau administrator.",
            )
        )

        if d["summary"]:
            db.add(
                DocumentSummary(
                    document_id=document.id,
                    summary_text=d["summary"],
                    created_by=users["admin@atlas.id"].id,
                )
            )

        db.add(
            ActivityLog(
                user_id=users["admin@atlas.id"].id,
                action="upload_document",
                target_type="document",
                target_id=document.id,
                description=f"Mengunggah dokumen '{d['title']}'",
                created_at=now - timedelta(days=(len(documents_seed) - idx) * 5),
            )
        )

    db.add(
        ActivityLog(
            user_id=users["penerjemah@atlas.id"].id,
            action="update_translation",
            description="Memperbarui progres terjemahan naskah Babad Tanah Jawi",
            created_at=now - timedelta(hours=6),
        )
    )
    db.add(
        ActivityLog(
            user_id=users["citra.penerjemah@atlas.id"].id,
            action="update_translation",
            description="Menyelesaikan tinjauan terjemahan korespondensi Konferensi Asia-Afrika",
            created_at=now - timedelta(hours=2),
        )
    )

    db.commit()
