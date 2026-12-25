import { Link } from "wouter";
import { LugendoCompass } from "@/components/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-5 p-6 text-center bg-background font-sans">
      <LugendoCompass size={72} variant="light" />
      <div className="space-y-2">
        <h1 className="text-[28px] leading-[34px] font-medium">Esta página no existe</h1>
        <p className="text-[17px]" style={{ color: "var(--text-sec)" }}>Puede que el enlace esté mal escrito o que ya no esté disponible.</p>
      </div>
      <Button asChild size="lg"><Link href="/login">Ir al inicio</Link></Button>
    </div>
  );
}
