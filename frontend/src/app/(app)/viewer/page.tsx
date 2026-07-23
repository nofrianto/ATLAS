"use client";

import Link from "next/link";
import { BookOpenText, FileText } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { DocumentStatusBadge } from "@/components/shared/status-badge";
import { useApi } from "@/hooks/use-api";
import type { DocumentListItem } from "@/lib/types";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

export default function ViewerIndexPage() {
  const { data: documents, isLoading } = useApi<DocumentListItem[]>(
    "/documents"
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Viewer"
        description="Pilih dokumen untuk dibaca pada tampilan dua panel: teks asli dan terjemahan."
      />

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-44 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {documents?.map((doc) => (
            <Card key={doc.id} className="flex flex-col">
              <CardHeader className="pb-3">
                <div className="flex items-center gap-2 text-muted-foreground">
                  <FileText className="size-4" />
                  <span className="text-xs">{doc.code}</span>
                </div>
                <CardTitle className="text-base leading-tight">
                  {doc.title}
                </CardTitle>
                <CardDescription>
                  {doc.category?.name ?? "Tanpa kategori"} •{" "}
                  {doc.page_count} halaman
                </CardDescription>
              </CardHeader>
              <CardContent className="flex-1">
                <DocumentStatusBadge status={doc.status} />
              </CardContent>
              <CardFooter>
                <Button asChild size="sm" className="w-full">
                  <Link href={`/viewer/${doc.id}`}>
                    <BookOpenText className="size-4" /> Buka Viewer
                  </Link>
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
