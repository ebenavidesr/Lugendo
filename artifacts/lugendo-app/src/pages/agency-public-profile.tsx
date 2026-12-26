import { useMemo, useState } from "react";
import { useParams, useLocation, Link } from "wouter";
import { useGetPublicAgencyProfile, TripType } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { LugendoCompass } from "@/components/logo";
import { LoadingScreen } from "@/components/loading-screen";
import { TravelerLayout } from "@/components/layout/traveler-layout";
import { ItineraryCard } from "@/components/itinerary-card";
import { Button } from "@/components/ui/button";
import { ContactAgencyDialog } from "@/components/contact-agency-dialog";
import { AgencyPhotoCarousel } from "@/components/agency-photo-carousel";
import { ItineraryFilterBar } from "@/components/itinerary-filter-bar";
import { ChevronLeft, Mail } from "lucide-react";

export default function AgencyPublicProfile() {
  const { slug } = useParams<{ slug: string }>();
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const { data: profile, isLoading, isError } = useGetPublicAgencyProfile(slug ?? "");
  const [contactTarget, setContactTarget] = useState<{ itineraryId?: number; itineraryName?: string } | null>(null);
  const [destination, setDestination] = useState("");
  const [tripTypes, setTripTypes] = useState<TripType[]>([]);
  const [maxBudget, setMaxBudget] = useState("");

  const filteredItineraries = useMemo(() => {
    if (!profile) return [];
    const q = destination.trim().toLowerCase();
    const budget = maxBudget ? parseInt(maxBudget) : null;
    return profile.itineraries.filter(it => {
      if (q) {
        const matchesDestination = it.countries.some(c => c.toLowerCase().includes(q)) || (it.region?.toLowerCase().includes(q) ?? false);
        if (!matchesDestination) return false;
      }
      if (tripTypes.length > 0 && !it.tripTypes.some(t => tripTypes.includes(t))) return false;
      if (budget != null && (it.priceFrom == null || it.priceFrom > budget)) return false;
      return true;
    });
  }, [profile, destination, tripTypes, maxBudget]);

  const openContact = (target?: { itineraryId?: number; itineraryName?: string }) => {
    if (!user) { navigate("/login"); return; }
    setContactTarget(target ?? {});
  };

  const goBack = () => {
    // Vuelve a la página real desde la que se navegó aquí (normalmente /buscar o el
    // detalle de un itinerario) usando el historial del navegador, en vez de un destino
    // fijo — funciona sea cual sea la página de origen.
    if (window.history.length > 1) window.history.back();
    else navigate("/buscar");
  };

  if (isLoading) return <LoadingScreen />;

  if (isError || !profile) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center bg-background font-sans">
        <LugendoCompass size={64} variant="light" />
        <h1 className="text-[24px] leading-[30px] font-medium">Esta página no existe</h1>
        <p className="text-[17px]" style={{ color: "var(--text-sec)" }}>O la agencia todavía no la ha publicado.</p>
        <Button asChild size="lg"><Link href="/buscar">Explorar viajes</Link></Button>
      </div>
    );
  }

  return (
    <TravelerLayout>
      <div className="space-y-6">
        <button onClick={goBack} className="inline-flex items-center gap-1 min-h-11 -ml-1 text-[16px] font-medium text-primary">
          <ChevronLeft className="w-5 h-5" /> Volver
        </button>

        {/* El color de la agencia identifica su página, pero no se usa detrás de texto: no garantiza contraste. */}
        <div className="bg-card rounded-[28px] overflow-hidden">
          <div aria-hidden="true" className="h-2" style={{ background: profile.primaryColor || "var(--terra-marca)" }} />
          <div className="p-6">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 rounded-[18px] bg-white border border-border flex items-center justify-center overflow-hidden shrink-0">
              {profile.logoUrl
                ? <img src={profile.logoUrl} alt="" className="w-full h-full object-contain p-2" />
                : <LugendoCompass size={40} variant="light" />}
            </div>
            <h1 className="text-[28px] leading-[34px] font-medium tracking-[-0.02em] min-w-0 break-words">{profile.name}</h1>
          </div>
          {profile.description && (
            // El contenido se sanitiza en el backend (sanitizeNoteHtml, solo etiquetas permitidas) antes de guardarse.
            <div
              className="text-[17px] leading-[25px] mt-5 [&_ul]:list-disc [&_ul]:pl-5 [&_strong]:font-semibold [&_b]:font-semibold"
              dangerouslySetInnerHTML={{ __html: profile.description }}
            />
          )}
          <Button size="lg" onClick={() => openContact()} className="mt-5"><Mail /> Escribir a la agencia</Button>
          </div>
        </div>

        <AgencyPhotoCarousel photoUrls={profile.photoUrls} agencyName={profile.name} />

        <h2 className="text-[20px] leading-[25px] font-medium">Viajes publicados</h2>

        {profile.itineraries.length === 0 ? (
          <p className="rounded-[22px] bg-card px-6 py-10 text-center text-[17px]" style={{ color: "var(--text-sec)" }}>Esta agencia todavía no ha publicado ningún viaje.</p>
        ) : (
          <>
            <ItineraryFilterBar
              destination={destination}
              onDestinationChange={setDestination}
              maxBudget={maxBudget}
              onMaxBudgetChange={setMaxBudget}
              tripTypes={tripTypes}
              onTripTypesChange={setTripTypes}
            />
            {filteredItineraries.length === 0 ? (
              <p className="rounded-[22px] bg-card px-6 py-10 text-center text-[17px]" style={{ color: "var(--text-sec)" }}>
                Ningún viaje coincide. Prueba con otro destino o quita algún filtro.
              </p>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredItineraries.map(it => (
                  <ItineraryCard key={it.id} itinerary={it} onContact={() => openContact({ itineraryId: it.id, itineraryName: it.name })} />
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {contactTarget && (
        <ContactAgencyDialog
          agencyId={profile.id}
          agencyName={profile.name}
          itineraryId={contactTarget.itineraryId}
          itineraryName={contactTarget.itineraryName}
          onClose={() => setContactTarget(null)}
        />
      )}
    </TravelerLayout>
  );
}
