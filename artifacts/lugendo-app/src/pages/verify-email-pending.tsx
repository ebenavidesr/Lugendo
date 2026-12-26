import { useLocation } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useLogout, useResendVerificationEmail } from "@workspace/api-client-react";
import { useAuth } from "@/hooks/use-auth";
import { AccessLayout } from "@/components/layout/access-layout";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

export default function VerifyEmailPending() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const logout = useLogout();
  const resend = useResendVerificationEmail();
  const { toast } = useToast();

  const handleLogout = () => {
    logout.mutate(undefined, {
      onSuccess: () => {
        queryClient.clear();
        setLocation("/login");
      },
    });
  };

  const handleResend = () => {
    resend.mutate(undefined, {
      onSuccess: () => {
        toast({ title: "Email reenviado", description: `Revisa la bandeja de entrada de ${user?.email ?? "tu cuenta"}.` });
      },
      onError: () => {
        toast({ variant: "destructive", title: "No se pudo reenviar", description: "Inténtalo de nuevo en unos minutos." });
      },
    });
  };

  return (
    <AccessLayout
      title="Confirma tu email"
      description={<>Te enviamos un enlace a <strong className="font-medium">{user?.email}</strong>. Ábrelo para empezar a usar Lugendo.</>}
    >
        <div className="space-y-3">
        <Button
          size="lg"
          className="w-full"
          onClick={handleResend}
          disabled={resend.isPending}
          data-testid="button-resend-verification"
        >
          {resend.isPending ? "Reenviando…" : "Reenviar email"}
        </Button>
        <Button variant="secondary" size="lg" className="w-full" onClick={handleLogout} data-testid="button-verify-logout">
          Cerrar sesión
        </Button>
        </div>
    </AccessLayout>
  );
}
