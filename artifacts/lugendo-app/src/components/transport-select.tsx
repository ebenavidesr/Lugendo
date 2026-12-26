import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Bike, Bus, Car, CarTaxiFront, Footprints, Motorbike, Plane, Ship, TrainFront } from "lucide-react";

export const TRANSPORT_OPTIONS = [
  { value: "plane",      label: "Avión",                icon: Plane },
  { value: "ship",       label: "Barco",                icon: Ship },
  { value: "ferry",      label: "Ferry",                icon: Ship },
  { value: "train",      label: "Tren",                 icon: TrainFront },
  { value: "self_drive", label: "Coche self-drive",     icon: Car },
  { value: "car_driver", label: "Coche con conductor",  icon: CarTaxiFront },
  { value: "bus",        label: "Autobús",              icon: Bus },
  { value: "motorcycle", label: "Moto",                 icon: Motorbike },
  { value: "bicycle",    label: "Bici",                 icon: Bike },
  { value: "walking",    label: "A pie",                icon: Footprints },
] as const;

export type TransportValue = typeof TRANSPORT_OPTIONS[number]["value"];

export function getTransportOption(value: string | null | undefined) {
  return TRANSPORT_OPTIONS.find(o => o.value === value) ?? null;
}

export function TransportLabel({ value }: { value: string | null | undefined }) {
  const opt = getTransportOption(value);
  if (!opt) return <span className="text-muted-foreground">—</span>;
  return <span className="inline-flex items-center gap-1.5"><opt.icon aria-hidden="true" className="w-4 h-4 shrink-0" />{opt.label}</span>;
}

interface TransportSelectProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export function TransportSelect({ value, onChange, placeholder = "Seleccionar transporte", className }: TransportSelectProps) {
  return (
    <Select value={value || "none"} onValueChange={v => onChange(v === "none" ? "" : v)}>
      <SelectTrigger className={className}>
        <SelectValue placeholder={placeholder}>
          {value && value !== "none" ? (() => {
            const opt = getTransportOption(value);
            return opt ? <span className="inline-flex items-center gap-1.5"><opt.icon aria-hidden="true" className="w-4 h-4 shrink-0" />{opt.label}</span> : <span>{value}</span>;
          })() : <span className="text-muted-foreground">{placeholder}</span>}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">
          <span className="text-muted-foreground">Sin transporte</span>
        </SelectItem>
        {TRANSPORT_OPTIONS.map(opt => (
          <SelectItem key={opt.value} value={opt.value}>
            <span className="flex items-center gap-2">
              <opt.icon aria-hidden="true" className="w-4 h-4" />
              <span>{opt.label}</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
