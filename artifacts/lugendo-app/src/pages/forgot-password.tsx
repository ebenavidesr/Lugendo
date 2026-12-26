import { useState } from "react";
import { Link } from "wouter";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useForgotPassword } from "@workspace/api-client-react";
import { AccessLayout } from "@/components/layout/access-layout";
import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

const schema = z.object({
  email: z.string().email("Email inválido"),
});

export default function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const forgotPassword = useForgotPassword();

  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  });

  const onSubmit = (values: z.infer<typeof schema>) => {
    forgotPassword.mutate({ data: values }, { onSuccess: () => setSent(true) });
  };

  return (
    <AccessLayout
      title="Recupera tu contraseña"
      description={sent
        ? "Si existe una cuenta con ese email, te hemos enviado un enlace para elegir una contraseña nueva."
        : "Escribe tu email y te enviaremos un enlace para elegir una nueva."}
    >
        {!sent && (
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input type="email" autoComplete="email" autoFocus {...field} data-testid="input-forgot-email" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <Button type="submit" size="lg" className="w-full" disabled={forgotPassword.isPending} data-testid="button-forgot-submit">
                {forgotPassword.isPending ? "Enviando…" : "Enviar enlace"}
              </Button>
            </form>
          </Form>
        )}
        <p className="text-[16px] text-muted-foreground text-center mt-4">
          <Link href="/login" className="underline underline-offset-2">Volver a iniciar sesión</Link>
        </p>
    </AccessLayout>
  );
}
