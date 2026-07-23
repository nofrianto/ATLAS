"use client";

import Link from "next/link";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Pie,
  PieChart,
  Cell,
  XAxis,
} from "recharts";
import {
  Activity,
  ArrowUpRight,
  BookOpenCheck,
  Clock3,
  FileStack,
  HardDrive,
  Languages,
  Library,
  Users,
} from "lucide-react";

import { PageHeader } from "@/components/shared/page-header";
import { useApi } from "@/hooks/use-api";
import type { ActivityItem, DashboardStats } from "@/lib/types";
import { formatRelativeTime } from "@/lib/format";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { useAuth } from "@/context/auth-context";

const STATUS_LABELS: Record<string, string> = {
  draft: "Draf",
  pending_translation: "Menunggu",
  in_translation: "Diterjemahkan",
  translated: "Selesai",
  archived: "Diarsipkan",
};

const chartConfig: ChartConfig = {
  count: { label: "Jumlah Dokumen", color: "var(--chart-1)" },
};

const pieColors = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

function StatCard({
  title,
  value,
  icon: Icon,
  hint,
}: {
  title: string;
  value: React.ReactNode;
  icon: React.ComponentType<{ className?: string }>;
  hint?: string;
}) {
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-3 pt-6">
        <div className="space-y-1">
          <p className="text-sm text-muted-foreground">{title}</p>
          <p className="text-2xl font-semibold tracking-tight">{value}</p>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
        <div className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-5" />
        </div>
      </CardContent>
    </Card>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { data: stats, isLoading: statsLoading } =
    useApi<DashboardStats>("/dashboard/stats");
  const { data: activity, isLoading: activityLoading } = useApi<
    ActivityItem[]
  >("/dashboard/activity?limit=8");

  const statusChartData =
    stats?.documents_by_status.map((item) => ({
      status: STATUS_LABELS[item.status] ?? item.status,
      count: item.count,
    })) ?? [];

  const categoryChartData =
    stats?.documents_by_category.map((item) => ({
      name: item.status,
      value: item.count,
    })) ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Selamat datang, ${user?.full_name?.split(" ")[0] ?? ""}`}
        description="Ringkasan kondisi arsip, proses penerjemahan, dan aktivitas sistem ATLAS."
        actions={
          <Button asChild>
            <Link href="/upload">
              Unggah Dokumen <ArrowUpRight className="size-4" />
            </Link>
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {statsLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-28 w-full rounded-xl" />
          ))
        ) : (
          <>
            <StatCard
              title="Total Dokumen"
              value={stats?.total_documents ?? 0}
              icon={Library}
              hint={`${stats?.total_pages ?? 0} total halaman`}
            />
            <StatCard
              title="Menunggu Terjemahan"
              value={stats?.pending_translation ?? 0}
              icon={Clock3}
              hint="Dalam antrean penerjemahan"
            />
            <StatCard
              title="Sedang Diterjemahkan"
              value={stats?.in_translation ?? 0}
              icon={Languages}
              hint="Dikerjakan oleh penerjemah"
            />
            <StatCard
              title="Terjemahan Selesai"
              value={stats?.completed_translation ?? 0}
              icon={BookOpenCheck}
              hint="Siap untuk ditinjau / diarsipkan"
            />
          </>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Status Dokumen</CardTitle>
            <CardDescription>
              Distribusi dokumen berdasarkan status pemrosesan saat ini.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {statsLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : (
              <ChartContainer config={chartConfig} className="h-64 w-full">
                <BarChart data={statusChartData}>
                  <CartesianGrid vertical={false} />
                  <XAxis
                    dataKey="status"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={8}
                    fontSize={12}
                  />
                  <ChartTooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="count" fill="var(--chart-1)" radius={6} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Kategori Arsip</CardTitle>
            <CardDescription>Sebaran dokumen per kategori.</CardDescription>
          </CardHeader>
          <CardContent>
            {statsLoading ? (
              <Skeleton className="h-64 w-full" />
            ) : (
              <ChartContainer config={chartConfig} className="mx-auto aspect-square h-64">
                <PieChart>
                  <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                  <Pie
                    data={categoryChartData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={45}
                    outerRadius={80}
                    strokeWidth={4}
                  >
                    {categoryChartData.map((_, index) => (
                      <Cell
                        key={index}
                        fill={pieColors[index % pieColors.length]}
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Activity className="size-4" /> Aktivitas Terbaru
            </CardTitle>
            <CardDescription>
              Riwayat aksi terbaru pada dokumen dan sistem.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {activityLoading ? (
              Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))
            ) : activity && activity.length > 0 ? (
              activity.map((item) => (
                <div key={item.id} className="flex items-start gap-3 text-sm">
                  <div className="mt-1 size-2 shrink-0 rounded-full bg-primary" />
                  <div className="flex-1">
                    <p>
                      <span className="font-medium">{item.user_name}</span>{" "}
                      {item.description ?? item.action}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatRelativeTime(item.created_at)}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted-foreground">
                Belum ada aktivitas tercatat.
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HardDrive className="size-4" /> Penyimpanan &amp; Pengguna
            </CardTitle>
            <CardDescription>Ringkasan sumber daya sistem.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="flex items-center gap-2 text-sm">
                <FileStack className="size-4 text-muted-foreground" />
                Penyimpanan Terpakai
              </div>
              <span className="font-semibold">
                {stats?.storage_used_mb ?? 0} MB
              </span>
            </div>
            <div className="flex items-center justify-between rounded-lg border p-3">
              <div className="flex items-center gap-2 text-sm">
                <Users className="size-4 text-muted-foreground" />
                Total Pengguna
              </div>
              <span className="font-semibold">{stats?.total_users ?? 0}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Modul OCR dan AI Assistant akan menambah kebutuhan penyimpanan
              dan pemrosesan pada tahap berikutnya.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
