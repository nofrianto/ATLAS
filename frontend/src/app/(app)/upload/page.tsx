"use client";

import { useRef, useState } from "react";
import {
  CheckCircle2,
  FileUp,
  LoaderCircle,
  UploadCloud,
} from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { useApi } from "@/hooks/use-api";
import { apiFetch, ApiError } from "@/lib/api";
import type { DocumentDetail, Language, NamedEntity } from "@/lib/types";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function UploadPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: categories } = useApi<NamedEntity[]>("/master-data/categories");
  const { data: types } = useApi<NamedEntity[]>("/master-data/document-types");
  const { data: departments } = useApi<NamedEntity[]>("/master-data/departments");
  const { data: languages } = useApi<Language[]>("/master-data/languages");

  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [typeId, setTypeId] = useState("");
  const [departmentId, setDepartmentId] = useState("");
  const [sourceLanguageId, setSourceLanguageId] = useState("");
  const [targetLanguageId, setTargetLanguageId] = useState("");
  const [yearCreated, setYearCreated] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<DocumentDetail | null>(null);

  function resetForm() {
    setFile(null);
    setTitle("");
    setDescription("");
    setCategoryId("");
    setTypeId("");
    setDepartmentId("");
    setSourceLanguageId("");
    setTargetLanguageId("");
    setYearCreated("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Silakan pilih berkas dokumen terlebih dahulu.");
      return;
    }
    setError(null);
    setIsSubmitting(true);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("title", title);
    if (description) formData.append("description", description);
    if (categoryId) formData.append("category_id", categoryId);
    if (typeId) formData.append("type_id", typeId);
    if (departmentId) formData.append("department_id", departmentId);
    if (sourceLanguageId) formData.append("source_language_id", sourceLanguageId);
    if (targetLanguageId) formData.append("target_language_id", targetLanguageId);
    if (yearCreated) formData.append("year_created", yearCreated);

    try {
      const created = await apiFetch<DocumentDetail>("/documents/upload", {
        method: "POST",
        body: formData,
      });
      setSuccess(created);
      toast.success("Dokumen berhasil diunggah", {
        description: `${created.title} (${created.code}) telah ditambahkan ke repository.`,
      });
      resetForm();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Gagal mengunggah dokumen."
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Upload Dokumen"
        description="Unggah berkas arsip beserta metadata dasarnya. Ekstraksi teks otomatis (OCR) akan tersedia pada tahap berikutnya."
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Formulir Unggah</CardTitle>
            <CardDescription>
              Lengkapi informasi berikut agar dokumen mudah ditemukan di
              repository.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {error && (
              <Alert variant="destructive" className="mb-4">
                <AlertTitle>Gagal mengunggah</AlertTitle>
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            {success && (
              <Alert className="mb-4 border-emerald-500/40 bg-emerald-500/10">
                <CheckCircle2 className="size-4 text-emerald-600" />
                <AlertTitle>Berhasil diunggah</AlertTitle>
                <AlertDescription>
                  Dokumen &quot;{success.title}&quot; ({success.code}) siap
                  ditinjau di Repository.
                </AlertDescription>
              </Alert>
            )}
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="file">Berkas Dokumen</Label>
                <label
                  htmlFor="file"
                  className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-muted-foreground/25 bg-muted/30 px-4 py-8 text-center transition hover:border-primary/40 hover:bg-accent/40"
                >
                  <UploadCloud className="size-8 text-muted-foreground" />
                  <p className="text-sm font-medium">
                    {file ? file.name : "Klik untuk memilih berkas"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    PDF, JPG, PNG, atau TIFF — maksimum 25MB
                  </p>
                </label>
                <input
                  ref={fileInputRef}
                  id="file"
                  type="file"
                  className="hidden"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  accept=".pdf,.jpg,.jpeg,.png,.tiff"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="title">Judul Dokumen</Label>
                <Input
                  id="title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Surat Perjanjian Tanam Paksa..."
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">Deskripsi</Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ringkasan singkat isi dokumen"
                  rows={3}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label>Kategori</Label>
                  <Select value={categoryId} onValueChange={setCategoryId}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Pilih kategori" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories?.map((c) => (
                        <SelectItem key={c.id} value={String(c.id)}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Jenis Dokumen</Label>
                  <Select value={typeId} onValueChange={setTypeId}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Pilih jenis" />
                    </SelectTrigger>
                    <SelectContent>
                      {types?.map((t) => (
                        <SelectItem key={t.id} value={String(t.id)}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Bahasa Sumber</Label>
                  <Select
                    value={sourceLanguageId}
                    onValueChange={setSourceLanguageId}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Pilih bahasa asli" />
                    </SelectTrigger>
                    <SelectContent>
                      {languages?.map((l) => (
                        <SelectItem key={l.id} value={String(l.id)}>
                          {l.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Bahasa Target</Label>
                  <Select
                    value={targetLanguageId}
                    onValueChange={setTargetLanguageId}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Pilih bahasa target" />
                    </SelectTrigger>
                    <SelectContent>
                      {languages?.map((l) => (
                        <SelectItem key={l.id} value={String(l.id)}>
                          {l.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Departemen</Label>
                  <Select value={departmentId} onValueChange={setDepartmentId}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Pilih departemen" />
                    </SelectTrigger>
                    <SelectContent>
                      {departments?.map((d) => (
                        <SelectItem key={d.id} value={String(d.id)}>
                          {d.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="year">Tahun Dokumen Asli</Label>
                  <Input
                    id="year"
                    type="number"
                    value={yearCreated}
                    onChange={(e) => setYearCreated(e.target.value)}
                    placeholder="Contoh: 1920"
                  />
                </div>
              </div>

              <Button type="submit" disabled={isSubmitting} className="w-full">
                {isSubmitting ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <FileUp className="size-4" />
                )}
                Unggah Dokumen
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Catatan Tahap 1</CardTitle>
            <CardDescription>Batasan fitur saat ini</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted-foreground">
            <p>
              • Berkas akan disimpan apa adanya; ekstraksi teks (OCR) belum
              aktif pada tahap ini.
            </p>
            <p>
              • Setelah diunggah, dokumen berstatus{" "}
              <span className="font-medium text-foreground">
                &quot;Menunggu Terjemahan&quot;
              </span>{" "}
              dan dapat dikelola penerjemah di halaman Translation.
            </p>
            <p>
              • Anda dapat melengkapi metadata dan resume secara manual
              melalui halaman Metadata dan Resume.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
