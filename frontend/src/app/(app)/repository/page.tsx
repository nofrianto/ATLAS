"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  BookOpenText,
  FileText,
  Search,
  Tags,
  Upload,
} from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { DocumentStatusBadge } from "@/components/shared/status-badge";
import { useApi } from "@/hooks/use-api";
import type { DocumentListItem, NamedEntity } from "@/lib/types";
import { formatDate, formatFileSize } from "@/lib/format";
import {
  Card,
  CardContent,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

const STATUS_OPTIONS = [
  { value: "all", label: "Semua Status" },
  { value: "draft", label: "Draf" },
  { value: "pending_translation", label: "Menunggu Terjemahan" },
  { value: "in_translation", label: "Diterjemahkan" },
  { value: "translated", label: "Selesai" },
  { value: "archived", label: "Diarsipkan" },
];

export default function RepositoryPage() {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [categoryId, setCategoryId] = useState("all");

  const { data: categories } = useApi<NamedEntity[]>(
    "/master-data/categories"
  );

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (search) params.set("search", search);
    if (status !== "all") params.set("status_filter", status);
    if (categoryId !== "all") params.set("category_id", categoryId);
    const qs = params.toString();
    return `/documents${qs ? `?${qs}` : ""}`;
  }, [search, status, categoryId]);

  const { data: documents, isLoading } = useApi<DocumentListItem[]>(query);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Repository"
        description="Pustaka arsip digital — telusuri, saring, dan buka dokumen untuk diterjemahkan."
        actions={
          <Button asChild>
            <Link href="/upload">
              <Upload className="size-4" /> Unggah Dokumen
            </Link>
          </Button>
        }
      />

      <Card>
        <CardContent className="flex flex-col gap-3 pt-6 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Cari judul atau kode arsip..."
              className="pl-9"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-full sm:w-56">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={categoryId} onValueChange={setCategoryId}>
            <SelectTrigger className="w-full sm:w-56">
              <SelectValue placeholder="Kategori" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua Kategori</SelectItem>
              {categories?.map((cat) => (
                <SelectItem key={cat.id} value={String(cat.id)}>
                  {cat.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="pt-6">
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : documents && documents.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Dokumen</TableHead>
                    <TableHead>Kategori</TableHead>
                    <TableHead>Bahasa</TableHead>
                    <TableHead>Halaman</TableHead>
                    <TableHead>Ukuran</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Diunggah</TableHead>
                    <TableHead className="text-right">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {documents.map((doc) => (
                    <TableRow key={doc.id}>
                      <TableCell className="max-w-[280px]">
                        <div className="flex items-start gap-2">
                          <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                          <div>
                            <p className="font-medium leading-tight">
                              {doc.title}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {doc.code}
                            </p>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm text-muted-foreground">
                          {doc.category?.name ?? "-"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="text-sm text-muted-foreground">
                          {doc.source_language?.name ?? "-"}
                          {doc.target_language
                            ? ` → ${doc.target_language.name}`
                            : ""}
                        </span>
                      </TableCell>
                      <TableCell>{doc.page_count}</TableCell>
                      <TableCell>{formatFileSize(doc.file_size_kb)}</TableCell>
                      <TableCell>
                        <DocumentStatusBadge status={doc.status} />
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(doc.created_at)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button variant="ghost" size="icon" asChild>
                                <Link href={`/viewer/${doc.id}`}>
                                  <BookOpenText className="size-4" />
                                </Link>
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Buka di Viewer</TooltipContent>
                          </Tooltip>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button variant="ghost" size="icon" asChild>
                                <Link href={`/metadata?doc=${doc.id}`}>
                                  <Tags className="size-4" />
                                </Link>
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Lihat Metadata</TooltipContent>
                          </Tooltip>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <FileText />
                </EmptyMedia>
                <EmptyTitle>Tidak ada dokumen ditemukan</EmptyTitle>
                <EmptyDescription>
                  Coba ubah kata kunci pencarian atau filter, atau unggah
                  dokumen baru.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
