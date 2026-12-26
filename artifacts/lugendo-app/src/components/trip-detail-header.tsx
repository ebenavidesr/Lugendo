import { ChevronLeft, ChevronRight, FileUp, Map as MapIcon, MoreHorizontal, Pencil, Share2, X } from "lucide-react";
import { Link } from "wouter";
import type { TravelerTripDetail, TravelerTripClassification } from "@workspace/api-client-react";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EstadoBadge } from "@/components/estado-badge";
import { CoverScrim, DayProgress, TripCover } from "@/components/trip-scene";
import { currentDayNumber, daysUntil, formatTripRange, isTripUnderway, tripLength } from "@/lib/trip-dates";
import { travelerTripStatus } from "@/lib/trip-status";
import { cn } from "@/lib/utils";

const CLASSIFICATION_LABELS: Record<TravelerTripClassification, string> = {
  programado: "Programado",
  realizado: "Realizado",
  compartido: "Compartido",
};

const roundButton = "inline-flex items-center justify-center gap-2 h-11 min-w-11 rounded-full text-[15px] font-medium text-white bg-[rgba(30,21,56,0.55)] hover:bg-[rgba(30,21,56,0.75)] transition-colors";

interface TripDetailHeaderProps {
  trip: TravelerTripDetail;
  canEdit: boolean;
  isOwner: boolean;
  editMode: boolean;
  onEditClick: () => void;
  onOpenTravelers: () => void;
  onOpenMap: () => void;
  /** Solo para quien creó un viaje personal. */
  onUpdateFromDocument?: () => void;
  onClassificationChange: (classification: TravelerTripClassification) => void;
}

export function TripDetailHeader({
  trip, canEdit, isOwner, editMode, onEditClick, onOpenTravelers, onOpenMap, onUpdateFromDocument, onClassificationChange,
}: TripDetailHeaderProps) {
  const underway = isTripUnderway(trip);
  const day = currentDayNumber(trip.startDate);
  const total = tripLength(trip);
  const wait = daysUntil(trip.startDate);
  const status = travelerTripStatus(trip);
  const photo = (underway && trip.days.find(d => d.dayNumber === day)?.photoUrl) || trip.days.find(d => d.photoUrl)?.photoUrl;
  const travelers = trip.travelerCount ?? 1;

  const when = underway
    ? `Día ${day} de ${total}`
    : `${formatTripRange(trip.startDate, trip.endDate)}${wait > 0 && trip.status !== "cancelled" ? ` · ${wait === 1 ? "falta 1 día" : `faltan ${wait} días`}` : ""}`;

  return (
    <header className="on-indigo relative min-h-[250px] lg:min-h-[280px] flex flex-col justify-between text-white overflow-hidden" style={{ background: "var(--indigo)" }}>
      <div className="absolute inset-0"><TripCover photoUrl={photo} seed={trip.id} /></div>
      <CoverScrim />

      <div className="relative flex items-center justify-between gap-2 px-4 pt-4 lg:px-8 lg:pt-6">
        <Link href="/traveler" className={cn(roundButton, "pl-2.5 pr-4 gap-1")}>
          <ChevronLeft className="w-5 h-5" /> Viajes
        </Link>
        <div className="flex items-center gap-2">
          <button onClick={onOpenMap} className={cn(roundButton, "sm:px-4")} aria-label="Ver el mapa del viaje">
            <MapIcon className="w-5 h-5" /> <span className="hidden sm:inline">Mapa</span>
          </button>
          {canEdit && trip.isPersonal && (
            <button
              onClick={onEditClick}
              aria-pressed={editMode}
              aria-label={editMode ? "Terminar de editar" : "Editar el viaje"}
              className={cn(roundButton, "sm:px-4", editMode && "bg-white text-foreground hover:bg-white")}
            >
              {editMode ? <X className="w-5 h-5" /> : <Pencil className="w-5 h-5" />}
              <span className="hidden sm:inline">{editMode ? "Terminar" : "Editar"}</span>
            </button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className={roundButton} aria-label="Más opciones"><MoreHorizontal className="w-5 h-5" /></button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="rounded-[16px] p-1.5 min-w-[220px]">
              {onUpdateFromDocument && (
                <>
                  <DropdownMenuItem className="min-h-11 text-[16px] gap-2.5 rounded-[12px]" onSelect={onUpdateFromDocument}>
                    <FileUp className="w-4 h-4" /> Actualizar con un documento
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuLabel className="text-[14px] font-normal" style={{ color: "var(--text-sec)" }}>Guardar este viaje en</DropdownMenuLabel>
              <DropdownMenuRadioGroup value={trip.classification} onValueChange={v => onClassificationChange(v as TravelerTripClassification)}>
                {(Object.keys(CLASSIFICATION_LABELS) as TravelerTripClassification[]).map(key => (
                  <DropdownMenuRadioItem key={key} value={key} className="min-h-11 text-[16px] rounded-[12px]">
                    {CLASSIFICATION_LABELS[key]}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div className="relative px-4 pt-10 pb-5 lg:px-8 lg:pb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0 flex-1 basis-[280px] space-y-2">
          {(!underway || trip.status !== "scheduled") && <EstadoBadge tone={status.tone} label={status.label} />}
          <h1 className="text-[30px] leading-[36px] lg:text-[44px] lg:leading-[48px] font-medium tracking-[-0.02em] break-words">{trip.name}</h1>
          <div className="flex flex-wrap items-center gap-x-2 text-[17px]">
            <span>{when}</span>
            <span aria-hidden="true">·</span>
            <button onClick={onOpenTravelers} className="inline-flex items-center gap-0.5 min-h-11 -my-2 font-medium underline-offset-4 hover:underline">
              {travelers} {travelers === 1 ? "viajero" : "viajeros"} <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          {trip.agencyName && <p className="text-[15px]">{trip.agencyName}</p>}
          {underway && total > 1 && total <= 31 && <div className="max-w-md pt-1"><DayProgress current={day} total={total} /></div>}
        </div>
        {isOwner && (
          <button onClick={onOpenTravelers} className="inline-flex items-center gap-2 h-11 px-5 rounded-full bg-white text-foreground text-[16px] font-medium">
            <Share2 className="w-[18px] h-[18px]" /> Compartir viaje
          </button>
        )}
      </div>
    </header>
  );
}
