"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { BookOpenText, Languages, ListFilter } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { RequireRole } from "@/components/shared/require-role";
import { TranslationStatusBadge } from "@/components/shared/status-badge";
import { useApi } from "@/hooks/use-api";
import type { DocumentListItem } from "@/lib/types";
import { ROLES } from "@/lib/permissions";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";

const STATUS_OPTIONS = [
  { value: "all", label: "Semua Status" },
  { value: "pending_translation", label: "Menunggu Terjemahan" },
  { value: "in_translation", label: "Sedang Diterjemahkan" },
  { value: "translated", label: "Selesai" },
];

function computeProgress(doc: DocumentListItem): number {
  switch (doc.status) {
    case "translated":
    case "archived":
      return 100;
    case "in_translation":
      return 55;
    case "pending_translation":
      return 5;
    default:
      return 0;
  }
}

function TranslationQueue() {
  const [status, setStatus] = useState("all");

  const query = useMemo(() => {
    if (status === "all") return "/documents";
    return `/documents?status_filter=${status}`;
  }, [status]);

  const { data: documents, isLoading } = useApi<DocumentListItem[]>(query);
  const relevant = documents?.filter((d) =>
    ["pending_translation", "in_translation", "translated"].includes(d.status)
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Translation"
        description="Antrean dan progres penerjemahan dokumen arsip oleh tim penerjemah."
        actions={
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger className="w-56">
              <ListFilter className="size-4" />
              <SelectValue placeholder="Filter status" />
            </SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((opt) => (
                <SelectItem key={opt.value} value={opt.value}>
                  {opt.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        }
      />

      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      ) : relevant && relevant.length > 0 ? (
        <div className="grid gap-4 md:grid-cols-2">
          {relevant.map((doc) => (
            <Card key={doc.id}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <CardTitle className="text-base leading-tight">
                      {doc.title}
                    </CardTitle>
                    <CardDescription>{doc.code}</CardDescription>
                  </div>
                  <TranslationStatusBadge
                    status={
                      doc.status === "translated"
                        ? "completed"
                        : doc.status === "in_translation"
                          ? "in_progress"
                          : "not_started"
                    }
                  />
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span>{doc.category?.name ?? "Tanpa kategori"}</span>
                  <span>•</span>
                  <span>
                    {doc.source_language?.name ?? "-"} →{" "}
                    {doc.target_language?.name ?? "-"}
                  </span>
                  <span>•</span>
                  <span>{doc.page_count} halaman</span>
                </div>
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Progres</span>
                    <span>{computeProgress(doc)}%</span>
                  </div>
                  <Progress value={computeProgress(doc)} />
                </div>
                <Button asChild size="sm" className="w-full">
                  <Link href={`/viewer/${doc.id}`}>
                    <Languages className="size-4" /> Kerjakan Terjemahan
                  </Link>
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <BookOpenText />
            </EmptyMedia>
            <EmptyTitle>Tidak ada dokumen dalam antrean</EmptyTitle>
            <EmptyDescription>
              Semua dokumen pada status ini telah selesai diproses.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      )}
    </div>
  );
}

export default function TranslationPage() {
  return (
    <RequireRole roles={[ROLES.ADMIN, ROLES.TRANSLATOR]}>
      <TranslationQueue />
    </RequireRole>
  );
}
