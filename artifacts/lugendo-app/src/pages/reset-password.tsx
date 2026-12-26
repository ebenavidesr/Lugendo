import { useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useResetPassword } from "@workspace/api-client-react";
import { AccessLayout } from "@/components/layout/access-layout";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

const strongPassword = z
  .string()
  .min(8, "Mínimo 8 caracteres")
  .regex(/[A-Z]/, "Debe contener al menos una mayúscula")
  .regex(/[a-z]/, "Debe contener al menos una minúscula")
  .regex(/[0-9]/, "Debe contener al menos un número")
  .regex(/[^A-Za-z0-9]/, "Debe contener al menos un carácter especial");

const schema = z
  .object({
    password: strongPassword,
    confirmPassword: z.string().min(1, "Confirma tu contraseña"),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Las contraseñas no coinciden",
    path: ["confirmPassword"],
  });

export default function ResetPassword() {
  const { token = "" } = useParams<{ token?: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [done, setDone] = useState(false);
  const resetPassword = useResetPassword();

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { password: "", confirmPassword: "" },
  });

  const onSubmit = (values: z.infer<typeof schema>) => {
    resetPassword.mutate(
      { data: { token, password: values.password } },
      {
        onSuccess: () => setDone(true),
        onError: () => {
          toast({ variant: "destructive", title: "Enlace inválido o caducado", description: "Solicita un nuevo enlace de recuperación." });
        },
      },
    );
  };

  return (
    <AccessLayout
      title="Elige tu nueva contraseña"
      description={done ? "Tu contraseña se ha actualizado. Ya puedes iniciar sesión." : "Introduce tu nueva contraseña."}
    >
        {done ? (
          <Button className="w-full" onClick={() => setLocation("/login")} data-testid="button-reset-go-login">
            Ir a iniciar sesión
          </Button>
        ) : !token ? (
          <p className="text-[16px] text-muted-foreground text-center">
            Este enlace no es válido.{" "}
            <Link href="/forgot-password" className="underline underline-offset-2">Solicita uno nuevo</Link>.
          </p>
        ) : (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="password"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Nueva contraseña</FormLabel>
                    <FormControl>
                      <Input type="password" autoComplete="new-password" autoFocus {...field} data-testid="input-reset-password" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="confirmPassword"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Confirmar contraseña</FormLabel>
                    <FormControl>
                      <Input type="password" autoComplete="new-password" {...field} data-testid="input-reset-confirm-password" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" size="lg" className="w-full" disabled={resetPassword.isPending} data-testid="button-reset-submit">
                {resetPassword.isPending ? "Guardando…" : "Restablecer contraseña"}
              </Button>
            </form>
          </Form>
        )}
    </AccessLayout>
  );
}
