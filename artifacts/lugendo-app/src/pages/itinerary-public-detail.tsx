import { useState } from "react";
import { useParams, Link, useLocation } from "wouter";
import { useGetPublicItinerary, getGetPublicItineraryQueryKey, PublicItineraryDay } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { LugendoCompass } from "@/components/logo";
import { TravelerLayout } from "@/components/layout/traveler-layout";
import { LoadingScreen } from "@/components/loading-screen";
import { Button } from "@/components/ui/button";
import { CoverScrim, TripCover } from "@/components/trip-scene";
import { ContactAgencyDialog } from "@/components/contact-agency-dialog";
import { TransitNightBadge } from "@/components/day-hotel-panel";
import { getTransportOption } from "@/components/transport-select";
import { ChevronDown, ChevronLeft, Hotel, Mail } from "lucide-react";

function dayTitle(day: PublicItineraryDay): string {
  if (day.cityFrom && day.cityTo) return `${day.cityFrom} → ${day.cityTo}`;
  return day.cityTo ?? day.cityFrom ?? `Día ${day.dayNumber}`;
}

function DayCard({ day, expanded, onToggle }: { day: PublicItineraryDay; expanded: boolean; onToggle: () => void }) {
  const hotel = day.hotels[0] ?? null;
  const transportOpt = getTransportOption(day.transport);

  return (
    <section className="rounded-[22px] bg-card overflow-hidden">
      <h3 className="m-0">
        <button onClick={onToggle} aria-expanded={expanded} className="w-full flex items-center gap-3.5 min-h-[64px] px-4 sm:px-5 py-3 text-left">
          <span className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-[16px] text-white" style={{ background: "var(--indigo)" }}>{day.dayNumber}</span>
          <span className="flex-1 min-w-0">
            <span className="block text-[17px] leading-[22px]">{dayTitle(day)}</span>
            {transportOpt && (
              <span className="block text-[15px] leading-5 font-sans font-normal tracking-normal" style={{ color: "var(--text-sec)" }}>
                <transportOpt.icon aria-hidden="true" className="inline w-4 h-4 align-[-3px]" /> {transportOpt.label}
              </span>
            )}
          </span>
          <ChevronDown className={`w-5 h-5 shrink-0 transition-transform ${expanded ? "rotate-180" : ""}`} style={{ color: "var(--text-sec)" }} />
        </button>
      </h3>
      {expanded && (
        <div className="px-4 sm:px-5 pb-5 flex flex-col sm:flex-row gap-4">
          {day.photoUrl && <img src={day.photoUrl} alt="" className="w-full sm:w-[150px] aspect-square max-h-[220px] object-cover rounded-[18px] shrink-0" />}
          <div className="flex-1 min-w-0 space-y-3 text-[16px] leading-[23px]">
            {day.description && <p className="whitespace-pre-line">{day.description}</p>}
            {day.activities.length > 0 && (
              <ul className="list-none m-0 p-0 divide-y divide-border">
                {day.activities.map((activity, idx) => (
                  <li key={idx} className="flex items-start gap-3 py-2.5">
                    {activity.startTime && <span className="shrink-0 w-12 tabular-nums" style={{ color: "var(--text-sec)" }}>{activity.startTime.slice(0, 5)}</span>}
                    <div className="min-w-0">
                      <p className="font-medium">{activity.activityName}</p>
                      {activity.notes && <p className="text-[15px] leading-5" style={{ color: "var(--text-sec)" }}>{activity.notes}</p>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
            {day.isTransitNight ? <TransitNightBadge /> : hotel && (
              <p className="flex items-center gap-2">
                <Hotel className="w-5 h-5 shrink-0" strokeWidth={1.7} style={{ color: "var(--text-sec)" }} />
                <span><span className="font-medium">{hotel.hotelName}</span>{hotel.hotelCity && ` · ${hotel.hotelCity}`}</span>
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export default function ItineraryPublicDetail() {
  const { id } = useParams<{ id: string }>();
  const itineraryId = parseInt(id ?? "0");
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const { data: itinerary, isLoading, isError } = useGetPublicItinerary(itineraryId, {
    query: { queryKey: getGetPublicItineraryQueryKey(itineraryId), enabled: !!itineraryId },
  });
  // Todos los días vienen desplegados por defecto — se rastrea qué días se han
  // colapsado explícitamente, en vez de cuáles están expandidos.
  const [collapsedDays, setCollapsedDays] = useState<Set<number>>(new Set());
  const [contactOpen, setContactOpen] = useState(false);

  const toggleDay = (dayNumber: number) => {
    setCollapsedDays(prev => {
      const next = new Set(prev);
      if (next.has(dayNumber)) next.delete(dayNumber); else next.add(dayNumber);
      return next;
    });
  };

  const openContact = () => {
    if (!user) { navigate("/login"); return; }
    setContactOpen(true);
  };

  if (isLoading) return <LoadingScreen />;

  if (isError || !itinerary) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center bg-background font-sans">
        <LugendoCompass size={64} variant="light" />
        <h1 className="text-[24px] leading-[30px] font-medium">Este viaje ya no está publicado</h1>
        <Button asChild size="lg"><Link href="/buscar">Explorar viajes</Link></Button>
      </div>
    );
  }

  return (
    <TravelerLayout>
      <div className="space-y-5">
        <Link href="/buscar" className="inline-flex items-center gap-1 min-h-11 -ml-1 text-[16px] font-medium text-primary">
          <ChevronLeft className="w-5 h-5" /> Explorar
        </Link>

        <div className="relative rounded-[28px] overflow-hidden min-h-[260px] flex items-end text-white" style={{ background: "var(--indigo)" }}>
          <div className="absolute inset-0"><TripCover photoUrl={itinerary.days.find(d => d.photoUrl)?.photoUrl} seed={itinerary.id} /></div>
          <CoverScrim />
          <div className="relative p-6 pt-24">
            <h1 className="text-[30px] leading-[36px] lg:text-[40px] lg:leading-[46px] font-medium tracking-[-0.02em]">{itinerary.name}</h1>
            <p className="text-[17px] mt-1">
              {[itinerary.countries.join(", "), `${itinerary.numDays} ${itinerary.numDays === 1 ? "día" : "días"}`].filter(Boolean).join(" · ")}
            </p>
          </div>
        </div>

        <div className="rounded-[22px] bg-card p-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-[15px]" style={{ color: "var(--text-sec)" }}>Lo organiza</p>
            <Link href={`/${itinerary.agency.slug}`} className="inline-flex items-center gap-1 min-h-11 -my-1.5 text-[17px] font-medium underline underline-offset-4 decoration-[var(--lg-border)]">
              {itinerary.agency.name}
            </Link>
          </div>
          <Button size="lg" onClick={openContact}><Mail /> Consultar</Button>
        </div>

        {itinerary.description && (
          <div className="bg-card rounded-[22px] p-5">
            <p className="text-[17px] leading-[25px] whitespace-pre-line">{itinerary.description}</p>
          </div>
        )}

        <h2 className="text-[20px] leading-[25px] font-medium">Día a día</h2>
        <div className="space-y-3">
          {itinerary.days.map(day => (
            <DayCard key={day.id} day={day} expanded={!collapsedDays.has(day.dayNumber)} onToggle={() => toggleDay(day.dayNumber)} />
          ))}
        </div>
      </div>

      {contactOpen && (
        <ContactAgencyDialog
          agencyId={itinerary.agency.id}
          agencyName={itinerary.agency.name}
          itineraryId={itinerary.id}
          itineraryName={itinerary.name}
          onClose={() => setContactOpen(false)}
        />
      )}
    </TravelerLayout>
  );
}
