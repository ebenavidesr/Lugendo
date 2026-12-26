import { useEffect, useRef } from "react";
import type { TripDay } from "@workspace/api-client-react";
import { tripDayDate } from "@/lib/trip-dates";
import { cn } from "@/lib/utils";

interface TripDayStripProps {
  days: TripDay[];
  startDate: string;
  /** null = todos los días */
  selected: number | null;
  /** Número del día de hoy, si el viaje está en curso. */
  today: number | null;
  onSelect: (dayNumber: number | null) => void;
}

/** Calendario del viaje: un toque lleva a cada día. */
export function TripDayStrip({ days, startDate, selected, today, onSelect }: TripDayStripProps) {
  const listRef = useRef<HTMLDivElement>(null);

  // Mantiene a la vista el día elegido sin mover la página en vertical.
  useEffect(() => {
    const list = listRef.current;
    const el = list?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (list && el) list.scrollTo({ left: el.offsetLeft - list.clientWidth / 2 + el.clientWidth / 2, behavior: "smooth" });
  }, [selected, days.length]);

  const chip = "relative shrink-0 min-w-[52px] h-[60px] px-2 rounded-[18px] flex flex-col items-center justify-center transition-colors";
  const look = (on: boolean) => on ? "bg-[var(--indigo)] text-white" : "bg-card hover:bg-secondary";

  return (
    <div ref={listRef} role="group" aria-label="Días del viaje" className="relative flex gap-1.5 overflow-x-auto py-1 -mx-4 px-4 lg:mx-0 lg:px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <button aria-pressed={selected === null} onClick={() => onSelect(null)} className={cn(chip, "px-4 text-[15px] font-medium", look(selected === null))}>
        Todos
      </button>
      {days.map(day => {
        const date = tripDayDate(startDate, day.dayNumber);
        const on = selected === day.dayNumber;
        const isToday = today === day.dayNumber;
        return (
          <button
            key={day.id}
            aria-pressed={on}
            aria-label={`Día ${day.dayNumber}, ${date.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}${isToday ? ", hoy" : ""}`}
            onClick={() => onSelect(day.dayNumber)}
            className={cn(chip, look(on))}
          >
            <span className="text-[13px] leading-4" style={{ color: on ? "var(--indigo-sub)" : "var(--text-sec)" }}>
              {isToday ? "Hoy" : date.toLocaleDateString("es-ES", { weekday: "short" })}
            </span>
            <span className="text-[18px] leading-6 font-medium">{date.getDate()}</span>
            {isToday && !on && <span aria-hidden="true" className="absolute bottom-1 w-5 h-[3px] rounded-full" style={{ background: "var(--terra)" }} />}
          </button>
        );
      })}
    </div>
  );
}
