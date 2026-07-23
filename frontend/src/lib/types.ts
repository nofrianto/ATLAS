export type RoleName = "Administrator" | "Penerjemah" | "Pengguna Biasa";

export interface Role {
  id: number;
  name: RoleName;
  description?: string | null;
}

export interface Department {
  id: number;
  name: string;
  description?: string | null;
}

export interface Language {
  id: number;
  code: string;
  name: string;
}

export interface NamedEntity {
  id: number;
  name: string;
  description?: string | null;
}

export interface User {
  id: number;
  full_name: string;
  email: string;
  phone?: string | null;
  avatar_url?: string | null;
  is_active: boolean;
  created_at: string;
  role: Role;
  department?: Department | null;
}

export type DocumentStatus =
  | "draft"
  | "pending_translation"
  | "in_translation"
  | "translated"
  | "archived";

export type TranslationStatus =
  | "not_started"
  | "in_progress"
  | "review"
  | "completed";

export interface DocumentPage {
  id: number;
  page_number: number;
  image_url?: string | null;
  original_text?: string | null;
}

export interface Translation {
  id: number;
  page_id?: number | null;
  translated_text?: string | null;
  status: TranslationStatus;
  progress_percent: number;
  translator?: User | null;
  updated_at: string;
}

export interface DocumentMetadata {
  author?: string | null;
  subject?: string | null;
  classification_code?: string | null;
  keywords?: string | null;
  source_institution?: string | null;
  physical_condition?: string | null;
  access_level?: string | null;
  notes?: string | null;
}

export interface DocumentSummary {
  summary_text?: string | null;
  created_at: string;
  author?: User | null;
}

export interface DocumentListItem {
  id: number;
  code: string;
  title: string;
  description?: string | null;
  status: DocumentStatus;
  page_count: number;
  file_name?: string | null;
  file_size_kb?: number | null;
  cover_thumbnail_url?: string | null;
  year_created?: number | null;
  created_at: string;
  category?: NamedEntity | null;
  type?: NamedEntity | null;
  source_language?: Language | null;
  target_language?: Language | null;
  department?: NamedEntity | null;
  uploader?: User | null;
}

export interface DocumentDetail extends DocumentListItem {
  pages: DocumentPage[];
  translations: Translation[];
  metadata_entry?: DocumentMetadata | null;
  summary?: DocumentSummary | null;
}

export interface DashboardStats {
  total_documents: number;
  total_users: number;
  pending_translation: number;
  in_translation: number;
  completed_translation: number;
  total_pages: number;
  storage_used_mb: number;
  documents_by_status: { status: string; count: number }[];
  documents_by_category: { status: string; count: number }[];
}

export interface ActivityItem {
  id: number;
  user_name?: string | null;
  action: string;
  description?: string | null;
  created_at: string;
}
