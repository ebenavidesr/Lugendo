import { ReactNode } from "react";
import { LugendoCompass, LugendoWordmark } from "@/components/logo";
import { CoverScrim, TripScene } from "@/components/trip-scene";

interface AccessLayoutProps {
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
}

/** Pantallas de acceso (entrar, crear cuenta, contraseña, verificación): paisaje a un lado, formulario al otro. */
export function AccessLayout({ title, description, children }: AccessLayoutProps) {
  return (
    <div className="min-h-screen bg-background text-foreground font-sans flex flex-col lg:flex-row">
      <div className="relative h-36 sm:h-48 lg:h-screen lg:sticky lg:top-0 lg:flex-1 overflow-hidden" style={{ background: "var(--indigo)" }}>
        <TripScene seed={0} />
        <div className="hidden lg:block">
          <CoverScrim />
          <p className="absolute left-10 right-10 bottom-10 text-white font-display font-medium text-[40px] leading-[46px] tracking-[-0.02em]">
            Todo tu viaje, siempre a mano
          </p>
        </div>
      </div>
      <main className="flex-1 flex items-start lg:items-center justify-center px-5 py-8 lg:py-12">
        <div className="w-full max-w-[400px] space-y-6">
          <div className="flex items-center gap-2.5">
            <LugendoCompass size={40} variant="light" />
            <LugendoWordmark variant="light" size="md" />
          </div>
          <div className="space-y-2">
            <h1 className="text-[30px] leading-[36px] font-medium tracking-[-0.02em]">{title}</h1>
            {description && <p className="text-[17px] leading-6" style={{ color: "var(--text-sec)" }}>{description}</p>}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
