import { Button } from "@/components/ui/button";
import type { ReactNode } from "react";
import { Link } from "wouter";
import { ChevronLeft, MoreHorizontal, Search, type LucideIcon } from "lucide-react";
import type { TripStatus } from "@workspace/api-client-react";
import { EstadoBadge, type EstadoTone } from "@/components/estado-badge";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * Piezas comunes de las páginas del back office (rediseño #182, fase 2): cabecera, tarjeta,
 * tabla, buscador, segmentos, menú de fila y ocupación. Todas las páginas las comparten.
 */

export function BoPage({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("w-full max-w-[1240px] px-4 py-5 sm:px-6 lg:px-8 lg:py-7 space-y-5 text-[15px] leading-[21px]", className)}>{children}</div>;
}

export function BoBack({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex items-center gap-1 min-h-9 -mb-3 text-[15px]" style={{ color: "var(--terra)" }}>
      <ChevronLeft className="w-[18px] h-[18px]" /> {children}
    </Link>
  );
}

export function BoHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[28px] leading-[34px] font-medium tracking-[-0.02em] break-words">{title}</h1>
        {sub && <div className="text-muted-foreground mt-0.5">{sub}</div>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function BoCard({ title, action, children, className }: {
  title?: ReactNode; action?: ReactNode; children?: ReactNode; className?: string;
}) {
  return (
    <section className={cn("bg-card rounded-[18px] p-[18px] min-w-0", className)}>
      {(title || action) && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 min-h-7">
          {title && <h2 className="text-[18px] leading-6 font-medium">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

/** Contenido a la izquierda y columna auxiliar a la derecha; se apilan cuando no caben. */
export function BoColumns({ children, aside }: { children: ReactNode; aside: ReactNode }) {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_320px] items-start gap-[18px]">
      <div className="min-w-0 space-y-[18px]">{children}</div>
      <div className="min-w-0 space-y-[18px]">{aside}</div>
    </div>
  );
}

export function BoLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="font-medium underline-offset-4 hover:underline" style={{ color: "var(--terra)" }}>{children}</Link>;
}

/** Tabla con cabecera suave. En pantallas estrechas se desplaza dentro de su marco, no la página. */
export function BoTable({ label, columns, children, minWidth = 680 }: {
  label: string; columns: string[]; children: ReactNode; minWidth?: number;
}) {
  return (
    <div className="relative bg-card rounded-[18px] overflow-x-auto">
      <table aria-label={label} className="w-full text-left text-[15px]" style={{ minWidth }}>
        <thead style={{ background: "var(--soft)" }}>
          <tr>
            {columns.map((c, i) => (
              <th key={c || i} scope="col" className="px-4 py-[11px] text-[14px] leading-[18px] font-medium text-muted-foreground whitespace-nowrap">
                {c || <span className="sr-only">Acciones</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr]:border-t [&>tr]:border-border [&>tr:first-child]:border-t-0 [&>tr:hover]:bg-[#FDF8F3] [&_td]:px-4 [&_td]:py-3 [&_th]:px-4 [&_th]:py-3 [&_th]:font-normal [&_th]:text-left">
          {children}
        </tbody>
      </table>
    </div>
  );
}

/** Primera celda de una fila: nombre (enlace si procede) y una línea de apoyo. */
export function BoRowTitle({ href, title, sub, media, onClick }: {
  href?: string; title: ReactNode; sub?: ReactNode; media?: ReactNode; onClick?: () => void;
}) {
  const cls = "font-medium text-left underline-offset-4 hover:underline";
  return (
    <div className="flex items-center gap-3 min-w-0">
      {media}
      <div className="min-w-0">
        {href ? <Link href={href} className={cls}>{title}</Link>
          : onClick ? <button type="button" onClick={onClick} className={cls}>{title}</button>
          : <span className="font-medium">{title}</span>}
        {sub && <div className="text-[14px] leading-[19px] text-muted-foreground">{sub}</div>}
      </div>
    </div>
  );
}

export interface BoMenuItem {
  label: string;
  icon?: LucideIcon;
  onSelect?: () => void;
  href?: string;
  /** Abre el enlace en otra pestaña. */
  external?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  /** Motivo por el que está desactivada, visible dentro del menú. */
  hint?: string;
}

export function BoRowMenu({ name, items }: { name: string; items: BoMenuItem[] }) {
  if (!items.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button aria-label={`Más acciones: ${name}`} className="inline-flex items-center justify-center w-10 h-10 rounded-full hover:bg-secondary data-[state=open]:bg-secondary transition-colors">
          <MoreHorizontal className="w-5 h-5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="rounded-[16px] p-1.5 min-w-[210px]">
        {items.map(({ label, icon: Icon, onSelect, href, external, destructive, disabled, hint }) => {
          const body = <>{Icon && <Icon />}<span>{label}{hint && <span className="block text-[14px] leading-[18px] whitespace-normal max-w-[220px]">{hint}</span>}</span></>;
          const cls = cn("min-h-10 px-2.5 rounded-[11px] text-[15px]", destructive && "text-[var(--red)]");
          if (href) {
            return (
              <DropdownMenuItem key={label} asChild className={cls} disabled={disabled}>
                {external ? <a href={href} target="_blank" rel="noopener noreferrer">{body}</a> : <Link href={href}>{body}</Link>}
              </DropdownMenuItem>
            );
          }
          return <DropdownMenuItem key={label} onSelect={onSelect} className={cls} disabled={disabled}>{body}</DropdownMenuItem>;
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function BoSearch({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="relative flex-1 basis-[220px] min-w-[200px] max-w-[460px]">
      <Search aria-hidden="true" className="absolute left-3.5 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground pointer-events-none" />
      <input
        type="search" value={value} onChange={e => onChange(e.target.value)} aria-label={label} placeholder={label}
        className="w-full h-10 pl-10 pr-3.5 rounded-full border border-input bg-card text-[15px] placeholder:text-muted-foreground"
      />
    </div>
  );
}

export function BoSegmented<T extends string>({ label, value, onChange, options }: {
  label: string; value: T; onChange: (v: NoInfer<T>) => void; options: readonly { value: NoInfer<T>; label: string }[];
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap p-0.5 rounded-[20px]" style={{ background: "var(--soft)" }}>
      {options.map(o => (
        <button
          key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={cn("min-h-9 px-3.5 rounded-[18px] text-[15px] transition-colors", value === o.value ? "bg-card font-medium" : "hover:bg-card/50")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function BoEmpty({ icon: Icon, title, children, action }: { icon?: LucideIcon; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="bg-card rounded-[18px] px-6 py-12 flex flex-col items-center text-center gap-3">
      {Icon && (
        <span className="w-14 h-14 rounded-full flex items-center justify-center" style={{ background: "var(--indigo-light)", color: "var(--indigo)" }}>
          <Icon className="w-7 h-7" />
        </span>
      )}
      <div>
        <h2 className="text-[18px] leading-6 font-medium">{title}</h2>
        {children && <p className="text-muted-foreground mt-1 max-w-md">{children}</p>}
      </div>
      {action}
    </div>
  );
}

export function BoLoading({ label }: { label: string }) {
  return (
    <div role="status" className="space-y-2.5">
      <span className="sr-only">{label}</span>
      {[0, 1, 2, 3].map(i => <div key={i} className="h-16 rounded-[18px] bg-card animate-pulse" />)}
    </div>
  );
}

export function BoFigures({ items }: { items: [label: string, value: ReactNode][] }) {
  return (
    <dl className="mt-2">
      {items.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-3 py-[9px] border-t border-border">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-medium tabular-nums text-right">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function BoAvatar({ name, size = 36, strong = false }: { name: string; size?: number; strong?: boolean }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map(p => p[0]).join("").toUpperCase() || "?";
  return (
    <span aria-hidden="true" className="shrink-0 rounded-full flex items-center justify-center font-medium text-[14px]"
      style={{ width: size, height: size, background: strong ? "var(--indigo)" : "var(--duna)", color: strong ? "#fff" : "var(--noche)" }}>
      {initials}
    </span>
  );
}

const TRIP_STATUS: Record<TripStatus, { tone: EstadoTone; label: string }> = {
  draft:     { tone: "duna", label: "Borrador" },
  scheduled: { tone: "indigo", label: "Programado" },
  active:    { tone: "green", label: "En curso" },
  finished:  { tone: "muted", label: "Finalizado" },
  cancelled: { tone: "red", label: "Cancelado" },
};

export const TRIP_STATUS_OPTIONS = (Object.keys(TRIP_STATUS) as TripStatus[]).map(value => ({ value, label: TRIP_STATUS[value].label }));

export function TripStatusBadge({ status }: { status: TripStatus }) {
  const s = TRIP_STATUS[status] ?? TRIP_STATUS.draft;
  return <EstadoBadge tone={s.tone} label={s.label} />;
}

/** Plazas ocupadas. Sin plazas definidas no hay porcentaje: se dice cuántos viajeros hay. */
export function Occupancy({ accepted, capacity }: { accepted: number; capacity?: number | null }) {
  if (!capacity) return <span className="tabular-nums">{accepted} {accepted === 1 ? "viajero" : "viajeros"}</span>;
  const pct = Math.round((accepted / capacity) * 100);
  const color = pct <= 30 ? "#C0392B" : pct <= 70 ? "#C47A00" : "#2E7D5A";
  return (
    <div className="min-w-[104px] space-y-[5px] text-[14px] leading-[18px]">
      <div className="flex justify-between gap-2 tabular-nums">
        <span>{accepted} de {capacity}</span>
        <span className="text-muted-foreground">{pct} %</span>
      </div>
      <div aria-hidden="true" className="h-1.5 rounded-full bg-border overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${Math.min(pct, 100)}%`, background: color }} />
      </div>
    </div>
  );
}

export function fmtEur(n: number) {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0, useGrouping: "always" } as Intl.NumberFormatOptions).format(n);
}

/** La carga ha fallado: no confundir con una lista vacía. */
export function BoError({ onRetry }: { onRetry: () => void }) {
  return (
    <BoEmpty title="No se ha podido cargar" action={<Button variant="secondary" onClick={onRetry}>Reintentar</Button>}>
      Comprueba tu conexión y vuelve a intentarlo.
    </BoEmpty>
  );
}
