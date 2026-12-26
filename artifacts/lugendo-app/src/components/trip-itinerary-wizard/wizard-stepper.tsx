import { Check } from "lucide-react";
import { LugendoCompass } from "@/components/logo";

// Shared between trip-wizard.tsx and traveler-trip-wizard.tsx — see task #142.

export function WizardStepper({
  labels,
  current,
  collapseFrom,
  collapseLabel,
}: {
  labels: string[];
  current: number;
  /** When set and `current <= collapseFrom`, only the first `collapseFrom` steps render, with the last visible one relabeled to `collapseLabel`. Mirrors the traveler wizard's join/photo flows, which collapse the 4-step display to 2. */
  collapseFrom?: number;
  collapseLabel?: string;
}) {
  const collapsed = collapseFrom != null && current <= collapseFrom;
  const visibleCount = collapsed ? collapseFrom! : labels.length;

  return (
    <ol aria-label="Pasos" className="flex items-start mb-7">
      {labels.slice(0, visibleCount).map((label, i) => {
        const num = i + 1;
        const done = num < current;
        const active = num === current;
        const displayLabel = collapsed && num === collapseFrom ? (collapseLabel ?? label) : label;
        return (
          <li key={i} aria-current={active ? "step" : undefined} className="relative flex-1 min-w-0 flex flex-col items-center gap-1.5 px-1 text-center">
            {num < visibleCount && (
              <span aria-hidden="true" className="absolute top-[15px] left-[calc(50%+22px)] right-[calc(-50%+22px)] border-t-[3px]"
                style={{ borderColor: done ? "var(--indigo)" : "var(--terra)", borderTopStyle: done ? "solid" : "dotted" }} />
            )}
            {active ? <LugendoCompass size={32} variant="light" /> : (
              <span className="w-8 h-8 rounded-full flex items-center justify-center text-[15px] font-medium"
                style={done ? { background: "var(--indigo)", color: "#fff" } : { border: "2px dotted var(--terra)" }}>
                {done ? <Check className="w-4 h-4" aria-hidden="true" /> : num}
              </span>
            )}
            <span className={`text-[14px] leading-[18px] ${active ? "font-medium" : "text-muted-foreground hidden sm:block"}`}>
              {displayLabel}{done && <span className="sr-only"> (hecho)</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
