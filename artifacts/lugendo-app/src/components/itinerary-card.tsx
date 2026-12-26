import { Link } from "wouter";
import { TripCover } from "@/components/trip-scene";

interface ItineraryCardProps {
  itinerary: {
    id: number;
    name: string;
    numDays: number;
    countries: string[];
    region?: string | null;
    priceFrom?: number | null;
    coverPhotoUrl?: string | null;
  };
  /** Se omite en el propio perfil de la agencia. */
  agency?: { name: string; slug: string };
  onContact: () => void;
}

/** Itinerario publicado por una agencia, en Explorar y en el perfil de la agencia. */
export function ItineraryCard({ itinerary: it, agency, onContact }: ItineraryCardProps) {
  const place = it.countries.join(", ") || it.region;
  return (
    <article className="relative rounded-[22px] bg-card overflow-hidden flex flex-col">
      <div className="h-40"><TripCover photoUrl={it.coverPhotoUrl} seed={it.id} /></div>
      <div className="p-4 flex flex-col flex-1">
        <h3 className="text-[17px] leading-[22px] font-medium">
          <Link href={`/itinerarios/${it.id}`} className="after:absolute after:inset-0 after:content-['']">{it.name}</Link>
        </h3>
        <p className="text-[15px] leading-5 mt-1" style={{ color: "var(--text-sec)" }}>
          {[place, `${it.numDays} ${it.numDays === 1 ? "día" : "días"}`].filter(Boolean).join(" · ")}
        </p>
        <p className="text-[15px] leading-5" style={{ color: "var(--text-sec)" }}>
          {it.priceFrom != null
            ? <>Desde <span className="font-medium" style={{ color: "var(--noche)" }}>{it.priceFrom.toLocaleString("es-ES")} €</span> por persona</>
            : "Precio a consultar"}
        </p>
        {agency && (
          <Link href={`/${agency.slug}`} className="relative z-10 self-start inline-flex items-center min-h-11 text-[15px] font-medium underline underline-offset-4 decoration-[var(--lg-border)]">
            {agency.name}
          </Link>
        )}
        <button onClick={onContact} aria-label={`Consultar sobre ${it.name}`} className="relative z-10 mt-auto min-h-11 rounded-full bg-secondary text-[16px] font-medium">
          Consultar
        </button>
      </div>
    </article>
  );
}
