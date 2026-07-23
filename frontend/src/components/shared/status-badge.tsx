import { Badge } from "@/components/ui/badge";
import type { DocumentStatus, TranslationStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const DOCUMENT_STATUS_CONFIG: Record<
  DocumentStatus,
  { label: string; className: string }
> = {
  draft: {
    label: "Draf",
    className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
  pending_translation: {
    label: "Menunggu Terjemahan",
    className:
      "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  },
  in_translation: {
    label: "Diterjemahkan",
    className: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400",
  },
  translated: {
    label: "Selesai",
    className:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  },
  archived: {
    label: "Diarsipkan",
    className:
      "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-400",
  },
};

const TRANSLATION_STATUS_CONFIG: Record<
  TranslationStatus,
  { label: string; className: string }
> = {
  not_started: {
    label: "Belum Dimulai",
    className: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  },
  in_progress: {
    label: "Dikerjakan",
    className: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-400",
  },
  review: {
    label: "Ditinjau",
    className:
      "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
  },
  completed: {
    label: "Selesai",
    className:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400",
  },
};

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  const config = DOCUMENT_STATUS_CONFIG[status];
  return (
    <Badge variant="outline" className={cn("border-0 font-medium", config.className)}>
      {config.label}
    </Badge>
  );
}

export function TranslationStatusBadge({ status }: { status: TranslationStatus }) {
  const config = TRANSLATION_STATUS_CONFIG[status];
  return (
    <Badge variant="outline" className={cn("border-0 font-medium", config.className)}>
      {config.label}
    </Badge>
  );
}
