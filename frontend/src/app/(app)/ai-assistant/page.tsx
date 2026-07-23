"use client";

import { Send, Sparkles, Wand2, Languages, FileSearch } from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

const UPCOMING_FEATURES = [
  {
    icon: FileSearch,
    title: "OCR Otomatis",
    description:
      "Ekstraksi teks dari hasil pindaian dokumen arsip secara otomatis.",
  },
  {
    icon: Languages,
    title: "Terjemahan Berbasis AI",
    description:
      "Saran terjemahan otomatis untuk mempercepat pekerjaan penerjemah.",
  },
  {
    icon: Wand2,
    title: "Ringkasan Otomatis",
    description:
      "Pembuatan resume/abstrak dokumen secara otomatis menggunakan AI.",
  },
];

export default function AiAssistantPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="AI Assistant"
        description="Asisten cerdas untuk membantu pencarian, penerjemahan, dan ringkasan dokumen."
        actions={
          <Badge variant="secondary" className="gap-1">
            <Sparkles className="size-3" /> Segera Hadir — Tahap Berikutnya
          </Badge>
        }
      />

      <Card className="overflow-hidden border-dashed">
        <CardContent className="flex flex-col items-center gap-4 py-16 text-center">
          <div className="flex size-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Sparkles className="size-8" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-semibold">
              AI Assistant belum aktif pada Tahap 1
            </h3>
            <p className="mx-auto max-w-md text-sm text-muted-foreground">
              Fondasi antarmuka telah disiapkan. Kemampuan AI (OCR, saran
              terjemahan, dan ringkasan otomatis) akan diaktifkan pada tahap
              pengembangan berikutnya.
            </p>
          </div>
          <div className="flex w-full max-w-md items-center gap-2 opacity-60">
            <Input
              placeholder="Tanyakan sesuatu tentang dokumen arsip..."
              disabled
            />
            <Button size="icon" disabled>
              <Send className="size-4" />
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-3">
        {UPCOMING_FEATURES.map((feature) => (
          <Card key={feature.title}>
            <CardHeader>
              <div className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <feature.icon className="size-4" />
              </div>
              <CardTitle className="text-sm">{feature.title}</CardTitle>
              <CardDescription>{feature.description}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </div>
    </div>
  );
}
