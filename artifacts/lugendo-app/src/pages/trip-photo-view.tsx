import { useParams, useLocation } from "wouter";
import { useGetTripPhoto, useUseTripPhotoAsTemplate, getGetTripPhotoQueryKey, AuthUserRole } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { useToast } from "@/hooks/use-toast";
import { LugendoCompass } from "@/components/logo";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { getApiErrorMessage } from "@/lib/utils";
import { MapPin, Hotel, Sparkles, Calendar } from "lucide-react";

export default function TripPhotoView() {
  const { code } = useParams<{ code: string }>();
  const [, navigate] = useLocation();
  const { user } = useAuth();
  const { toast } = useToast();

  const { data, isLoading, isError } = useGetTripPhoto(code ?? "", {
    query: { queryKey: getGetTripPhotoQueryKey(code ?? ""), enabled: !!code },
  });
  const useAsTemplate = useUseTripPhotoAsTemplate();

  const handleUseAsTemplate = () => {
    if (!code) return;
    useAsTemplate.mutate({ code }, {
      onSuccess: (res) => {
        toast({ title: "¡Viaje creado!", description: "Ya puedes editarlo a tu gusto." });
        navigate(`/traveler/trips/${res.tripId}`);
      },
      onError: (err) => {
        toast({ variant: "destructive", title: getApiErrorMessage(err, "No se pudo usar esta foto como plantilla") });
      },
    });
  };

  if (isLoading) {
    return <div className="min-h-screen flex items-center justify-center" style={{ background: "var(--arena)" }}>Cargando…</div>;
  }

  if (isError || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: "var(--arena)" }}>
        <Card className="max-w-md w-full">
          <CardContent className="pt-6 text-center">
            <p className="text-[15px]" style={{ color: "var(--noche)" }}>Esta foto de viaje ya no está disponible.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const { snapshot } = data;

  return (
    <div className="min-h-screen font-sans" style={{ background: "var(--arena)" }}>
      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="flex flex-col items-center mb-8">
          <LugendoCompass size={48} variant="light" className="mb-3" />
          <div className="text-[13px] st" style={{ color: "var(--text-ter)" }}>Foto de viaje compartida</div>
        </div>

        <Card className="shadow-xl border-border/50 mb-6">
          <CardHeader>
            <h1 className="text-2xl font-display" style={{ color: "var(--noche)" }}>{snapshot.tripName}</h1>
            <div className="flex items-center gap-2 text-[15px] text-muted-foreground">
              <Calendar className="w-4 h-4" />
              {snapshot.startDate}{snapshot.endDate ? ` — ${snapshot.endDate}` : ""}
            </div>
            {snapshot.description && (
              <p className="text-[16px] pt-2" style={{ color: "var(--noche)" }}>{snapshot.description}</p>
            )}
          </CardHeader>
        </Card>

        <div className="space-y-4">
          {snapshot.days.map((day) => (
            <Card key={day.dayNumber} className="border-border/50">
              <CardContent className="pt-5">
                <div className="flex items-center gap-2 mb-3">
                  <div
                    className="w-7 h-11 rounded-full flex items-center justify-center text-[15px] font-medium flex-shrink-0"
                    style={{ background: "var(--duna)", color: "var(--noche)" }}
                  >
                    {day.dayNumber}
                  </div>
                  {(day.cityFrom || day.cityTo) && (
                    <div className="flex items-center gap-1 text-[15px]" style={{ color: "var(--noche)" }}>
                      <MapPin className="w-3.5 h-3.5" style={{ color: "var(--terra)" }} />
                      {day.cityFrom && day.cityTo && day.cityFrom !== day.cityTo
                        ? `${day.cityFrom} → ${day.cityTo}`
                        : (day.cityTo ?? day.cityFrom)}
                    </div>
                  )}
                </div>

                {day.hotels.map((h, i) => (
                  <div key={i} className="flex items-start gap-2 text-[15px] mb-1.5" style={{ color: "var(--noche)" }}>
                    <Hotel className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" style={{ color: "var(--ocre)" }} />
                    <span>{h.name}{h.address ? ` — ${h.address}` : ""}</span>
                  </div>
                ))}

                {day.activities.map((a, i) => (
                  <div key={i} className="flex items-start gap-2 text-[15px]" style={{ color: "var(--noche)" }}>
                    <Sparkles className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" style={{ color: "var(--indigo)" }} />
                    <span>
                      {a.startTime ? `${a.startTime} · ` : ""}{a.name}
                      {a.description ? ` — ${a.description}` : ""}
                    </span>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>

        <Card className="mt-6 border-border/50" style={{ background: "var(--terra-light)" }}>
          <CardContent className="pt-6 text-center space-y-3">
            <p className="text-[16px]" style={{ color: "var(--noche)" }}>
              ¿Te inspira este viaje? Úsalo como plantilla para crear el tuyo, totalmente editable.
            </p>
            {user && user.role === AuthUserRole.traveler ? (
              <Button onClick={handleUseAsTemplate} disabled={useAsTemplate.isPending} data-testid="button-use-as-template">
                {useAsTemplate.isPending ? "Creando…" : "Usar como plantilla"}
              </Button>
            ) : (
              <div className="flex flex-col sm:flex-row gap-2 justify-center">
                <Button onClick={() => navigate(`/register?photoCode=${encodeURIComponent(code ?? "")}`)}>
                  Crear mi cuenta y usarla
                </Button>
                <Button variant="outline" onClick={() => navigate(`/login?photoCode=${encodeURIComponent(code ?? "")}`)}>
                  Ya tengo cuenta
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
