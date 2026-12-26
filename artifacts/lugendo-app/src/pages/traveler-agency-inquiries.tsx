import { Link } from "wouter";
import { useListMyAgencyInquiries } from "@workspace/api-client-react";
import { LugendoCompass } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { EstadoBadge } from "@/components/estado-badge";

export default function TravelerAgencyInquiries() {
  const { data: inquiries, isLoading, isError, refetch } = useListMyAgencyInquiries();

  return (
    <div className="max-w-[720px] space-y-6">
      <div>
        <h1 className="text-[34px] leading-[41px] font-medium tracking-[-0.02em]">Consultas</h1>
        <p className="text-[17px] leading-6 mt-1" style={{ color: "var(--text-sec)" }}>Lo que has preguntado a las agencias. Te responden por email.</p>
      </div>

      {isLoading ? (
        <div role="status" aria-label="Cargando tus consultas" className="space-y-3">
          <div className="h-28 rounded-[22px] bg-card animate-pulse" />
          <div className="h-28 rounded-[22px] bg-card animate-pulse" />
        </div>
      ) : isError ? (
        <div className="rounded-[22px] bg-card p-8 text-center space-y-4">
          <p className="text-[17px]">No hemos podido cargar tus consultas. Comprueba tu conexión.</p>
          <Button className="min-h-11 text-[16px]" onClick={() => void refetch()}>Volver a intentarlo</Button>
        </div>
      ) : !inquiries?.length ? (
        <div className="rounded-[28px] bg-card px-6 py-12 flex flex-col items-center text-center gap-3">
          <LugendoCompass size={56} variant="light" />
          <h2 className="text-[20px] leading-[25px] font-medium">Todavía no has preguntado nada</h2>
          <p className="text-[16px]" style={{ color: "var(--text-sec)" }}>Busca un viaje que te guste y escribe a la agencia que lo organiza.</p>
          <Button asChild size="lg" className="mt-2"><Link href="/buscar">Explorar viajes</Link></Button>
        </div>
      ) : (
        <ul className="space-y-3 list-none">
          {inquiries.map(inq => (
            <li key={inq.id} className="rounded-[22px] bg-card p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-[17px] leading-[22px] font-medium">{inq.itineraryName ?? inq.agencyName}</h2>
                  <p className="text-[15px] leading-5" style={{ color: "var(--text-sec)" }}>
                    {[inq.itineraryName && inq.agencyName, new Date(inq.createdAt).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" })].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <EstadoBadge tone={inq.status === "read" ? "green" : "duna"} label={inq.status === "read" ? "Leída" : "Enviada"} className="shrink-0" />
              </div>
              <p className="text-[16px] leading-[23px] mt-3 whitespace-pre-wrap break-words">{inq.message}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
