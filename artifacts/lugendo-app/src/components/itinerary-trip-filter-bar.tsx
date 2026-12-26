import type { ReactNode } from "react";
import { BoSearch } from "@/components/back-office";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";

// #178: lista cerrada de regiones — antes texto libre. Compartida por el formulario
// de edición de itinerario y por esta barra de filtros (Itinerarios y Viajes).
export const REGIONS = ["África", "Asia", "Europa", "América", "Oceanía", "Polar"] as const;

export interface ItineraryTripFilters {
  name: string;
  agencyId: string; // "" = todas
  region: string;   // "" = todas
}

export const EMPTY_ITINERARY_TRIP_FILTERS: ItineraryTripFilters = { name: "", agencyId: "", region: "" };

export function hasActiveFilters(f: ItineraryTripFilters): boolean {
  return !!(f.name || f.agencyId || f.region);
}

/**
 * Barra de filtros combinable (#178) — mismo componente en Itinerarios y Viajes,
 * para no tener dos implementaciones paralelas del mismo patrón.
 */
export function ItineraryTripFilterBar({
  filters, onChange, agencies, searchLabel, children,
}: {
  filters: ItineraryTripFilters;
  onChange: (f: ItineraryTripFilters) => void;
  agencies: { id: number; name: string }[];
  searchLabel: string;
  /** Control propio de la página, delante del buscador (p. ej. los segmentos de estado). */
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      {children}
      <BoSearch label={searchLabel} value={filters.name} onChange={name => onChange({ ...filters, name })} />
      {agencies.length > 1 && (
        <Select value={filters.agencyId || "all"} onValueChange={v => onChange({ ...filters, agencyId: v === "all" ? "" : v })}>
          <SelectTrigger aria-label="Filtrar por agencia" className="h-10 w-auto min-w-[172px] rounded-full bg-card px-4 text-[15px]"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las agencias</SelectItem>
            {agencies.map(a => <SelectItem key={a.id} value={String(a.id)}>{a.name}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
      <Select value={filters.region || "all"} onValueChange={v => onChange({ ...filters, region: v === "all" ? "" : v })}>
        <SelectTrigger aria-label="Filtrar por región" className="h-10 w-auto min-w-[172px] rounded-full bg-card px-4 text-[15px]"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todas las regiones</SelectItem>
          {REGIONS.map(r => <SelectItem key={r} value={r}>{r}</SelectItem>)}
        </SelectContent>
      </Select>
      {hasActiveFilters(filters) && (
        <Button type="button" variant="ghost" onClick={() => onChange(EMPTY_ITINERARY_TRIP_FILTERS)}>
          <X /> Quitar filtros
        </Button>
      )}
    </div>
  );
}
