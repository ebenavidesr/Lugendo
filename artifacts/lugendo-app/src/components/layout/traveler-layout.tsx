import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { Compass, LogOut, Luggage, MessageCircle, User } from "lucide-react";
import { AuthUserRole, AuthUserStatus } from "@workspace/api-client-react";
import { LugendoCompass, LugendoWordmark } from "@/components/logo";
import { OfflineBanner } from "@/components/offline-banner";
import { useAuth } from "@/hooks/use-auth";
import { useLogoutAndExit } from "@/hooks/use-logout-and-exit";
import { cn } from "@/lib/utils";

const SECTIONS = [
  { href: "/traveler", label: "Viajes", icon: Luggage },
  { href: "/buscar", label: "Explorar", icon: Compass },
  { href: "/traveler/inquiries", label: "Consultas", icon: MessageCircle },
  { href: "/traveler/profile", label: "Perfil", icon: User },
] as const;

function activeSection(location: string): string {
  if (location.startsWith("/traveler/inquiries")) return "/traveler/inquiries";
  if (location.startsWith("/traveler/profile")) return "/traveler/profile";
  if (location.startsWith("/traveler")) return "/traveler";
  return "/buscar"; // /buscar, /itinerarios/:id y el perfil público de una agencia
}

interface TravelerLayoutProps {
  children: ReactNode;
  /** La página ocupa todo el ancho y pone sus propios márgenes (detalle del viaje). */
  bleed?: boolean;
}

/**
 * Estructura única del front del viajero (#182): barra lateral índigo en escritorio y barra de
 * pestañas inferior en móvil. Las páginas públicas (/buscar, /itinerarios/:id, /:agencia) usan
 * la misma; sin sesión de viajero se reduce a una cabecera con el logo y el acceso.
 */
export function TravelerLayout({ children, bleed = false }: TravelerLayoutProps) {
  const [location] = useLocation();
  const { user } = useAuth();
  const exit = useLogoutAndExit();

  const content = bleed ? children : (
    <div className="w-full max-w-[1080px] mx-auto px-4 py-6 lg:px-8 lg:py-8">{children}</div>
  );

  const isTraveler = user?.role === AuthUserRole.traveler && user.status === AuthUserStatus.approved;
  if (!isTraveler) {
    return (
      <div className="min-h-screen bg-background text-foreground font-sans">
        <header className="w-full max-w-[1080px] mx-auto px-4 lg:px-8 h-16 flex items-center justify-between">
          <Link href={user ? "/dashboard" : "/buscar"} className="flex items-center gap-2 min-h-11">
            <LugendoCompass size={28} variant="light" />
            <LugendoWordmark variant="light" />
          </Link>
          <Link
            href={user ? "/dashboard" : "/login"}
            className="inline-flex items-center min-h-11 px-5 rounded-full text-[15px] font-medium bg-secondary"
          >
            {user ? "Volver al panel" : "Iniciar sesión"}
          </Link>
        </header>
        <main>{content}</main>
      </div>
    );
  }

  const active = activeSection(location);

  return (
    <div className="min-h-screen bg-background text-foreground font-sans lg:flex">
      <aside className="on-indigo hidden lg:flex flex-col w-[232px] shrink-0 sticky top-0 h-screen px-4 py-7 text-white" style={{ background: "var(--indigo)" }}>
        <Link href="/traveler" className="flex items-center gap-2.5 px-3 pb-6">
          <LugendoCompass size={30} variant="dark" />
          <LugendoWordmark variant="dark" />
        </Link>
        <nav aria-label="Secciones" className="flex-1 space-y-1.5">
          {SECTIONS.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={active === href ? "page" : undefined}
              className={cn(
                "flex items-center gap-3 min-h-11 px-3 rounded-[14px] text-[16px] transition-colors",
                active === href ? "bg-white/[0.16] font-medium" : "hover:bg-white/[0.08]",
              )}
            >
              <Icon className="w-[22px] h-[22px] shrink-0" strokeWidth={1.7} />
              {label}
            </Link>
          ))}
        </nav>
        <p className="px-3 pb-1 text-[14px] truncate" style={{ color: "var(--indigo-sub)" }}>{user.name}</p>
        <button
          onClick={exit}
          className="flex items-center gap-3 min-h-11 px-3 rounded-[14px] text-[16px] text-left hover:bg-white/[0.08] transition-colors"
          data-testid="button-logout"
        >
          <LogOut className="w-[22px] h-[22px] shrink-0" strokeWidth={1.7} />
          Cerrar sesión
        </button>
      </aside>

      <main className="flex-1 min-w-0 pb-[calc(72px+env(safe-area-inset-bottom))] lg:pb-0"><OfflineBanner />{content}</main>

      <nav
        aria-label="Secciones"
        className="lg:hidden fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-card pb-[env(safe-area-inset-bottom)]"
      >
        {SECTIONS.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            aria-current={active === href ? "page" : undefined}
            className={cn("flex-1 flex flex-col items-center justify-center gap-0.5 min-h-[58px] text-[12px]", active === href && "font-medium")}
            style={{ color: active === href ? "var(--indigo)" : "var(--text-sec)" }}
          >
            <Icon className="w-6 h-6" strokeWidth={active === href ? 2.2 : 1.7} />
            {label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
