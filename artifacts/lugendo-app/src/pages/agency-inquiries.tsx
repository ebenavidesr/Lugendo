import { useState } from "react";
import { ChevronLeft, Mail, MessageCircle } from "lucide-react";
import { useListAgencyInquiries, useMarkAgencyInquiryRead, getListAgencyInquiriesQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { BoAvatar, BoEmpty, BoError, BoHeader, BoLink, BoLoading, BoPage, BoSegmented } from "@/components/back-office";

function shortDate(iso: string) {
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })
    : d.toLocaleDateString("es-ES", { day: "numeric", month: "short", ...(d.getFullYear() !== new Date().getFullYear() ? { year: "numeric" } : {}) });
}

export default function AgencyInquiries() {
  const { data: inquiries, isLoading, isError, refetch } = useListAgencyInquiries();
  const markRead = useMarkAgencyInquiryRead();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [filter, setFilter] = useState<"pending" | "all">("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const handleMarkRead = (id: number) => {
    markRead.mutate({ inquiryId: id }, {
      onSuccess: () => qc.invalidateQueries({ queryKey: getListAgencyInquiriesQueryKey() }),
      onError: () => toast({ variant: "destructive", title: "No se ha podido marcar como leída" }),
    });
  };

  const pending = (inquiries ?? []).filter(i => i.status === "pending").length;
  const visible = (inquiries ?? []).filter(i => filter === "all" || i.status === "pending");
  // En ancho siempre hay una abierta; en estrecho se empieza por la lista.
  const chosen = visible.find(i => i.id === selectedId);
  const open = chosen ?? visible[0];

  return (
    <BoPage>
      <BoHeader title="Consultas" sub={isLoading || isError ? undefined : pending ? `${pending} sin leer` : "Todo leído"} />

      {isLoading ? <BoLoading label="Cargando consultas" /> : isError ? <BoError onRetry={() => refetch()} /> : !inquiries?.length ? (
        <BoEmpty icon={MessageCircle} title="Aún no hay consultas">
          Cuando un viajero os pregunte desde Explorar o desde vuestro perfil, lo veréis aquí.
        </BoEmpty>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] items-start gap-[18px]">
          <div className={cn("min-w-0 space-y-2.5", chosen && "hidden lg:block")}>
            <BoSegmented label="Consultas que se muestran" value={filter} onChange={setFilter}
              options={[{ value: "pending", label: "Sin leer" }, { value: "all", label: "Todas" }]} />
            {!visible.length ? <p className="px-1 py-6 text-muted-foreground">No queda ninguna sin leer.</p> : (
              <ul className="space-y-1">
                {visible.map(i => {
                  const isNew = i.status === "pending";
                  return (
                    <li key={i.id}>
                      <button type="button" onClick={() => setSelectedId(i.id)} aria-current={open?.id === i.id ? "true" : undefined}
                        className={cn("w-full text-left flex gap-3 p-3.5 rounded-[16px] transition-colors hover:bg-secondary", open?.id === i.id && "lg:bg-[var(--indigo-light)]")}>
                        <BoAvatar name={i.travelerName ?? "?"} size={40} strong={isNew} />
                        <span className="flex-1 min-w-0">
                          <span className="flex justify-between gap-2">
                            <span className="font-medium truncate">{i.travelerName}</span>
                            <span className="shrink-0 text-[14px] text-muted-foreground">{shortDate(i.createdAt)}</span>
                          </span>
                          <span className="block text-[14px] leading-[19px] text-muted-foreground truncate">{i.itineraryName ?? "Consulta general"}</span>
                          <span className={cn("block truncate", isNew && "font-medium")}>{isNew && "Nueva · "}{i.message}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {open && (
            <section aria-label={`Consulta de ${open.travelerName}`} className={cn("min-w-0 p-5 rounded-[22px] bg-card space-y-4", !chosen && "hidden lg:block")}>
              <button type="button" onClick={() => setSelectedId(null)} className="lg:hidden inline-flex items-center gap-1 min-h-11 -my-2" style={{ color: "var(--terra)" }}>
                <ChevronLeft className="w-[18px] h-[18px]" /> Consultas
              </button>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-[20px] leading-7 font-medium">{open.travelerName}</h2>
                  <p className="text-muted-foreground break-all">{open.travelerEmail}</p>
                </div>
                {open.status === "pending" && (
                  <Button variant="secondary" disabled={markRead.isPending} onClick={() => handleMarkRead(open.id)}>Marcar como leída</Button>
                )}
              </div>
              {open.itineraryName && (
                <p>Pregunta por {open.itineraryId ? <BoLink href={`/itineraries/${open.itineraryId}`}>{open.itineraryName}</BoLink> : open.itineraryName}</p>
              )}
              <div className="max-w-[560px] px-4 py-3.5 rounded-[20px] rounded-bl-[6px]" style={{ background: "var(--soft)" }}>
                <p className="whitespace-pre-wrap break-words">{open.message}</p>
                <p className="pt-1.5 text-[14px] text-muted-foreground">
                  {new Date(open.createdAt).toLocaleString("es-ES", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}
                </p>
              </div>
              <div className="pt-1 flex flex-wrap items-center gap-3">
                <Button asChild>
                  <a href={`mailto:${open.travelerEmail}?subject=${encodeURIComponent(open.itineraryName ? `Tu consulta sobre ${open.itineraryName}` : "Tu consulta")}`}><Mail /> Responder por email</a>
                </Button>
                <span className="text-[14px] text-muted-foreground">Se abre tu correo; la respuesta no queda guardada aquí.</span>
              </div>
            </section>
          )}
        </div>
      )}
    </BoPage>
  );
}
