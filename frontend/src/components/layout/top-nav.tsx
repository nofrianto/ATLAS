"use client";

import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";

import { NAV_ITEMS } from "@/lib/nav-config";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserNav } from "@/components/layout/user-nav";

function useCurrentNavItem() {
  const pathname = usePathname();
  return (
    NAV_ITEMS.find(
      (item) => pathname === item.url || pathname.startsWith(`${item.url}/`)
    ) ?? null
  );
}

export function TopNav() {
  const current = useCurrentNavItem();

  return (
    <header className="sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b bg-background/80 px-4 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-1 h-6" />
      <div className="flex flex-1 flex-col justify-center">
        <h1 className="text-sm font-semibold leading-tight sm:text-base">
          {current?.title ?? "ATLAS"}
        </h1>
        <p className="hidden text-xs text-muted-foreground sm:block">
          {current?.description ??
            "Archive, Translation, Library & AI System"}
        </p>
      </div>
      <div className="hidden w-64 lg:block">
        <Input
          type="search"
          placeholder="Cari dokumen, kode arsip..."
          className="h-9"
        />
      </div>
      <Button variant="ghost" size="icon" className="size-8" aria-label="Notifikasi">
        <Bell className="size-4" />
      </Button>
      <ThemeToggle />
      <Separator orientation="vertical" className="h-6" />
      <UserNav />
    </header>
  );
}
