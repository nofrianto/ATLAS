"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BookImage,
  LoaderCircle,
  Save,
  ScrollText,
} from "lucide-react";
import { toast } from "sonner";

import { DocumentStatusBadge } from "@/components/shared/status-badge";
import { useApi } from "@/hooks/use-api";
import { useAuth } from "@/context/auth-context";
import { canManageTranslations } from "@/lib/permissions";
import { apiFetch, ApiError } from "@/lib/api";
import type { DocumentDetail, TranslationStatus } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ResizableHandle,
  ResizablePanel,
  ResizablePanelGroup,
} from "@/components/ui/resizable";
import { ScrollArea } from "@/components/ui/scroll-area";

const TRANSLATION_STATUS_OPTIONS: { value: TranslationStatus; label: string }[] = [
  { value: "not_started", label: "Belum Dimulai" },
  { value: "in_progress", label: "Dikerjakan" },
  { value: "review", label: "Ditinjau" },
  { value: "completed", label: "Selesai" },
];

export default function DocumentViewerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { user } = useAuth();
  const canEdit = canManageTranslations(user?.role.name);

  const {
    data: document,
    isLoading,
    mutate,
  } = useApi<DocumentDetail>(`/documents/${id}`);

  const translation = document?.translations?.[0];
  const originalPage = document?.pages?.[0];

  const [translatedText, setTranslatedText] = useState("");
  const [translationStatus, setTranslationStatus] =
    useState<TranslationStatus>("not_started");
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (translation) {
      setTranslatedText(translation.translated_text ?? "");
      setTranslationStatus(translation.status);
    }
  }, [translation]);

  async function handleSave() {
    if (!document || !translation) return;
    setIsSaving(true);
    try {
      const progress =
        translationStatus === "completed"
          ? 100
          : translationStatus === "review"
            ? 85
            : translationStatus === "in_progress"
              ? 50
              : 0;

      await apiFetch(`/documents/${document.id}/translations/${translation.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          translated_text: translatedText,
          status: translationStatus,
          progress_percent: progress,
        }),
      });
      await mutate();
      toast.success("Terjemahan tersimpan", {
        description: "Perubahan pada teks terjemahan berhasil disimpan.",
      });
    } catch (err) {
      toast.error("Gagal menyimpan", {
        description:
          err instanceof ApiError ? err.message : "Terjadi kesalahan.",
      });
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-[520px] w-full rounded-xl" />
      </div>
    );
  }

  if (!document) {
    return <p className="text-sm text-muted-foreground">Dokumen tidak ditemukan.</p>;
  }

  return (
    <div className="flex h-[calc(100vh-8.5rem)] flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <Button variant="ghost" size="icon" asChild className="mt-0.5 shrink-0">
            <Link href="/viewer">
              <ArrowLeft className="size-4" />
            </Link>
          </Button>
          <div>
            <h2 className="text-lg font-semibold leading-tight">
              {document.title}
            </h2>
            <p className="text-xs text-muted-foreground">
              {document.code} • Halaman 1 dari {document.page_count}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <DocumentStatusBadge status={document.status} />
          <Badge variant="outline">
            {document.source_language?.name ?? "-"} →{" "}
            {document.target_language?.name ?? "-"}
          </Badge>
        </div>
      </div>

      <Card className="flex-1 overflow-hidden py-0">
        <ResizablePanelGroup orientation="horizontal" className="min-h-[420px]">
          <ResizablePanel defaultSize={50} minSize={30}>
            <div className="flex h-full flex-col">
              <CardHeader className="flex flex-row items-center gap-2 border-b py-3">
                <BookImage className="size-4 text-muted-foreground" />
                <CardTitle className="text-sm font-medium">
                  Dokumen Asli
                </CardTitle>
                <Badge variant="secondary" className="ml-auto text-[10px]">
                  {document.source_language?.name ?? "Sumber"}
                </Badge>
              </CardHeader>
              <ScrollArea className="flex-1">
                <CardContent className="space-y-4 py-4">
                  <div className="flex aspect-[4/3] w-full items-center justify-center rounded-lg border border-dashed bg-muted/40 text-muted-foreground">
                    <div className="flex flex-col items-center gap-2 text-center text-xs">
                      <ScrollText className="size-8" />
                      <p className="max-w-[220px]">
                        Pratinjau pindaian akan tersedia setelah modul OCR
                        aktif. Berkas asli:{" "}
                        <span className="font-medium">
                          {document.file_name ?? "-"}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="rounded-lg border bg-muted/20 p-4">
                    <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Transkrip Teks Asli (contoh data)
                    </p>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed">
                      {originalPage?.original_text ??
                        "Belum ada transkrip untuk dokumen ini."}
                    </p>
                  </div>
                </CardContent>
              </ScrollArea>
            </div>
          </ResizablePanel>
          <ResizableHandle withHandle />
          <ResizablePanel defaultSize={50} minSize={30}>
            <div className="flex h-full flex-col">
              <CardHeader className="flex flex-row items-center gap-2 border-b py-3">
                <ScrollText className="size-4 text-muted-foreground" />
                <CardTitle className="text-sm font-medium">
                  Hasil Terjemahan
                </CardTitle>
                <Badge variant="secondary" className="ml-auto text-[10px]">
                  {document.target_language?.name ?? "Target"}
                </Badge>
              </CardHeader>
              <ScrollArea className="flex-1">
                <CardContent className="space-y-4 py-4">
                  <Textarea
                    value={translatedText}
                    onChange={(e) => setTranslatedText(e.target.value)}
                    placeholder="Tulis atau perbaiki hasil terjemahan di sini..."
                    className="min-h-[220px] resize-none text-sm leading-relaxed"
                    disabled={!canEdit}
                  />
                  {canEdit ? (
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <Select
                        value={translationStatus}
                        onValueChange={(v) =>
                          setTranslationStatus(v as TranslationStatus)
                        }
                      >
                        <SelectTrigger className="w-full sm:w-56">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {TRANSLATION_STATUS_OPTIONS.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>
                              {opt.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        onClick={handleSave}
                        disabled={isSaving}
                        className="w-full sm:w-auto"
                      >
                        {isSaving ? (
                          <LoaderCircle className="size-4 animate-spin" />
                        ) : (
                          <Save className="size-4" />
                        )}
                        Simpan Terjemahan
                      </Button>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      Hanya Penerjemah dan Administrator yang dapat mengubah
                      hasil terjemahan.
                    </p>
                  )}
                  {translation?.translator && (
                    <p className="text-xs text-muted-foreground">
                      Terakhir dikerjakan oleh{" "}
                      <span className="font-medium text-foreground">
                        {translation.translator.full_name}
                      </span>
                    </p>
                  )}
                </CardContent>
              </ScrollArea>
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      </Card>
    </div>
  );
}
