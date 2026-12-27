import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { LayoutDashboard, Map, Bed, Plane, Plus, Users, LogOut, Menu, Zap, Building2, Settings, MessageCircle, type LucideIcon } from "lucide-react";
import { LugendoCompass } from "@/components/logo";
import { getListAgencyInquiriesQueryKey, useListAgencyInquiries, useLogout } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { OfflineBanner } from "@/components/offline-banner";
import { forgetEverything } from "@/lib/offline";
import { cn } from "@/lib/utils";
import { BoAvatar } from "@/components/back-office";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const ROLE_LABELS: Record<string, string> = {
  admin: "Administración", manager: "Manager", agent: "Agente", advisor: "Asesor de viajes",
};

interface NavItem { href: string; label: string; icon: LucideIcon; count?: number }

export function BackOfficeLayout({ children }: { children: ReactNode }) {
  const [location, setLocation] = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const { user } = useAuth();
  const logout = useLogout();
  const queryClient = useQueryClient();
  const isAdmin = user?.role === "admin";
  const canManage = isAdmin || user?.role === "manager" || user?.role === "advisor";
  const { data: inquiries } = useListAgencyInquiries({ query: { queryKey: getListAgencyInquiriesQueryKey(), enabled: canManage } });
  const unread = canManage ? (inquiries ?? []).filter(i => i.status === "pending").length : 0;

  useEffect(() => setMenuOpen(false), [location]);

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: async () => {
        await forgetEverything();
        queryClient.clear();
        setLocation("/login");
      }
    });
  };

  const groups: { title?: string; items: NavItem[] }[] = [
    { items: [
      { href: "/dashboard", label: "Centro de control", icon: LayoutDashboard },
      { href: "/trips", label: "Viajes", icon: Plane },
      { href: "/itineraries", label: "Itinerarios", icon: Map },
      ...(canManage ? [{ href: "/inquiries", label: "Consultas", icon: MessageCircle, count: unread }] : []),
    ] },
    { title: "Catálogo", items: [
      { href: "/hotels", label: "Hoteles", icon: Bed },
      { href: "/activities", label: "Actividades", icon: Zap },
    ] },
    ...(canManage ? [{ title: isAdmin ? "Plataforma" : "Agencia", items: [
      { href: "/team", label: "Equipo", icon: Users },
      ...(isAdmin ? [{ href: "/agencies", label: "Agencias", icon: Building2 }] : []),
      { href: "/settings", label: "Configuración", icon: Settings },
    ] }] : []),
  ];

  const spaceName = user?.agencyName || "Lugendo";

  const nav = (
    <>
      <Link href="/dashboard" className="flex items-center gap-2.5 px-2.5 pb-4">
        <LugendoCompass size={32} variant="light" />
        <span className="min-w-0">
          <span className="block font-display text-[17px] leading-[21px] font-medium truncate">{spaceName}</span>
          <span className="block text-[14px] leading-[19px] text-muted-foreground">{ROLE_LABELS[user?.role ?? ""] ?? "Agencia"}</span>
        </span>
      </Link>

      <nav aria-label="Secciones" className="flex-1 overflow-y-auto -mx-1 px-1 py-1">
        {groups.map((g, i) => (
          <div key={g.title ?? i} className="space-y-0.5">
            {g.title && <p className="px-2.5 pt-4 pb-1 text-[14px] text-muted-foreground">{g.title}</p>}
            {g.items.map(item => {
              const isActive = location === item.href || location.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-[11px] px-2.5 min-h-11 lg:min-h-10 rounded-[12px] text-[15px] transition-colors",
                    isActive ? "bg-sidebar-primary text-sidebar-primary-foreground font-medium" : "hover:bg-sidebar-accent",
                  )}
                  data-testid={`nav-${item.href.slice(1)}`}
                >
                  <item.icon className="w-5 h-5 shrink-0" strokeWidth={1.7} />
                  <span className="flex-1">{item.label}</span>
                  {!!item.count && (
                    <span className="min-w-[22px] px-[7px] rounded-full text-center text-[14px] leading-[22px] font-medium"
                      style={isActive ? { background: "#fff", color: "var(--indigo)" } : { background: "var(--indigo)", color: "#fff" }}>
                      {item.count}<span className="sr-only"> sin leer</span>
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="mt-3 pt-3 border-t border-sidebar-border">
        <div className="flex items-center gap-2.5 px-2.5 py-1">
          <BoAvatar name={user?.name ?? "U"} size={34} strong />
          <div className="min-w-0 flex-1">
            <p className="text-[15px] font-medium truncate">{user?.name}</p>
            <p className="text-[14px] text-muted-foreground truncate">{user?.email}</p>
          </div>
        </div>
        <button onClick={handleLogout} disabled={logout.isPending} data-testid="button-logout"
          className="mt-1 w-full flex items-center gap-[11px] px-2.5 min-h-11 lg:min-h-10 rounded-[12px] text-[15px] hover:bg-sidebar-accent transition-colors">
          <LogOut className="w-5 h-5" strokeWidth={1.7} /> Cerrar sesión
        </button>
      </div>
    </>
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground w-full">
      <aside className="hidden lg:flex w-[240px] shrink-0 flex-col sticky top-0 h-screen px-3 pt-5 pb-3 bg-sidebar text-sidebar-foreground">
        {nav}
      </aside>

      <main className="flex-1 flex flex-col min-w-0">
        <OfflineBanner />
        <header className="lg:hidden sticky top-0 z-30 flex items-center justify-between gap-3 px-3 py-2 bg-background">
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger asChild>
              <button aria-label="Abrir el menú" className="relative w-11 h-11 rounded-full flex items-center justify-center bg-secondary">
                <Menu className="w-[22px] h-[22px]" />
                {unread > 0 && <span aria-hidden="true" className="absolute top-0.5 right-0.5 w-3 h-3 rounded-full border-2 border-background" style={{ background: "var(--indigo)" }} />}
              </button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[288px] flex flex-col gap-0 px-3 pt-6 pb-4 bg-sidebar text-sidebar-foreground">
              <SheetTitle className="sr-only">Menú</SheetTitle>
              <SheetDescription className="sr-only">Secciones del back office</SheetDescription>
              {nav}
            </SheetContent>
          </Sheet>
          <span className="font-display text-[17px] font-medium truncate">{spaceName}</span>
          <Link href="/trips/new" aria-label="Nuevo viaje" className="w-11 h-11 rounded-full flex items-center justify-center bg-primary text-primary-foreground">
            <Plus className="w-5 h-5" />
          </Link>
        </header>
        <div className="flex-1 min-w-0">{children}</div>
      </main>
    </div>
  );
}
