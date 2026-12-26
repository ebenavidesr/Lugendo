import { useState } from "react";
import { useLocation } from "wouter";
import { useSearchItineraries, TripType } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { TravelerLayout } from "@/components/layout/traveler-layout";
import { ItineraryCard } from "@/components/itinerary-card";
import { ItineraryFilterBar } from "@/components/itinerary-filter-bar";
import { Button } from "@/components/ui/button";
import { ContactAgencyDialog } from "@/components/contact-agency-dialog";
import { LugendoCompass } from "@/components/logo";

export default function SearchPage() {
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const [destination, setDestination] = useState("");
  const [tripTypes, setTripTypes] = useState<TripType[]>([]);
  const [maxBudget, setMaxBudget] = useState("");
  const [contactTarget, setContactTarget] = useState<{ agencyId: number; agencyName: string; itineraryId: number; itineraryName: string } | null>(null);

  const openContact = (target: { agencyId: number; agencyName: string; itineraryId: number; itineraryName: string }) => {
    if (!user) { navigate("/login"); return; }
    setContactTarget(target);
  };

  const { data: results, isLoading, isError, refetch } = useSearchItineraries({
    ...(destination.trim() ? { destination: destination.trim() } : {}),
    ...(tripTypes.length ? { tripTypes } : {}),
    ...(maxBudget ? { maxBudget: parseInt(maxBudget) } : {}),
  });

  return (
    <TravelerLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-[34px] leading-[41px] font-medium tracking-[-0.02em]">Explorar</h1>
          <p className="text-[17px] leading-6 mt-1" style={{ color: "var(--text-sec)" }}>Viajes publicados por agencias en Lugendo.</p>
        </div>

        <ItineraryFilterBar
          destination={destination}
          onDestinationChange={setDestination}
          maxBudget={maxBudget}
          onMaxBudgetChange={setMaxBudget}
          tripTypes={tripTypes}
          onTripTypesChange={setTripTypes}
        />

        {isLoading ? (
          <div role="status" aria-label="Buscando viajes" className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[0, 1, 2].map(i => <div key={i} className="h-72 rounded-[22px] bg-card animate-pulse" />)}
          </div>
        ) : isError ? (
          <div className="rounded-[22px] bg-card p-8 text-center space-y-4">
            <p className="text-[17px]">No hemos podido cargar los viajes. Comprueba tu conexión.</p>
            <Button className="min-h-11 text-[16px]" onClick={() => void refetch()}>Volver a intentarlo</Button>
          </div>
        ) : !results?.length ? (
          <div className="rounded-[22px] bg-card px-6 py-12 flex flex-col items-center text-center gap-3">
            <LugendoCompass size={56} variant="light" />
            <h2 className="text-[20px] leading-[25px] font-medium">Ningún viaje coincide</h2>
            <p className="text-[16px]" style={{ color: "var(--text-sec)" }}>Prueba con otro destino, sube el presupuesto o quita algún tipo de viaje.</p>
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {results.map(it => (
              <ItineraryCard
                key={it.id}
                itinerary={it}
                agency={it.agency}
                onContact={() => openContact({ agencyId: it.agency.id, agencyName: it.agency.name, itineraryId: it.id, itineraryName: it.name })}
              />
            ))}
          </div>
        )}
      </div>

      {contactTarget && (
        <ContactAgencyDialog
          agencyId={contactTarget.agencyId}
          agencyName={contactTarget.agencyName}
          itineraryId={contactTarget.itineraryId}
          itineraryName={contactTarget.itineraryName}
          onClose={() => setContactTarget(null)}
        />
      )}
    </TravelerLayout>
  );
}
