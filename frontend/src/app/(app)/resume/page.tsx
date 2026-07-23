"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BookOpenText, FileText, LoaderCircle, Save } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { DocumentStatusBadge } from "@/components/shared/status-badge";
import { useApi } from "@/hooks/use-api";
import { useAuth } from "@/context/auth-context";
import { canEditMetadata } from "@/lib/permissions";
import { apiFetch, ApiError } from "@/lib/api";
import type { DocumentListItem, DocumentDetail } from "@/lib/types";
import { formatDate } from "@/lib/format";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

function ResumeDetail({ documentId }: { documentId: number }) {
  const { user } = useAuth();
  const canEdit = canEditMetadata(user?.role.name);
  const { data: document, isLoading, mutate } = useApi<DocumentDetail>(
    `/documents/${documentId}`
  );
  const [summaryText, setSummaryText] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [initialized, setInitialized] = useState(false);

  if (document && !initialized) {
    setSummaryText(document.summary?.summary_text ?? "");
    setInitialized(true);
  }

  async function handleSave() {
    setIsSaving(true);
    try {
      await apiFetch(`/documents/${documentId}/summary`, {
        method: "PUT",
        body: JSON.stringify({ summary_text: summaryText }),
      });
      await mutate();
      toast.success("Resume tersimpan");
    } catch (err) {
      toast.error("Gagal menyimpan resume", {
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) return <Skeleton className="h-64 w-full" />;
  if (!document) return null;

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">{document.title}</CardTitle>
            <CardDescription>
              {document.code} • {document.category?.name ?? "Tanpa kategori"}
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <DocumentStatusBadge status={document.status} />
            <Button variant="outline" size="sm" asChild>
              <Link href={`/viewer/${document.id}`}>
                <BookOpenText className="size-4" /> Buka Dokumen
              </Link>
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <Textarea
          value={summaryText}
          onChange={(e) => setSummaryText(e.target.value)}
          placeholder="Tulis ringkasan/abstrak dokumen di sini..."
          rows={6}
          disabled={!canEdit}
        />
        {canEdit && (
          <Button size="sm" onClick={handleSave} disabled={isSaving}>
            {isSaving ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Simpan Resume
          </Button>
        )}
        {document.summary?.created_at && (
          <p className="text-xs text-muted-foreground">
            Terakhir diperbarui {formatDate(document.summary.created_at, true)}
            {document.summary.author
              ? ` oleh ${document.summary.author.full_name}`
              : ""}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export default function ResumePage() {
  const { data: documents, isLoading } = useApi<DocumentListItem[]>(
    "/documents"
  );
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const activeId = useMemo(
    () => selectedId ?? documents?.[0]?.id ?? null,
    [selectedId, documents]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Resume"
        description="Ringkasan / abstrak setiap dokumen arsip untuk mempercepat pencarian dan pemahaman isi."
      />

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-sm">Daftar Dokumen</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 p-3 pt-0">
            {isLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))
            ) : documents && documents.length > 0 ? (
              documents.map((doc) => (
                <button
                  key={doc.id}
                  onClick={() => setSelectedId(doc.id)}
                  className={`flex w-full flex-col items-start gap-0.5 rounded-lg border px-3 py-2 text-left text-sm transition hover:border-primary/40 hover:bg-accent ${
                    activeId === doc.id
                      ? "border-primary/50 bg-accent"
                      : "border-transparent"
                  }`}
                >
                  <span className="font-medium leading-tight">
                    {doc.title}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {doc.code}
                  </span>
                </button>
              ))
            ) : (
              <p className="p-3 text-sm text-muted-foreground">
                Belum ada dokumen.
              </p>
            )}
          </CardContent>
        </Card>

        {activeId ? (
          <ResumeDetail documentId={activeId} />
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <FileText />
              </EmptyMedia>
              <EmptyTitle>Pilih dokumen</EmptyTitle>
              <EmptyDescription>
                Pilih salah satu dokumen dari daftar untuk melihat resumenya.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </div>
    </div>
  );
}
