import { useState } from "react";
import { useGetMyProfile, useGetMyTravelProfile, useUpdateMyTravelProfile } from "@workspace/api-client-react";
import { Globe, Luggage, Calendar, LogOut, Users, ChevronDown } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { StatCard } from "@/components/stat-card";
import { MyCountriesSection } from "@/components/my-countries-section";
import { MyCountriesMap } from "@/components/my-countries-map";
import { TravelerAvatarEditor } from "@/components/traveler-avatar-editor";
import { TravelerTagSelector } from "@/components/traveler-tag-selector";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { useLogoutAndExit } from "@/hooks/use-logout-and-exit";
import { cn } from "@/lib/utils";

function avatarColor(name: string): string {
  const colors = [
    "#A65A20", "#3D2F6B", "#8B4420", "#2E7D5A",
    "#7A4A8B", "#1F5E7A", "#7A3A2E", "#4A7A3A",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map(w => w[0].toUpperCase())
    .join("");
}

function fmtDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("es-ES", { month: "long", year: "numeric" });
}

function VisibilityRow({
  label, description, checked, onChange,
}: {
  label: string; description: string; checked: boolean; onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5">
      <div>
        <p className="text-[15px] font-medium" style={{ color: "var(--noche)" }}>{label}</p>
        <p className="text-[13px] text-muted-foreground mt-0.5">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

function ShareableProfileSection() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const { data: travelProfile, isLoading } = useGetMyTravelProfile();
  const updateProfile = useUpdateMyTravelProfile({
    mutation: { onSuccess: () => qc.invalidateQueries({ queryKey: ["/api/me/travel-profile"] }) },
  });

  if (isLoading || !travelProfile) {
    return <div className="h-14 bg-card rounded-[22px] animate-pulse" />;
  }

  const patch = (data: Parameters<typeof updateProfile.mutate>[0]["data"]) => {
    updateProfile.mutate({ data });
  };

  const activeCount = [
    travelProfile.showVisitedCountries, travelProfile.showWantedCountries,
    travelProfile.showTags, travelProfile.agencyTagsConsent,
  ].filter(Boolean).length;

  return (
    <div className="bg-card rounded-[22px] overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between gap-2 p-4 text-left"
      >
        <span className="flex items-center gap-2">
          <Users className="w-4 h-4 text-muted-foreground" />
          <span className="text-[16px] font-medium" style={{ color: "var(--noche)" }}>Perfil compartible</span>
        </span>
        <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
          {activeCount > 0 ? `${activeCount} de 4 activados` : "Todo desactivado"}
          <ChevronDown className={cn("w-4 h-4 transition-transform", open && "rotate-180")} />
        </span>
      </button>

      {open && (
        <div className="px-4 pb-4 space-y-1">
          <p className="text-[15px] text-muted-foreground pb-2">
            Solo lo ven tus compañeros de viaje. Todo empieza desactivado — actívalo bloque a bloque.
          </p>

          <div className="divide-y divide-border">
            <VisibilityRow
              label="Países visitados"
              description="Tu lista de países visitados, visible para tus compañeros"
              checked={travelProfile.showVisitedCountries}
              onChange={v => patch({ showVisitedCountries: v })}
            />
            <VisibilityRow
              label="Países que quiero visitar"
              description="Tu lista de países objetivo, visible para tus compañeros"
              checked={travelProfile.showWantedCountries}
              onChange={v => patch({ showWantedCountries: v })}
            />
            <VisibilityRow
              label="Etiquetas de tipo de viajero"
              description="Tu estilo de viaje e intereses, visibles para tus compañeros"
              checked={travelProfile.showTags}
              onChange={v => patch({ showTags: v })}
            />
            <VisibilityRow
              label="Compartir etiquetas con mi agencia"
              description="Permite que el equipo de tu agencia vea tus etiquetas individuales"
              checked={travelProfile.agencyTagsConsent}
              onChange={v => patch({ agencyTagsConsent: v })}
            />
          </div>

          <div className="pt-3">
            <TravelerTagSelector />
          </div>
        </div>
      )}
    </div>
  );
}

export default function TravelerProfile() {
  const { data: profile, isLoading } = useGetMyProfile();
  const exit = useLogoutAndExit();
  const { data: travelProfile } = useGetMyTravelProfile();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <div className="h-40 bg-card rounded-[28px] animate-pulse" />
        <div className="h-24 bg-card rounded-[22px] animate-pulse" />
        <div className="h-32 bg-card rounded-[22px] animate-pulse" />
      </div>
    );
  }

  if (!profile) return null;

  const bg = avatarColor(profile.name);
  const ini = initials(profile.name);

  return (
    <div className="max-w-[720px] space-y-5">
      <h1 className="text-[34px] leading-[41px] font-medium tracking-[-0.02em]">Perfil</h1>

      {/* Avatar + name */}
      <div className="bg-card rounded-[28px] p-6 flex flex-col items-center gap-3 text-center">
        <TravelerAvatarEditor
          avatarUrl={travelProfile?.avatarUrl ?? null}
          name={profile.name}
          initials={ini}
          avatarColor={bg}
        />
        <div>
          <h2 className="text-[24px] leading-[30px] font-medium">{profile.name}</h2>
          <p className="text-[15px] text-muted-foreground mt-0.5">{profile.email}</p>
        </div>
        <div className="flex items-center gap-1 text-[15px] text-muted-foreground">
          <Calendar className="w-3.5 h-3.5" />
          <span>Viajero desde {fmtDate(profile.createdAt)}</span>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3">
        <StatCard
          icon={Luggage}
          label="Viajes"
          value={profile.tripCount}
        />
        <StatCard
          icon={Globe}
          label="Países"
          value={profile.countriesVisited.length}
        />
      </div>

      {/* Perfil compartible: etiquetas, foto y privacidad (#155) */}
      <ShareableProfileSection />

      {/* Mis países */}
      <MyCountriesSection />

      {/* Mapa de mis países */}
      <div className="space-y-2">
        <h2 className="text-[20px] leading-[25px] font-medium" style={{ color: "var(--noche)" }}>Mapa de mis países</h2>
        <MyCountriesMap />
      </div>

      {/* En escritorio ya está en la barra lateral */}
      <Button variant="secondary" size="lg" className="w-full lg:hidden" onClick={exit} data-testid="button-profile-logout">
        <LogOut /> Cerrar sesión
      </Button>
    </div>
  );
}
