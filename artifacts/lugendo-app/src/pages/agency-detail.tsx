import { useMemo, useState } from "react";
import { useParams, Link, useLocation } from "wouter";
import { Users, Settings, Trash2 } from "lucide-react";
import { useGetAgency, useListUsers, useDeleteAgency } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/hooks/use-auth";
import { RoleBadge, StatusBadge } from "@/pages/team";
import { AgencyMark } from "@/pages/agencies";
import { EstadoBadge } from "@/components/estado-badge";
import { BoAvatar, BoBack, BoEmpty, BoHeader, BoLoading, BoPage, BoRowTitle, BoTable } from "@/components/back-office";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { getApiErrorMessage } from "@/lib/utils";

export default function AgencyDetail() {
  const { user } = useAuth();
  const [, navigate] = useLocation();
  const params = useParams<{ id: string }>();
  const agencyId = parseInt(params.id, 10);

  const { data: agency, isLoading } = useGetAgency(agencyId);
  const { data: users, isLoading: usersLoading } = useListUsers();
  const deleteAgency = useDeleteAgency();
  const qc = useQueryClient();
  const { toast } = useToast();
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const handleDelete = () => {
    deleteAgency.mutate({ agencyId }, {
      onSuccess: () => {
        qc.invalidateQueries({ queryKey: ["/api/agencies"] });
        toast({ title: "Agencia eliminada" });
        navigate("/agencies");
      },
      onError: (err) => toast({ variant: "destructive", title: getApiErrorMessage(err, "Error al eliminar la agencia") }),
    });
  };

  const linkedUsers = useMemo(
    () => (users ?? []).filter(u => u.agencyId === agencyId),
    [users, agencyId]
  );

  if (user?.role !== "admin") {
    return <div className="p-8 text-center text-muted-foreground text-sm">Acceso restringido a administradores.</div>;
  }

  if (isLoading) {
    return <div className="p-8 text-center text-sm text-muted-foreground">Cargando agencia…</div>;
  }

  if (!agency) {
    return <div className="p-8 text-center text-sm text-muted-foreground">Agencia no encontrada</div>;
  }

  return (
    <BoPage>
      <BoBack href="/agencies">Agencias</BoBack>
      <BoHeader
        title={<span className="flex items-center gap-3"><AgencyMark agency={agency} size={44} />{agency.name}</span>}
        sub={<span className="flex flex-wrap items-center gap-2 pt-1">lugendo.io/{agency.slug} <EstadoBadge tone={agency.active ? "green" : "duna"} label={agency.active ? "Activa" : "Inactiva"} /></span>}
        actions={<>
          <Button asChild variant="secondary"><Link href={`/agencies/${agencyId}/settings`}><Settings /> Configuración</Link></Button>
          <Button variant="ghost" className="text-[var(--red)]" onClick={() => setConfirmingDelete(true)}><Trash2 /> Eliminar</Button>
        </>}
      />

      <h2 className="text-[18px] leading-6 font-medium">Personas <span className="text-muted-foreground font-normal">{linkedUsers.length}</span></h2>
      {usersLoading ? <BoLoading label="Cargando personas" /> : !linkedUsers.length ? (
        <BoEmpty icon={Users} title="Nadie en esta agencia">Añade personas desde Equipo.</BoEmpty>
      ) : (
        <BoTable label={`Personas de ${agency.name}`} minWidth={560} columns={["Persona", "Rol", "Estado"]}>
          {linkedUsers.map(u => (
            <tr key={u.id}>
              <th scope="row"><BoRowTitle title={u.name} sub={u.email} media={<BoAvatar name={u.name} />} /></th>
              <td><RoleBadge role={u.role} /></td>
              <td><StatusBadge user={u} /></td>
            </tr>
          ))}
        </BoTable>
      )}

      {confirmingDelete && (
        <Dialog open onOpenChange={v => !v && setConfirmingDelete(false)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="text-base">Eliminar agencia</DialogTitle>
            </DialogHeader>
            <p className="text-[15px] text-muted-foreground">
              ¿Seguro que quieres eliminar{" "}
              <strong className="font-medium">"{agency.name}"</strong>?{" "}
              Solo se puede eliminar si no tiene itinerarios, viajes, usuarios, hoteles ni actividades vinculados. Esta acción no se puede deshacer.
            </p>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setConfirmingDelete(false)}
                disabled={deleteAgency.isPending}>
                Cancelar
              </Button>
              <Button type="button" disabled={deleteAgency.isPending}
                onClick={handleDelete} style={{ background: "var(--red)", color: "white" }}>
                <Trash2 className="w-4 h-4" />
                {deleteAgency.isPending ? "Eliminando…" : "Eliminar agencia"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </BoPage>
  );
}
