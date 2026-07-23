"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Archive } from "lucide-react";

import { useAuth } from "@/context/auth-context";
import { getNavItemsForRole } from "@/lib/nav-config";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";

export function AppSidebar() {
  const pathname = usePathname();
  const { user } = useAuth();
  const items = getNavItemsForRole(user?.role.name);

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2 px-2 py-1.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Archive className="h-5 w-5" />
          </div>
          <div className="flex flex-col leading-tight group-data-[collapsible=icon]:hidden">
            <span className="text-sm font-semibold tracking-wide">ATLAS</span>
            <span className="text-[11px] text-muted-foreground">
              Archive, Translation &amp; Library
            </span>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Menu Utama</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {items.map((item) => {
                const isActive =
                  pathname === item.url || pathname.startsWith(`${item.url}/`);
                const isAiAssistant = item.url === "/ai-assistant";
                return (
                  <SidebarMenuItem key={item.url}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive}
                      tooltip={item.title}
                    >
                      <Link href={item.url}>
                        <item.icon />
                        <span>{item.title}</span>
                        {isAiAssistant && (
                          <Badge
                            variant="outline"
                            className="ml-auto h-4 px-1 text-[9px] font-normal group-data-[collapsible=icon]:hidden"
                          >
                            Segera
                          </Badge>
                        )}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <div className="rounded-lg border border-sidebar-border bg-sidebar-accent/40 px-3 py-2 text-[11px] text-muted-foreground group-data-[collapsible=icon]:hidden">
          <p className="font-medium text-sidebar-foreground">ATLAS Tahap 1</p>
          <p>Tanpa modul OCR &amp; AI</p>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
