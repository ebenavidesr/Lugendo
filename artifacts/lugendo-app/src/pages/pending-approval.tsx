import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useLogout } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { AccessLayout } from "@/components/layout/access-layout";
import { Button } from "@/components/ui/button";

export default function PendingApproval() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const logout = useLogout();
  const isRejected = user?.status === "rejected";

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
        queryClient.clear();
        setLocation("/login");
      },
    });
  };

  return (
    <AccessLayout
      title={isRejected ? "Acceso no aprobado" : "Tu acceso está pendiente"}
      description={isRejected
        ? "Tu solicitud de acceso a Lugendo no ha sido aprobada. Si crees que es un error, contacta con el equipo de Lugendo."
        : "Lugendo está en pruebas y revisamos cada cuenta. Te avisaremos por email en cuanto la tuya esté aprobada."}
    >
        <Button variant="secondary" size="lg" className="w-full" onClick={handleLogout} data-testid="button-pending-logout">
          Cerrar sesión
        </Button>
    </AccessLayout>
  );
}
