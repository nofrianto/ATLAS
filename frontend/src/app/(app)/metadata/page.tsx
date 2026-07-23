"use client";

import { Suspense, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LoaderCircle, Save, Tags } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { useApi } from "@/hooks/use-api";
import { useAuth } from "@/context/auth-context";
import { canEditMetadata } from "@/lib/permissions";
import { apiFetch, ApiError } from "@/lib/api";
import type { DocumentDetail, DocumentListItem } from "@/lib/types";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const ACCESS_LEVELS = ["Publik", "Terbatas", "Rahasia"];
const CONDITIONS = ["Baik", "Perlu Restorasi", "Rusak"];

interface MetadataForm {
  author: string;
  subject: string;
  classification_code: string;
  keywords: string;
  source_institution: string;
  physical_condition: string;
  access_level: string;
  notes: string;
}

const emptyForm: MetadataForm = {
  author: "",
  subject: "",
  classification_code: "",
  keywords: "",
  source_institution: "",
  physical_condition: "",
  access_level: "",
  notes: "",
};

function MetadataDetail({ documentId }: { documentId: number }) {
  const { user } = useAuth();
  const canEdit = canEditMetadata(user?.role.name);
  const { data: document, isLoading, mutate } = useApi<DocumentDetail>(
    `/documents/${documentId}`
  );
  const [form, setForm] = useState<MetadataForm>(emptyForm);
  const [initialized, setInitialized] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  if (document && !initialized) {
    const meta = document.metadata_entry;
    setForm({
      author: meta?.author ?? "",
      subject: meta?.subject ?? "",
      classification_code: meta?.classification_code ?? "",
      keywords: meta?.keywords ?? "",
      source_institution: meta?.source_institution ?? "",
      physical_condition: meta?.physical_condition ?? "",
      access_level: meta?.access_level ?? "",
      notes: meta?.notes ?? "",
    });
    setInitialized(true);
  }

  function update<K extends keyof MetadataForm>(key: K, value: MetadataForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave() {
    setIsSaving(true);
    try {
      await apiFetch(`/documents/${documentId}/metadata`, {
        method: "PATCH",
        body: JSON.stringify(form),
      });
      await mutate();
      toast.success("Metadata tersimpan");
    } catch (err) {
      toast.error("Gagal menyimpan metadata", {
        description: err instanceof ApiError ? err.message : undefined,
      });
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (!document) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{document.title}</CardTitle>
        <CardDescription>
          {document.code} • Kelola metadata katalogisasi arsip
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Pengarang / Pencipta</Label>
            <Input
              value={form.author}
              onChange={(e) => update("author", e.target.value)}
              disabled={!canEdit}
            />
          </div>
          <div className="space-y-2">
            <Label>Subjek</Label>
            <Input
              value={form.subject}
              onChange={(e) => update("subject", e.target.value)}
              disabled={!canEdit}
            />
          </div>
          <div className="space-y-2">
            <Label>Kode Klasifikasi</Label>
            <Input
              value={form.classification_code}
              onChange={(e) => update("classification_code", e.target.value)}
              disabled={!canEdit}
            />
          </div>
          <div className="space-y-2">
            <Label>Kata Kunci</Label>
            <Input
              value={form.keywords}
              onChange={(e) => update("keywords", e.target.value)}
              disabled={!canEdit}
            />
          </div>
          <div className="space-y-2">
            <Label>Institusi Sumber</Label>
            <Input
              value={form.source_institution}
              onChange={(e) => update("source_institution", e.target.value)}
              disabled={!canEdit}
            />
          </div>
          <div className="space-y-2">
            <Label>Kondisi Fisik</Label>
            <Select
              value={form.physical_condition || undefined}
              onValueChange={(v) => update("physical_condition", v)}
              disabled={!canEdit}
            >
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Pilih kondisi" />
              </SelectTrigger>
              <SelectContent>
                {CONDITIONS.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label>Tingkat Akses</Label>
            <Select
              value={form.access_level || undefined}
              onValueChange={(v) => update("access_level", v)}
              disabled={!canEdit}
            >
              <SelectTrigger className="w-full sm:w-64">
                <SelectValue placeholder="Pilih tingkat akses" />
              </SelectTrigger>
              <SelectContent>
                {ACCESS_LEVELS.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className="space-y-2">
          <Label>Catatan</Label>
          <Textarea
            value={form.notes}
            onChange={(e) => update("notes", e.target.value)}
            rows={3}
            disabled={!canEdit}
          />
        </div>
        {canEdit && (
          <Button size="sm" onClick={handleSave} disabled={isSaving}>
            {isSaving ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Save className="size-4" />
            )}
            Simpan Metadata
          </Button>
        )}
      </CardContent>
    </Card>
  );
}

function MetadataPageContent() {
  const searchParams = useSearchParams();
  const docParam = searchParams.get("doc");

  const { data: documents, isLoading } = useApi<DocumentListItem[]>(
    "/documents"
  );
  const [selectedId, setSelectedId] = useState<number | null>(
    docParam ? Number(docParam) : null
  );

  const activeId = useMemo(
    () => selectedId ?? documents?.[0]?.id ?? null,
    [selectedId, documents]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Metadata"
        description="Detail metadata katalogisasi setiap dokumen arsip (Dublin Core sederhana)."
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
            ) : (
              documents?.map((doc) => (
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
            )}
          </CardContent>
        </Card>

        {activeId ? (
          <MetadataDetail documentId={activeId} />
        ) : (
          <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
            <Tags className="mr-2 size-4" /> Pilih dokumen untuk melihat
            metadata.
          </div>
        )}
      </div>
    </div>
  );
}

export default function MetadataPage() {
  return (
    <Suspense fallback={null}>
      <MetadataPageContent />
    </Suspense>
  );
}
