import { useLogout } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { forgetEverything } from "@/lib/offline";

/** Cierra la sesión, vacía la caché y vuelve a la pantalla de acceso. */
export function useLogoutAndExit() {
  const [, setLocation] = useLocation();
  const queryClient = useQueryClient();
  const logout = useLogout();
  return () =>
    logout.mutate(undefined, {
      onSuccess: async () => {
        await forgetEverything();
        queryClient.clear();
        setLocation("/login");
      },
    });
}
