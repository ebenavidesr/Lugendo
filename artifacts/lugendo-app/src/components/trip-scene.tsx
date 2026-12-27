import { useId, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Paisajes de marca para los viajes sin foto. Son decorativos (no representan el destino),
 * así que quedan ocultos para los lectores de pantalla.
 */
const SCENES = [
  { sky: ["#33275C", "#7A4F7E", "#DD9562"], sun: "#F6CF9B", sunX: 118, layers: [
    ["#9A6484", "M0 184 C40 170 62 176 96 188 C140 166 172 172 210 186 C260 160 320 158 400 178 V300 H0Z"],
    ["#5B4376", "M0 222 C60 196 110 210 160 224 C220 198 300 196 400 226 V300 H0Z"],
    ["#33275C", "M0 260 C90 236 170 250 250 262 C310 246 360 248 400 256 V300 H0Z"]] },
  { sky: ["#5B3A5E", "#C97B55", "#F0B583"], sun: "#FBE3BF", sunX: 292, layers: [
    ["#D08A58", "M0 200 C80 160 150 176 220 204 C280 180 340 176 400 190 V300 H0Z"],
    ["#A65A20", "M0 236 C70 206 140 250 210 236 C290 214 340 232 400 222 V300 H0Z"],
    ["#6E3516", "M0 270 C100 236 180 282 270 262 C330 250 370 262 400 258 V300 H0Z"]] },
  { sky: ["#24405A", "#5E8296", "#E5B98C"], sun: "#FAE2BE", sunX: 210, layers: [
    ["#7C93A3", "M0 206 L58 150 L104 192 L168 128 L232 196 L290 152 L344 198 L400 164 V300 H0Z"],
    ["#48657A", "M0 240 L74 190 L140 236 L214 182 L282 238 L346 200 L400 232 V300 H0Z"],
    ["#24405A", "M0 272 C90 246 180 268 262 258 C320 250 366 264 400 258 V300 H0Z"]] },
  { sky: ["#25483F", "#6D8F74", "#EBC68F"], sun: "#FBE9C6", sunX: 88, layers: [
    ["#7F9C7B", "M0 198 C60 168 120 180 180 200 C240 172 320 170 400 194 V300 H0Z"],
    ["#4A7360", "M0 234 C80 206 150 222 230 236 C300 212 350 216 400 228 V300 H0Z"],
    ["#25483F", "M0 268 C80 246 190 262 270 264 C330 252 370 256 400 262 V300 H0Z"]] },
] as const;

export function TripScene({ seed = 0, className }: { seed?: number; className?: string }) {
  const id = useId();
  const s = SCENES[Math.abs(seed) % SCENES.length];
  return (
    <svg aria-hidden="true" viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" className={cn("block w-full h-full", className)}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={s.sky[0]} />
          <stop offset="0.45" stopColor={s.sky[1]} />
          <stop offset="0.75" stopColor={s.sky[2]} />
        </linearGradient>
      </defs>
      <rect width="400" height="300" fill={`url(#${id})`} />
      <circle cx={s.sunX} cy="172" r="25" fill={s.sun} />
      {s.layers.map(([fill, d]) => <path key={fill} d={d} fill={fill} />)}
    </svg>
  );
}

/** Foto del viaje si la hay; si no, un paisaje de marca. */
export function TripCover({ photoUrl, seed, className }: { photoUrl?: string | null; seed?: number; className?: string }) {
  // Sin red, una foto que no está guardada deja paso a la ilustración.
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);
  return photoUrl && photoUrl !== brokenUrl
    ? <img src={photoUrl} alt="" onError={() => setBrokenUrl(photoUrl)} className={cn("block w-full h-full object-cover", className)} />
    : <TripScene seed={seed} className={className} />;
}

/** Velo que garantiza el contraste del texto blanco sobre cualquier foto. */
export function CoverScrim() {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-0"
      style={{ background: "linear-gradient(to bottom, rgba(30,21,56,0.45) 0%, rgba(30,21,56,0.15) 35%, rgba(30,21,56,0.82) 85%)" }}
    />
  );
}

export function DayProgress({ current, total }: { current: number; total: number }) {
  return (
    <div role="img" aria-label={`Día ${current} de ${total}`} className="flex gap-1">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className="h-[5px] flex-1 rounded-full" style={{ background: i < current ? "#F0B583" : "rgba(255,255,255,0.32)" }} />
      ))}
    </div>
  );
}
