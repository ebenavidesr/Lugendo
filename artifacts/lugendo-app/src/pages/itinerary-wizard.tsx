import { useState, useRef, useEffect } from "react";
import { useLocation } from "wouter";
import {
  Check, Upload, FileText, X, ChevronRight, Plus, Search, Hotel, Zap, Loader2, Sparkles, Plane,
} from "lucide-react";
import {
  useCreateItinerary,
  useCreateItineraryDay,
  useListHotels,
  useListActivities,
  useCreateActivity,
  useCreateHotel,
  useAddDayActivity,
  useAddItineraryDayHotel,
  useParseItineraryPdf,
  useSuggestDayDescription,
} from "@workspace/api-client-react";
import type { ParsedItinerary, ParsedDay } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Input } from "@/components/ui/input";
import { CountrySelectSmall } from "@/components/country-select";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAutoDescription } from "@/hooks/use-auto-description";
import { getApiErrorMessage } from "@/lib/utils";
import { matchOrCreateActivityIds, matchOrCreateHotelId } from "@/lib/pdf-day-autofill";

// ── Types ─────────────────────────────────────────────────────────────────────

type NewMode = "scratch" | "pdf";
type Step = 1 | 2 | 3 | 4;

interface DayActivityEntry {
  activityId: number;
  included: boolean;
}

interface WizardData {
  mode: NewMode | null;
  name: string;
  numDays: string;
  countries: string;
  difficulty: string;
  description: string;
  recommendedMonths: string;
  priceRange: string;
  tags: string;
  parsedItinerary: ParsedItinerary | null;
  dayHotels: Record<number, string>;
  dayTransitNights: Record<number, boolean>;
  dayActivities: Record<number, DayActivityEntry[]>;
  dayDescriptions: Record<number, string>;
}

const STEP_LABELS = ["Modo", "Datos base", "Días", "Crear"];
const STEP_ICONS = [Upload, FileText, Hotel, Check];

// ── Stepper ───────────────────────────────────────────────────────────────────

function Stepper({ step }: { step: Step }) {
  return (
    <div className="flex items-start gap-0 mb-8">
      {STEP_LABELS.map((label, i) => {
        const num = (i + 1) as Step;
        const done = num < step;
        const active = num === step;
        return (
          <div key={label} className="flex items-start flex-1">
            <div className="flex flex-col items-center min-w-0">
              <div
                className="w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-medium flex-shrink-0"
                style={{
                  background: done ? "var(--terra)" : active ? "var(--indigo)" : "var(--duna)",
                  color: done || active ? "white" : "var(--text-ter)",
                }}>
                {done ? <Check className="w-3.5 h-3.5" /> : num}
              </div>
              <div
                className="text-[10px] mt-1 text-center whitespace-nowrap"
                style={{ color: active ? "var(--noche)" : "var(--text-ter)", fontWeight: active ? 500 : 400 }}>
                {label}
              </div>
            </div>
            {i < STEP_LABELS.length - 1 && (
              <div
                className="flex-1 h-[2px] mt-3.5 mx-1"
                style={{ background: done ? "var(--terra)" : "var(--duna)" }}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function ItineraryWizard() {
  const [, navigate] = useLocation();
  const qc = useQueryClient();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>(1);
  const [data, setData] = useState<WizardData>({
    mode: null,
    name: "", numDays: "", countries: "", difficulty: "", description: "",
    recommendedMonths: "", priceRange: "", tags: "",
    parsedItinerary: null,
    dayHotels: {}, dayTransitNights: {}, dayActivities: {}, dayDescriptions: {},
  });
  const [aiSuggestingDay, setAiSuggestingDay] = useState<number | null>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  // ── Inline hotel form state ───────────────────────────────────────────────
  const [inlineHotelDay, setInlineHotelDay] = useState<number | null>(null);
  const [hotelSearchQ, setHotelSearchQ] = useState("");
  const [hotelLookupLoading, setHotelLookupLoading] = useState(false);
  const [hotelSearchDone, setHotelSearchDone] = useState(false);
  type HotelSuggestion = { name: string; city: string; country: string; address: string; phone: string; website: string };
  const [hotelLookupResults, setHotelLookupResults] = useState<HotelSuggestion[]>([]);
  const [newHotelForm, setNewHotelForm] = useState({ name: "", city: "", country: "", address: "", phone: "", website: "" });
  const [creatingHotel, setCreatingHotel] = useState(false);

  // ── Inline activity form state ────────────────────────────────────────────
  const [inlineActivityDay, setInlineActivityDay] = useState<number | null>(null);
  const [activitySearchQ, setActivitySearchQ] = useState("");
  const [newActivityMode, setNewActivityMode] = useState(false);
  const [newActivityForm, setNewActivityForm] = useState({ name: "", category: "", city: "" });
  const [creatingActivity, setCreatingActivity] = useState(false);

  const { data: hotels } = useListHotels();
  const { data: activities } = useListActivities();
  const { mutateAsync: suggestDay } = useSuggestDayDescription();
  const { isLoading: descLoading, trigger: triggerDesc } = useAutoDescription("destination");

  useEffect(() => {
    if (data.name && data.countries) {
      triggerDesc(`${data.name} ${data.countries}`, data.description, desc => set({ description: desc }));
    }
  }, [data.name, data.countries]);
  const parsePdf = useParseItineraryPdf();
  const createItinerary = useCreateItinerary();
  const createDay = useCreateItineraryDay();
  const createHotel = useCreateHotel();
  const createActivity = useCreateActivity();
  const addDayActivity = useAddDayActivity();
  const addDayHotel = useAddItineraryDayHotel();

  const set = (partial: Partial<WizardData>) => setData(d => ({ ...d, ...partial }));

  const setDayActivityIncluded = (dayNum: number, activityId: number, included: boolean) => {
    set({
      dayActivities: {
        ...data.dayActivities,
        [dayNum]: (data.dayActivities[dayNum] ?? []).map(e => (e.activityId === activityId ? { ...e, included } : e)),
      },
    });
  };

  const removeDayActivity = (dayNum: number, activityId: number) => {
    set({
      dayActivities: {
        ...data.dayActivities,
        [dayNum]: (data.dayActivities[dayNum] ?? []).filter(e => e.activityId !== activityId),
      },
    });
  };

  // Computed days list
  const getDays = (): ParsedDay[] => {
    if (data.mode === "pdf" && data.parsedItinerary) return data.parsedItinerary.days;
    if (data.mode === "scratch" && data.numDays) {
      const n = parseInt(data.numDays);
      if (!isNaN(n) && n > 0) {
        return Array.from({ length: n }, (_, i) => ({
          dayNumber: i + 1,
          cityFrom: null, cityTo: null, transport: null, description: null, activities: [],
        }));
      }
    }
    return [];
  };

  const days = getDays();

  const nextStep = () => setStep(s => Math.min(s + 1, 4) as Step);
  const prevStep = () => setStep(s => Math.max(s - 1, 1) as Step);

  // ── File handling ─────────────────────────────────────────────────────────
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPdfFile(file);
    set({ parsedItinerary: null });
  };

  const handleParsePdf = async () => {
    if (!pdfFile) return;
    setIsParsing(true);
    const reader = new FileReader();
    reader.onload = async (e) => {
      const base64 = (e.target?.result as string).split(",")[1];
      try {
        const result = await parsePdf.mutateAsync({ data: { fileBase64: base64, fileName: pdfFile.name } });

        const currentActivities = activities ?? [];
        const currentHotels = hotels ?? [];
        const singleCountry = result.countries?.length === 1 ? result.countries[0] : undefined;
        const newDayActivities: Record<number, DayActivityEntry[]> = {};
        const newDayHotels: Record<number, string> = {};
        for (const day of result.days) {
          const actIds = await matchOrCreateActivityIds(day, currentActivities, args => createActivity.mutateAsync(args));
          if (actIds.length) newDayActivities[day.dayNumber] = actIds.map(activityId => ({ activityId, included: true }));

          const hotelId = await matchOrCreateHotelId(day, currentHotels, args => createHotel.mutateAsync(args), singleCountry);
          if (hotelId) newDayHotels[day.dayNumber] = hotelId;
        }
        if (Object.keys(newDayActivities).length || Object.keys(newDayHotels).length) {
          qc.invalidateQueries({ queryKey: ["/api/activities"] });
          qc.invalidateQueries({ queryKey: ["/api/hotels"] });
        }

        set({
          parsedItinerary: result,
          name: result.name,
          numDays: String(result.numDays),
          countries: result.countries?.join(", ") ?? "",
          description: result.description ?? "",
          ...(Object.keys(newDayActivities).length ? { dayActivities: newDayActivities } : {}),
          ...(Object.keys(newDayHotels).length ? { dayHotels: newDayHotels } : {}),
        });

        const actCount = Object.values(newDayActivities).reduce((s, entries) => s + entries.length, 0);
        const hotelCount = Object.keys(newDayHotels).length;
        const extras: string[] = [];
        if (actCount) extras.push(`${actCount} actividad${actCount !== 1 ? "es" : ""}`);
        if (hotelCount) extras.push(`${hotelCount} hotel${hotelCount !== 1 ? "es" : ""}`);
        toast({ title: `Itinerario extraído: ${result.numDays} días detectados${extras.length ? ` · ${extras.join(" · ")}` : ""}` });
      } catch (err) {
        console.error("Error parsing itinerary file", err);
        toast({ variant: "destructive", title: getApiErrorMessage(err, "No se pudo analizar el archivo. Intenta con un PDF de texto o .txt") });
      } finally {
        setIsParsing(false);
      }
    };
    reader.readAsDataURL(pdfFile);
  };

  // ── Hotel lookup ──────────────────────────────────────────────────────────
  const handleHotelLookup = async () => {
    if (!hotelSearchQ.trim()) return;
    setHotelLookupLoading(true);
    setHotelSearchDone(false);
    try {
      const res = await fetch(`/api/hotels/lookup?q=${encodeURIComponent(hotelSearchQ)}`, { credentials: "include" });
      if (res.ok) setHotelLookupResults(await res.json());
      else toast({ variant: "destructive", title: "Error al buscar hoteles" });
    } catch {
      toast({ variant: "destructive", title: "Error de conexión al buscar hoteles" });
    } finally {
      setHotelLookupLoading(false);
      setHotelSearchDone(true);
    }
  };

  const handleCreateHotel = async (dayNum: number) => {
    if (!newHotelForm.name || !newHotelForm.city || !newHotelForm.country) return;
    setCreatingHotel(true);
    try {
      const hotel = await createHotel.mutateAsync({
        data: {
          name: newHotelForm.name, city: newHotelForm.city, country: newHotelForm.country,
          ...(newHotelForm.address ? { address: newHotelForm.address } : {}),
          ...(newHotelForm.phone ? { phone: newHotelForm.phone } : {}),
          ...(newHotelForm.website ? { website: newHotelForm.website } : {}),
        },
      });
      qc.invalidateQueries({ queryKey: ["/api/hotels"] });
      set({ dayHotels: { ...data.dayHotels, [dayNum]: String(hotel.id) } });
      setInlineHotelDay(null);
      setHotelLookupResults([]);
      toast({ title: `Hotel "${hotel.name}" creado y asignado` });
    } catch {
      toast({ variant: "destructive", title: "Error al crear el hotel" });
    } finally {
      setCreatingHotel(false);
    }
  };

  // ── Activity creation ─────────────────────────────────────────────────────
  const handleCreateActivity = async (dayNum: number) => {
    if (!newActivityForm.name) return;
    setCreatingActivity(true);
    try {
      const act = await createActivity.mutateAsync({
        data: {
          name: newActivityForm.name,
          ...(newActivityForm.city ? { city: newActivityForm.city } : {}),
          ...(newActivityForm.category && newActivityForm.category !== "none"
            ? { category: newActivityForm.category as "cultural" | "gastronomic" | "adventure" | "nature" | "beach" | "city" | "excursion" | "other" }
            : {}),
        },
      });
      qc.invalidateQueries({ queryKey: ["/api/activities"] });
      set({ dayActivities: { ...data.dayActivities, [dayNum]: [...(data.dayActivities[dayNum] ?? []), { activityId: act.id, included: true }] } });
      setNewActivityMode(false);
      setNewActivityForm({ name: "", category: "", city: "" });
      toast({ title: `Actividad "${act.name}" creada` });
    } catch {
      toast({ variant: "destructive", title: "Error al crear la actividad" });
    } finally {
      setCreatingActivity(false);
    }
  };

  // ── AI suggest day description ────────────────────────────────────────────
  const handleSuggestDayDescription = async (day: { dayNumber: number; cityFrom?: string | null; cityTo?: string | null }) => {
    setAiSuggestingDay(day.dayNumber);
    try {
      const dayActs = (data.dayActivities[day.dayNumber] ?? [])
        .map(entry => activities?.find(a => a.id === entry.activityId)?.name)
        .filter(Boolean) as string[];
      const result = await suggestDay({
        data: {
          dayNumber: day.dayNumber,
          ...(day.cityFrom ? { cityFrom: day.cityFrom } : {}),
          ...(day.cityTo ? { cityTo: day.cityTo } : {}),
          ...(dayActs.length ? { activities: dayActs } : {}),
        },
      });
      set({ dayDescriptions: { ...data.dayDescriptions, [day.dayNumber]: result.description } });
    } catch {
      toast({ variant: "destructive", title: "Error al generar la descripción. Inténtalo de nuevo." });
    } finally {
      setAiSuggestingDay(null);
    }
  };

  // ── Final creation ────────────────────────────────────────────────────────
  const handleCreate = async () => {
    if (!data.name || !data.numDays) {
      toast({ variant: "destructive", title: "Nombre y número de días son obligatorios" });
      return;
    }
    setIsCreating(true);
    try {
      const countries = data.countries ? data.countries.split(",").map(c => c.trim()).filter(Boolean) : [];
      const tags = data.tags ? data.tags.split(",").map(t => t.trim()).filter(Boolean) : [];
      const recommendedMonths = data.recommendedMonths ? data.recommendedMonths.split(",").map(m => m.trim()).filter(Boolean) : [];
      const numDays = parseInt(data.numDays);

      const pi = data.mode === "pdf" ? data.parsedItinerary : null;
      const itin = await createItinerary.mutateAsync({
        data: {
          name: data.name,
          numDays,
          ...(countries.length ? { countries } : {}),
          ...(data.difficulty && data.difficulty !== "none" ? { difficulty: data.difficulty as "easy" | "moderate" | "demanding" } : {}),
          ...(data.description ? { description: data.description } : {}),
          ...(recommendedMonths.length ? { recommendedMonths } : {}),
          ...(data.priceRange && data.priceRange !== "none" ? { priceRange: data.priceRange } : {}),
          ...(tags.length ? { tags } : {}),
          ...(pi?.tripNotes?.length ? { tripNotes: pi.tripNotes } : {}),
          ...(pi?.recommendations?.length ? { recommendations: pi.recommendations } : {}),
          ...(pi?.checklist?.length ? { checklist: pi.checklist } : {}),
        },
      });

      // Create days
      const sourceDays = data.mode === "pdf" && data.parsedItinerary
        ? data.parsedItinerary.days
        : Array.from({ length: numDays }, (_, i) => ({
            dayNumber: i + 1,
            cityFrom: null, cityTo: null, transport: null, description: null,
          }));

      const createdDayMap: Record<number, number> = {};
      for (const day of sourceDays) {
        const isTransit = !!data.dayTransitNights[day.dayNumber];
        const hotelId = !isTransit && data.dayHotels[day.dayNumber] ? parseInt(data.dayHotels[day.dayNumber]) : undefined;
        const wizardDesc = data.dayDescriptions[day.dayNumber];
        const parsedDay = "meals" in day ? (day as ParsedDay) : null;
        const created = await createDay.mutateAsync({
          itineraryId: itin.id,
          data: {
            dayNumber: day.dayNumber,
            ...(day.cityFrom ? { cityFrom: day.cityFrom } : {}),
            ...(parsedDay?.cityFromCountry ? { cityFromCountry: parsedDay.cityFromCountry } : {}),
            ...(day.cityTo ? { cityTo: day.cityTo } : {}),
            ...(parsedDay?.cityToCountry ? { cityToCountry: parsedDay.cityToCountry } : {}),
            ...(day.transport ? { transport: day.transport } : {}),
            ...(wizardDesc ? { description: wizardDesc } : day.description ? { description: day.description } : {}),
            ...(parsedDay?.meals ? { meals: parsedDay.meals } : {}),
            ...(isTransit ? { isTransitNight: true } : {}),
          },
        });
        createdDayMap[day.dayNumber] = created.id;

        if (hotelId) {
          const ph = parsedDay?.hotel;
          await addDayHotel.mutateAsync({
            itineraryId: itin.id,
            dayId: created.id,
            data: {
              hotelId,
              ...(ph?.guaranteed !== undefined && ph?.guaranteed !== null ? { guaranteed: ph.guaranteed } : {}),
              ...(ph?.alternatives?.length ? { alternatives: ph.alternatives } : {}),
              ...(ph?.reviewManually ? { reviewManually: ph.reviewManually } : {}),
            },
          });
        }
      }

      // Link activities
      for (const [dayNumStr, entries] of Object.entries(data.dayActivities)) {
        const dayNum = parseInt(dayNumStr);
        const dayId = createdDayMap[dayNum];
        if (!dayId || !entries.length) continue;
        for (const entry of entries) {
          await addDayActivity.mutateAsync({ itineraryId: itin.id, dayId, data: { activityId: entry.activityId, included: entry.included } });
        }
      }

      qc.invalidateQueries({ queryKey: ["/api/itineraries"] });
      toast({ title: `Itinerario "${itin.name}" creado con ${sourceDays.length} días` });
      navigate(`/itineraries/${itin.id}`);
    } catch {
      toast({ variant: "destructive", title: "Error al crear el itinerario" });
      setIsCreating(false);
    }
  };

  // ── canProceed ────────────────────────────────────────────────────────────
  const canProceed = (): boolean => {
    switch (step) {
      case 1: return !!data.mode;
      case 2:
        if (data.mode === "scratch") return !!data.name && !!data.numDays;
        if (data.mode === "pdf") return !!data.parsedItinerary;
        return false;
      case 3: return true;
      case 4: return true;
      default: return true;
    }
  };

  // ── Step renderer ─────────────────────────────────────────────────────────
  const renderStep = () => {
    switch (step) {

      // ── STEP 1: Modo ────────────────────────────────────────────────────────
      case 1:
        return (
          <div className="space-y-4">
            <div>
              <h2 className="text-[17px] font-medium mb-1" style={{ color: "var(--noche)" }}>¿Cómo quieres crear el itinerario?</h2>
              <p className="text-[13px] text-muted-foreground">Rellena los datos manualmente o extráelos desde un archivo.</p>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                onClick={() => set({ mode: "scratch" })}
                className="p-5 rounded-[14px] border-2 text-left transition-all hover:shadow-md"
                style={{ borderColor: data.mode === "scratch" ? "var(--indigo)" : "var(--lg-border)", background: data.mode === "scratch" ? "var(--indigo-light)" : "white" }}>
                <div className="w-10 h-10 rounded-[10px] flex items-center justify-center mb-3" style={{ background: "var(--indigo-light)" }}>
                  <FileText className="w-5 h-5" style={{ color: "var(--indigo)" }} />
                </div>
                <div className="text-[14px] font-medium mb-1" style={{ color: "var(--noche)" }}>Desde cero</div>
                <div className="text-[12px] text-muted-foreground">Rellena los campos manualmente y define los días a tu ritmo.</div>
              </button>
              <button
                onClick={() => set({ mode: "pdf" })}
                className="p-5 rounded-[14px] border-2 text-left transition-all hover:shadow-md"
                style={{ borderColor: data.mode === "pdf" ? "var(--terra)" : "var(--lg-border)", background: data.mode === "pdf" ? "var(--terra-light)" : "white" }}>
                <div className="w-10 h-10 rounded-[10px] flex items-center justify-center mb-3" style={{ background: "var(--terra-light)" }}>
                  <Upload className="w-5 h-5" style={{ color: "var(--terra)" }} />
                </div>
                <div className="text-[14px] font-medium mb-1" style={{ color: "var(--noche)" }}>Desde archivo</div>
                <div className="text-[12px] text-muted-foreground">PDF, Word, Excel o texto — la IA extrae automáticamente nombre, días y ciudades.</div>
              </button>
            </div>
          </div>
        );

      // ── STEP 2: Datos base ──────────────────────────────────────────────────
      case 2:
        return (
          <div className="space-y-4">
            <div>
              <h2 className="text-[17px] font-medium mb-1" style={{ color: "var(--noche)" }}>
                {data.mode === "pdf" ? "Subir archivo" : "Datos del itinerario"}
              </h2>
              <p className="text-[13px] text-muted-foreground">
                {data.mode === "pdf"
                  ? "Sube el programa y la IA rellenará los campos automáticamente."
                  : "Define el nombre, duración y características del itinerario."}
              </p>
            </div>

            {/* PDF upload block */}
            {data.mode === "pdf" && (
              <div className="space-y-3">
                <input ref={fileInputRef} type="file" accept=".pdf,.txt,.doc,.docx,.md,.xlsx" className="hidden" onChange={handleFileChange} />
                {!pdfFile ? (
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full p-8 rounded-[12px] border-2 border-dashed text-center transition-all hover:bg-[var(--arena)]"
                    style={{ borderColor: "var(--lg-border)" }}>
                    <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                    <div className="text-[13px] font-medium mb-0.5" style={{ color: "var(--noche)" }}>Haz clic para subir un archivo</div>
                    <div className="text-[11px] text-muted-foreground">PDF, Word, Excel o texto — máx. 10 MB</div>
                  </button>
                ) : (
                  <div className="p-4 rounded-[12px] border border-border flex items-center gap-3" style={{ background: "var(--arena)" }}>
                    <div className="w-9 h-9 rounded-[8px] flex items-center justify-center flex-shrink-0" style={{ background: "var(--red-light)" }}>
                      <FileText className="w-4 h-4" style={{ color: "var(--red)" }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[13px] font-medium truncate" style={{ color: "var(--noche)" }}>{pdfFile.name}</div>
                      <div className="text-[11px] text-muted-foreground">{(pdfFile.size / 1024).toFixed(0)} KB</div>
                    </div>
                    <button onClick={() => { setPdfFile(null); set({ parsedItinerary: null }); if (fileInputRef.current) fileInputRef.current.value = ""; }}>
                      <X className="w-4 h-4 text-muted-foreground hover:text-foreground" />
                    </button>
                  </div>
                )}

                {pdfFile && !data.parsedItinerary && (
                  <button
                    onClick={handleParsePdf}
                    disabled={isParsing}
                    className="w-full py-2.5 rounded-[8px] text-[13px] font-medium transition-colors flex items-center justify-center gap-2"
                    style={{ background: "var(--terra)", color: "var(--arena)", opacity: isParsing ? 0.7 : 1 }}>
                    {isParsing && <Loader2 className="w-4 h-4 animate-spin" />}
                    {isParsing ? "Analizando con IA…" : "Analizar con IA"}
                  </button>
                )}

                {data.parsedItinerary && (
                  <div className="p-4 rounded-[12px] border border-border" style={{ background: "var(--green-light)" }}>
                    <div className="flex items-center gap-2 mb-2">
                      <Check className="w-4 h-4" style={{ color: "var(--green)" }} />
                      <span className="text-[13px] font-medium" style={{ color: "var(--green)" }}>Estructura extraída</span>
                    </div>
                    <div className="text-[12px]" style={{ color: "var(--noche)" }}>
                      <strong>{data.parsedItinerary.name}</strong> · {data.parsedItinerary.numDays} días
                      {data.parsedItinerary.countries?.length ? ` · ${data.parsedItinerary.countries.join(", ")}` : ""}
                    </div>
                    {data.parsedItinerary.days.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-[#B2D9C3] max-h-48 overflow-y-auto space-y-1">
                        {data.parsedItinerary.days.map(d => (
                          <div key={d.dayNumber} className="text-[11px] min-w-0">
                            <div className="flex items-baseline gap-2 min-w-0">
                              <span className="shrink-0 font-medium w-10" style={{ color: "var(--green)" }}>Día {d.dayNumber}</span>
                              <span className="text-muted-foreground truncate min-w-0">
                                {d.title ?? [d.cityFrom, d.cityTo].filter(Boolean).join(" → ")}
                                {d.meals ? ` · 🍽 ${d.meals}` : ""}
                              </span>
                            </div>
                            {(d.hotel || (d.parsedActivities?.length ?? 0) > 0 || (d.dayNotes?.length ?? 0) > 0) && (
                              <div className="pl-12 flex flex-wrap items-center gap-1 mt-0.5">
                                {d.hotel && (
                                  <span className="px-1.5 py-0.5 rounded-[5px] text-[10px]" style={{ background: "var(--terra-light)", color: "var(--ocre)" }}>
                                    🏨 {d.hotel.name}
                                    {d.hotel.guaranteed === false ? " (o similar)" : ""}
                                    {d.hotel.alternatives?.length ? ` +${d.hotel.alternatives.length} alt.` : ""}
                                  </span>
                                )}
                                {d.hotel?.reviewManually && (
                                  <span className="px-1.5 py-0.5 rounded-[5px] text-[10px] font-medium" style={{ background: "var(--red-light)", color: "var(--red)" }}>
                                    ⚠ Revisar hotel
                                  </span>
                                )}
                                {(d.parsedActivities?.length ?? 0) > 0 && (
                                  <span className="px-1.5 py-0.5 rounded-[5px] text-[10px]" style={{ background: "#EDE9F8", color: "var(--indigo)" }}>
                                    ⚡ {d.parsedActivities!.length} actividad{d.parsedActivities!.length > 1 ? "es" : ""}
                                  </span>
                                )}
                                {(d.dayNotes?.length ?? 0) > 0 && (
                                  <span className="px-1.5 py-0.5 rounded-[5px] text-[10px]" style={{ background: "#FFF3E0", color: "var(--ocre)" }}>
                                    📌 {d.dayNotes!.length} nota{d.dayNotes!.length > 1 ? "s" : ""}
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {((data.parsedItinerary.tripNotes?.length ?? 0) > 0 || (data.parsedItinerary.recommendations?.length ?? 0) > 0 || (data.parsedItinerary.checklist?.length ?? 0) > 0) && (
                      <div className="mt-2 pt-2 border-t border-[#B2D9C3] flex flex-wrap gap-1.5 text-[10px]">
                        {(data.parsedItinerary.tripNotes?.length ?? 0) > 0 && (
                          <span className="px-1.5 py-0.5 rounded-[5px]" style={{ background: "#FFF3E0", color: "var(--ocre)" }}>
                            📌 {data.parsedItinerary.tripNotes!.length} nota{data.parsedItinerary.tripNotes!.length > 1 ? "s" : ""} del viaje
                          </span>
                        )}
                        {(data.parsedItinerary.recommendations?.length ?? 0) > 0 && (
                          <span className="px-1.5 py-0.5 rounded-[5px]" style={{ background: "var(--green-light)", color: "var(--green)" }}>
                            💡 {data.parsedItinerary.recommendations!.length} recomendacion{data.parsedItinerary.recommendations!.length > 1 ? "es" : ""}
                          </span>
                        )}
                        {(data.parsedItinerary.checklist?.length ?? 0) > 0 && (
                          <span className="px-1.5 py-0.5 rounded-[5px]" style={{ background: "#EDE9F8", color: "var(--indigo)" }}>
                            ✓ {data.parsedItinerary.checklist!.length} ítem{data.parsedItinerary.checklist!.length > 1 ? "s" : ""} de checklist
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Editable metadata (always shown, pre-filled from PDF if parsed) */}
            {(data.mode === "scratch" || data.parsedItinerary) && (
              <div className={`space-y-3 ${data.mode === "pdf" ? "pt-3 border-t border-border" : ""}`}>
                {data.mode === "pdf" && (
                  <div className="text-[11px] font-medium uppercase tracking-wide" style={{ color: "var(--text-ter)" }}>
                    Revisa y ajusta los datos extraídos
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[12px] font-medium block mb-1" style={{ color: "var(--noche)" }}>Nombre del itinerario *</label>
                    <Input
                      placeholder="Marruecos Imperial"
                      value={data.name}
                      onChange={e => set({ name: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="text-[12px] font-medium block mb-1" style={{ color: "var(--noche)" }}>Número de días *</label>
                    <Input
                      type="number"
                      placeholder="8"
                      value={data.numDays}
                      onChange={e => set({ numDays: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[12px] font-medium block mb-1" style={{ color: "var(--noche)" }}>Países (separados por coma)</label>
                    <Input placeholder="Marruecos, España" value={data.countries} onChange={e => set({ countries: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-[12px] font-medium block mb-1" style={{ color: "var(--noche)" }}>Dificultad</label>
                    <Select value={data.difficulty || "none"} onValueChange={v => set({ difficulty: v })}>
                      <SelectTrigger><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Sin definir</SelectItem>
                        <SelectItem value="easy">Fácil</SelectItem>
                        <SelectItem value="moderate">Moderado</SelectItem>
                        <SelectItem value="demanding">Exigente</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[12px] font-medium" style={{ color: "var(--noche)" }}>Descripción</label>
                    {descLoading && (
                      <span className="flex items-center gap-1 text-[11px]" style={{ color: "var(--indigo)" }}>
                        <Loader2 className="w-3 h-3 animate-spin" /> Generando…
                      </span>
                    )}
                  </div>
                  <Textarea
                    placeholder="Un recorrido por las ciudades imperiales de Marruecos…"
                    rows={2}
                    value={data.description}
                    onChange={e => set({ description: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[12px] font-medium block mb-1" style={{ color: "var(--noche)" }}>Meses recomendados</label>
                    <Input placeholder="Marzo, Abril, Octubre" value={data.recommendedMonths}
                      onChange={e => set({ recommendedMonths: e.target.value })} />
                  </div>
                  <div>
                    <label className="text-[12px] font-medium block mb-1" style={{ color: "var(--noche)" }}>Rango de precio</label>
                    <Select value={data.priceRange || "none"} onValueChange={v => set({ priceRange: v === "none" ? "" : v })}>
                      <SelectTrigger><SelectValue placeholder="Seleccionar" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Sin definir</SelectItem>
                        <SelectItem value="budget">Económico</SelectItem>
                        <SelectItem value="mid">Medio</SelectItem>
                        <SelectItem value="premium">Premium</SelectItem>
                        <SelectItem value="luxury">Lujo</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div>
                  <label className="text-[12px] font-medium block mb-1" style={{ color: "var(--noche)" }}>Etiquetas (separadas por coma)</label>
                  <Input placeholder="cultural, gastronomía, familia" value={data.tags}
                    onChange={e => set({ tags: e.target.value })} />
                </div>
              </div>
            )}
          </div>
        );

      // ── STEP 3: Días ────────────────────────────────────────────────────────
      case 3:
        return (
          <div className="space-y-3">
            <div>
              <h2 className="text-[17px] font-medium mb-1" style={{ color: "var(--noche)" }}>Hoteles y actividades por día</h2>
              <p className="text-[13px] text-muted-foreground">Opcional — puedes completarlo después desde el detalle del itinerario.</p>
            </div>

            {days.length === 0 ? (
              <div className="p-6 rounded-[12px] border border-border text-center" style={{ background: "var(--arena)" }}>
                <Hotel className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                <div className="text-[13px] font-medium mb-1" style={{ color: "var(--noche)" }}>Sin días definidos</div>
                <div className="text-[12px] text-muted-foreground">Vuelve al paso anterior y especifica el número de días.</div>
              </div>
            ) : (
              <div className="space-y-2 max-h-[440px] overflow-y-auto pr-1">
                {days.map(day => {
                  const isHotelOpen = inlineHotelDay === day.dayNumber;
                  const isActOpen = inlineActivityDay === day.dayNumber;
                  const assignedHotel = data.dayHotels[day.dayNumber];
                  const isTransit = !!data.dayTransitNights[day.dayNumber];
                  const dayActs = (data.dayActivities[day.dayNumber] ?? [])
                    .map(entry => {
                      const activity = activities?.find(a => a.id === entry.activityId);
                      return activity ? { activity, included: entry.included } : null;
                    })
                    .filter((a): a is { activity: NonNullable<typeof activities>[number]; included: boolean } => Boolean(a));

                  return (
                    <div key={day.dayNumber} className="rounded-[12px] border border-border overflow-hidden" style={{ background: "white" }}>
                      {/* Header */}
                      <div className="flex items-center gap-3 px-3 pt-3 pb-2">
                        <div
                          className="w-8 h-8 rounded-[8px] flex items-center justify-center flex-shrink-0 text-[12px] font-semibold"
                          style={{ background: "var(--terra-light)", color: "var(--terra)" }}>
                          {day.dayNumber}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-[12px] font-medium truncate" style={{ color: "var(--noche)" }}>
                            {day.cityTo ?? day.cityFrom ?? `Día ${day.dayNumber}`}
                          </div>
                          {(day.cityFrom && day.cityTo && day.cityFrom !== day.cityTo) && (
                            <div className="text-[11px]" style={{ color: "var(--text-ter)" }}>{day.cityFrom} → {day.cityTo}</div>
                          )}
                        </div>
                        {day.meals && (
                          <span className="flex-shrink-0 text-[10px] px-1.5 py-0.5 rounded-[5px]" style={{ background: "var(--green-light)", color: "var(--green)" }}>
                            🍽 {day.meals}
                          </span>
                        )}
                      </div>

                      {/* Parsed extraction hints */}
                      {(day.hotel || (day.parsedActivities?.length ?? 0) > 0 || (day.dayNotes?.length ?? 0) > 0) && (
                        <div className="px-3 pb-2 space-y-1">
                          {day.hotel && (
                            <div className="flex flex-wrap items-center gap-1 text-[11px]">
                              <span className="px-1.5 py-0.5 rounded-[5px]" style={{ background: "var(--terra-light)", color: "var(--ocre)" }}>
                                🏨 Detectado: {day.hotel.name}{day.hotel.guaranteed === false ? " (o similar)" : ""}
                              </span>
                              {day.hotel.reviewManually && (
                                <span className="px-1.5 py-0.5 rounded-[5px] font-medium" style={{ background: "var(--red-light)", color: "var(--red)" }}>
                                  ⚠ Revisar manualmente
                                </span>
                              )}
                              {(day.hotel.alternatives?.length ?? 0) > 0 && (
                                <span className="text-[10px]" style={{ color: "var(--text-ter)" }}>
                                  Alternativas: {day.hotel.alternatives!.join(", ")}
                                </span>
                              )}
                            </div>
                          )}
                          {(day.parsedActivities?.length ?? 0) > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {day.parsedActivities!.map((pa, i) => (
                                <span key={i} className="px-1.5 py-0.5 rounded-[5px] text-[10px]" style={{ background: "#EDE9F8", color: "var(--indigo)" }}>
                                  {pa.title}
                                  {pa.type ? ` · ${pa.type}` : ""}
                                  {pa.moment ? ` · ${pa.moment}` : ""}
                                </span>
                              ))}
                            </div>
                          )}
                          {(day.dayNotes?.length ?? 0) > 0 && (
                            <div className="space-y-0.5">
                              {day.dayNotes!.map((n, i) => (
                                <div key={i} className="text-[10px] px-1.5 py-0.5 rounded-[5px]" style={{ background: "#FFF3E0", color: "var(--ocre)" }}>
                                  📌 {n}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Hotel row */}
                      <div className="px-3 pb-2 flex items-center gap-2 border-t border-border/50 pt-2">
                        <Hotel className="w-3.5 h-3.5 flex-shrink-0" style={{ color: "var(--text-ter)" }} />
                        <div className="flex-1 min-w-0">
                          {isTransit ? (
                            <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded-full font-medium" style={{ background: "var(--indigo-light)", color: "var(--indigo)" }}>
                              <Plane className="w-3 h-3" /> Noche en transporte
                            </span>
                          ) : (
                            <Select
                              value={assignedHotel || "none"}
                              onValueChange={v => set({ dayHotels: { ...data.dayHotels, [day.dayNumber]: v === "none" ? "" : v } })}>
                              <SelectTrigger className="text-[12px] h-7 border-0 bg-transparent px-0 focus:ring-0 shadow-none w-full">
                                <SelectValue placeholder="Sin hotel asignado" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">Sin hotel</SelectItem>
                                {hotels?.map(h => (
                                  <SelectItem key={h.id} value={String(h.id)}>{h.name} · {h.city}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}
                        </div>
                        {!isTransit && (
                          <button
                            className="flex-shrink-0 text-[11px] font-medium flex items-center gap-0.5 px-2 py-1 rounded-[6px] transition-colors"
                            style={{ color: "var(--terra)", background: isHotelOpen ? "var(--terra-light)" : "transparent" }}
                            onClick={() => {
                              setInlineHotelDay(isHotelOpen ? null : day.dayNumber);
                              setInlineActivityDay(null);
                              setHotelSearchQ("");
                              setHotelLookupResults([]);
                              setNewHotelForm({ name: "", city: day.cityTo ?? day.cityFrom ?? "", country: "", address: "", phone: "", website: "" });
                            }}>
                            <Plus className="w-3 h-3" />{isHotelOpen ? "Cerrar" : "Nuevo"}
                          </button>
                        )}
                        <button
                          className="flex-shrink-0 text-[11px] font-medium flex items-center gap-1 px-2 py-1 rounded-[6px] transition-colors"
                          style={isTransit
                            ? { background: "var(--indigo)", color: "var(--arena)" }
                            : { background: "#F0EEF7", color: "var(--indigo)" }}
                          title="Marcar este día como noche en transporte (tren nocturno, vuelo, ferry…)"
                          onClick={() => {
                            const next = !isTransit;
                            set({
                              dayTransitNights: { ...data.dayTransitNights, [day.dayNumber]: next },
                              ...(next ? { dayHotels: { ...data.dayHotels, [day.dayNumber]: "" } } : {}),
                            });
                            if (next && isHotelOpen) setInlineHotelDay(null);
                          }}>
                          <Plane className="w-3 h-3" />
                          Noche en transporte
                        </button>
                      </div>

                      {/* AI Description row */}
                      <div className="px-3 pb-2 border-t border-border/50 pt-2">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[11px] font-medium" style={{ color: "var(--text-ter)" }}>Descripción del día</span>
                          <button
                            className="flex items-center gap-1 px-2 py-0.5 rounded-[6px] text-[11px] font-medium transition-colors"
                            style={{ background: "#EDE9F8", color: "var(--indigo)", opacity: aiSuggestingDay === day.dayNumber ? 0.7 : 1 }}
                            disabled={aiSuggestingDay === day.dayNumber}
                            onClick={() => handleSuggestDayDescription(day)}>
                            {aiSuggestingDay === day.dayNumber
                              ? <Loader2 className="w-3 h-3 animate-spin" />
                              : <Sparkles className="w-3 h-3" />}
                            {aiSuggestingDay === day.dayNumber ? "Generando…" : "✨ Sugerir"}
                          </button>
                        </div>
                        <Textarea
                          placeholder="Descripción opcional del día…"
                          rows={2}
                          className="text-[12px] resize-none"
                          value={data.dayDescriptions[day.dayNumber] ?? ""}
                          onChange={e => set({ dayDescriptions: { ...data.dayDescriptions, [day.dayNumber]: e.target.value } })}
                        />
                      </div>

                      {/* Activities row */}
                      <div className="px-3 pb-3 flex items-start gap-2">
                        <Zap className="w-3.5 h-3.5 flex-shrink-0 mt-1" style={{ color: "var(--text-ter)" }} />
                        <div className="flex-1 space-y-1">
                          {dayActs.map(({ activity: a, included }) => (
                            <div key={a.id} className="flex items-center gap-1.5 px-2 py-1 rounded-[8px]"
                              style={{ background: included ? "#EDE9F8" : "#EAF0EA" }}>
                              <span className="flex-1 min-w-0 truncate text-[11px] font-medium"
                                style={{ color: included ? "var(--indigo)" : "#4A6A4A" }}>
                                {a.name}
                              </span>
                              <div className="flex gap-1 flex-shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setDayActivityIncluded(day.dayNumber, a.id, true)}
                                  className="px-1.5 py-0.5 rounded-[5px] text-[10px] font-medium border transition-colors"
                                  style={{
                                    background: included ? "var(--indigo)" : "transparent",
                                    color: included ? "var(--arena)" : "var(--noche)",
                                    borderColor: included ? "var(--indigo)" : "var(--border)",
                                  }}>
                                  Incluida
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDayActivityIncluded(day.dayNumber, a.id, false)}
                                  className="px-1.5 py-0.5 rounded-[5px] text-[10px] font-medium border transition-colors"
                                  style={{
                                    background: !included ? "#4A6A4A" : "transparent",
                                    color: !included ? "#fff" : "var(--noche)",
                                    borderColor: !included ? "#4A6A4A" : "var(--border)",
                                  }}>
                                  Por libre
                                </button>
                              </div>
                              <button
                                onClick={() => removeDayActivity(day.dayNumber, a.id)}
                                className="opacity-60 hover:opacity-100 flex-shrink-0">
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          ))}
                          <button
                            className="text-[11px] font-medium flex items-center gap-0.5 px-2 py-0.5 rounded-full transition-colors"
                            style={{ color: "var(--indigo)", background: isActOpen ? "#EDE9F8" : "#F5F3FB" }}
                            onClick={() => {
                              setInlineActivityDay(isActOpen ? null : day.dayNumber);
                              setInlineHotelDay(null);
                              setActivitySearchQ("");
                              setNewActivityMode(false);
                            }}>
                            <Plus className="w-3 h-3" /> Actividad
                          </button>
                        </div>
                      </div>

                      {/* Inline hotel creation panel */}
                      {isHotelOpen && (
                        <div className="border-t border-border p-3 space-y-3" style={{ background: "#FAF8F5" }}>
                          <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--terra)" }}>
                            Buscar o crear hotel
                          </div>
                          <div className="flex gap-2">
                            <Input
                              placeholder="Nombre del hotel…"
                              value={hotelSearchQ}
                              onChange={e => setHotelSearchQ(e.target.value)}
                              onKeyDown={e => e.key === "Enter" && handleHotelLookup()}
                              className="h-8 text-[12px] flex-1"
                            />
                            <Button type="button" size="sm" className="h-8 text-[11px] gap-1 flex-shrink-0"
                              style={{ background: "var(--terra)", color: "white" }}
                              onClick={handleHotelLookup}
                              disabled={hotelLookupLoading || !hotelSearchQ.trim()}>
                              <Search className="w-3 h-3" />
                              {hotelLookupLoading ? "Buscando…" : "Buscar"}
                            </Button>
                          </div>
                          {hotelSearchDone && hotelLookupResults.length === 0 && (
                            <div className="text-[12px] py-1.5 px-2 rounded-[8px] text-center" style={{ background: "#FFF3E0", color: "var(--ocre)" }}>
                              Sin resultados — rellena el formulario manualmente
                            </div>
                          )}
                          {hotelLookupResults.length > 0 && (
                            <div className="space-y-1">
                              <div className="text-[11px]" style={{ color: "var(--text-ter)" }}>Selecciona para pre-rellenar:</div>
                              {hotelLookupResults.map((r, i) => (
                                <button key={i}
                                  onClick={() => setNewHotelForm({ name: r.name, city: r.city, country: r.country, address: r.address, phone: r.phone, website: r.website })}
                                  className="w-full text-left p-2 rounded-[8px] border border-border hover:border-[var(--terra)] text-[12px] transition-colors">
                                  <div className="font-medium" style={{ color: "var(--noche)" }}>{r.name}</div>
                                  <div style={{ color: "var(--text-ter)" }}>{r.city}{r.country ? `, ${r.country}` : ""}</div>
                                </button>
                              ))}
                            </div>
                          )}
                          <div className="space-y-2 pt-2 border-t border-border">
                            <div className="text-[11px] font-medium" style={{ color: "var(--text-ter)" }}>Datos del hotel</div>
                            <div className="grid grid-cols-3 gap-2">
                              <Input placeholder="Nombre *" value={newHotelForm.name}
                                onChange={e => setNewHotelForm(f => ({ ...f, name: e.target.value }))} className="h-7 text-[12px] col-span-3" />
                              <Input placeholder="Ciudad *" value={newHotelForm.city}
                                onChange={e => setNewHotelForm(f => ({ ...f, city: e.target.value }))} className="h-7 text-[12px]" />
                              <CountrySelectSmall value={newHotelForm.country} onChange={v => setNewHotelForm(f => ({ ...f, country: v }))} placeholder="País *" />
                              <Input placeholder="Teléfono" value={newHotelForm.phone}
                                onChange={e => setNewHotelForm(f => ({ ...f, phone: e.target.value }))} className="h-7 text-[12px]" />
                              <Input placeholder="Dirección" value={newHotelForm.address}
                                onChange={e => setNewHotelForm(f => ({ ...f, address: e.target.value }))} className="h-7 text-[12px] col-span-2" />
                              <Input placeholder="Web" value={newHotelForm.website}
                                onChange={e => setNewHotelForm(f => ({ ...f, website: e.target.value }))} className="h-7 text-[12px] col-span-3" />
                            </div>
                            <div className="flex justify-end">
                              <Button type="button" size="sm" className="h-7 text-[11px]"
                                style={{ background: "var(--terra)", color: "white" }}
                                disabled={!newHotelForm.name || !newHotelForm.city || !newHotelForm.country || creatingHotel}
                                onClick={() => handleCreateHotel(day.dayNumber)}>
                                {creatingHotel ? "Guardando…" : "Guardar hotel"}
                              </Button>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Inline activity picker panel */}
                      {isActOpen && (
                        <div className="border-t border-border p-3 space-y-2" style={{ background: "#F8F6FC" }}>
                          <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: "var(--indigo)" }}>
                            Añadir actividad
                          </div>
                          <Input
                            placeholder="Buscar en el catálogo…"
                            value={activitySearchQ}
                            onChange={e => setActivitySearchQ(e.target.value)}
                            className="h-7 text-[12px]"
                          />
                          {(() => {
                            const catalogue = activities ?? [];
                            const alreadyAdded = data.dayActivities[day.dayNumber] ?? [];
                            const alreadyAddedIds = alreadyAdded.map(e => e.activityId);
                            const filtered = catalogue
                              .filter(a => !activitySearchQ || a.name.toLowerCase().includes(activitySearchQ.toLowerCase()))
                              .filter(a => !alreadyAddedIds.includes(a.id))
                              .slice(0, 12);
                            if (catalogue.length === 0) {
                              return (
                                <div className="text-[12px] py-2 text-center rounded-[8px]" style={{ background: "#EDE9F8", color: "var(--indigo)" }}>
                                  Tu catálogo está vacío — crea una nueva actividad abajo
                                </div>
                              );
                            }
                            if (filtered.length === 0) {
                              return (
                                <div className="text-[11px] py-2 text-center" style={{ color: "var(--text-ter)" }}>
                                  {activitySearchQ ? `Sin coincidencias para "${activitySearchQ}"` : "Todas las actividades ya están añadidas"}
                                </div>
                              );
                            }
                            return (
                              <div className="max-h-36 overflow-y-auto space-y-0.5">
                                {filtered.map(a => (
                                  <button key={a.id}
                                    className="w-full text-left px-2 py-1.5 rounded-[6px] hover:bg-[#EDE9F8] text-[12px] transition-colors"
                                    style={{ color: "var(--noche)" }}
                                    onClick={() => {
                                      set({ dayActivities: { ...data.dayActivities, [day.dayNumber]: [...alreadyAdded, { activityId: a.id, included: true }] } });
                                    }}>
                                    {a.name}{a.city ? <span style={{ color: "var(--text-ter)" }}> · {a.city}</span> : null}
                                  </button>
                                ))}
                              </div>
                            );
                          })()}
                          {!newActivityMode ? (
                            <button
                              className="w-full text-[11px] font-medium py-1 rounded-[6px] flex items-center justify-center gap-1 transition-colors"
                              style={{ color: "var(--indigo)", background: "#EDE9F8" }}
                              onClick={() => setNewActivityMode(true)}>
                              <Plus className="w-3 h-3" /> Nueva actividad
                            </button>
                          ) : (
                            <div className="space-y-2 pt-2 border-t border-border">
                              <div className="text-[11px] font-medium" style={{ color: "var(--text-ter)" }}>Nueva actividad</div>
                              <Input placeholder="Nombre *" value={newActivityForm.name}
                                onChange={e => setNewActivityForm(f => ({ ...f, name: e.target.value }))} className="h-7 text-[12px]" />
                              <div className="grid grid-cols-2 gap-2">
                                <Input placeholder="Ciudad" value={newActivityForm.city}
                                  onChange={e => setNewActivityForm(f => ({ ...f, city: e.target.value }))} className="h-7 text-[12px]" />
                                <Select value={newActivityForm.category || "none"}
                                  onValueChange={v => setNewActivityForm(f => ({ ...f, category: v === "none" ? "" : v }))}>
                                  <SelectTrigger className="h-7 text-[12px]"><SelectValue placeholder="Categoría" /></SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="none">Sin categoría</SelectItem>
                                    <SelectItem value="cultural">Cultural</SelectItem>
                                    <SelectItem value="gastronomic">Gastronómica</SelectItem>
                                    <SelectItem value="adventure">Aventura</SelectItem>
                                    <SelectItem value="nature">Naturaleza</SelectItem>
                                    <SelectItem value="beach">Playa</SelectItem>
                                    <SelectItem value="city">Ciudad</SelectItem>
                                    <SelectItem value="excursion">Excursión</SelectItem>
                                    <SelectItem value="other">Otra</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="flex justify-end gap-2">
                                <Button type="button" variant="ghost" size="sm" className="h-6 text-[11px]"
                                  onClick={() => { setNewActivityMode(false); setNewActivityForm({ name: "", category: "", city: "" }); }}>
                                  Cancelar
                                </Button>
                                <Button type="button" size="sm" className="h-6 text-[11px]"
                                  style={{ background: "var(--indigo)", color: "white" }}
                                  disabled={!newActivityForm.name || creatingActivity}
                                  onClick={() => handleCreateActivity(day.dayNumber)}>
                                  {creatingActivity ? "…" : "Crear"}
                                </Button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );

      // ── STEP 4: Crear ───────────────────────────────────────────────────────
      case 4:
        return (
          <div className="space-y-4">
            <div>
              <h2 className="text-[17px] font-medium mb-1" style={{ color: "var(--noche)" }}>Listo para crear</h2>
              <p className="text-[13px] text-muted-foreground">Revisa el resumen y confirma la creación del itinerario.</p>
            </div>
            <div className="p-5 rounded-[14px] border border-border space-y-2" style={{ background: "var(--arena)" }}>
              <div className="text-[11px] font-medium uppercase tracking-wide mb-3" style={{ color: "var(--text-ter)" }}>Resumen del itinerario</div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px]">
                <span className="text-muted-foreground">Nombre</span>
                <span className="font-medium" style={{ color: "var(--noche)" }}>{data.name || "—"}</span>
                <span className="text-muted-foreground">Días</span>
                <span style={{ color: "var(--noche)" }}>{data.numDays || "—"}</span>
                <span className="text-muted-foreground">Países</span>
                <span style={{ color: "var(--noche)" }}>{data.countries || "—"}</span>
                {data.difficulty && data.difficulty !== "none" && (
                  <>
                    <span className="text-muted-foreground">Dificultad</span>
                    <span style={{ color: "var(--noche)" }}>
                      {{ easy: "Fácil", moderate: "Moderado", demanding: "Exigente" }[data.difficulty] ?? data.difficulty}
                    </span>
                  </>
                )}
                {data.description && (
                  <>
                    <span className="text-muted-foreground">Descripción</span>
                    <span className="text-[12px]" style={{ color: "var(--noche)" }}>{data.description.slice(0, 80)}{data.description.length > 80 ? "…" : ""}</span>
                  </>
                )}
                <span className="text-muted-foreground">Origen</span>
                <span style={{ color: "var(--noche)" }}>{data.mode === "pdf" ? "Desde archivo PDF" : "Desde cero"}</span>
              </div>

              {/* Days with hotels/activities assigned */}
              {days.length > 0 && (Object.keys(data.dayHotels).length > 0 || Object.keys(data.dayActivities).length > 0) && (
                <div className="pt-3 mt-1 border-t border-[var(--lg-border)]">
                  <div className="text-[11px] font-medium mb-1.5" style={{ color: "var(--text-ter)" }}>Días configurados</div>
                  <div className="space-y-0.5">
                    {days.map(day => {
                      const hotelId = data.dayHotels[day.dayNumber];
                      const hotel = hotelId ? hotels?.find(h => String(h.id) === hotelId) : null;
                      const actIds = data.dayActivities[day.dayNumber] ?? [];
                      if (!hotel && !actIds.length) return null;
                      return (
                        <div key={day.dayNumber} className="flex items-baseline gap-2 text-[12px]">
                          <span className="w-12 shrink-0 font-medium" style={{ color: "var(--terra)" }}>Día {day.dayNumber}</span>
                          <span style={{ color: "var(--noche)" }}>
                            {hotel ? `🏨 ${hotel.name}` : ""}
                            {hotel && actIds.length ? " · " : ""}
                            {actIds.length ? `⚡ ${actIds.length} actividad${actIds.length > 1 ? "es" : ""}` : ""}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
    }
  };

  // ── Shell ─────────────────────────────────────────────────────────────────
  return (
    <div className="p-6 max-w-2xl">
      <div className="flex items-center gap-2 mb-5">
        <button onClick={() => navigate("/itineraries")} className="text-[12px] text-muted-foreground hover:text-foreground">
          ← Volver a itinerarios
        </button>
      </div>

      <h1 className="text-xl font-medium mb-1" style={{ color: "var(--noche)" }}>Nuevo itinerario</h1>
      <p className="text-sm text-muted-foreground mb-6">Sigue los pasos para crear la plantilla de ruta.</p>

      <div className="bg-card border border-border rounded-[14px] shadow-sm p-6">
        <Stepper step={step} />

        <div className="min-h-[260px]">
          {renderStep()}
        </div>

        <div className="flex items-center justify-between pt-5 mt-5 border-t border-border">
          <button
            onClick={prevStep}
            disabled={step === 1}
            className="px-4 py-2 rounded-[8px] text-[13px] font-medium border transition-colors disabled:opacity-30"
            style={{ borderColor: "var(--lg-border)", color: "var(--text-sec)" }}>
            ← Anterior
          </button>
          <div className="flex items-center gap-2">
            {step < 4 && (
              <button
                onClick={nextStep}
                disabled={!canProceed()}
                className="px-5 py-2 rounded-[8px] text-[13px] font-medium transition-colors disabled:opacity-40 flex items-center gap-1.5"
                style={{ background: "var(--terra)", color: "var(--arena)" }}
                onMouseOver={e => { if (canProceed()) (e.currentTarget as HTMLButtonElement).style.background = "var(--ocre)"; }}
                onMouseOut={e => (e.currentTarget as HTMLButtonElement).style.background = "var(--terra)"}>
                Siguiente <ChevronRight className="w-4 h-4" />
              </button>
            )}
            {step === 4 && (
              <button
                onClick={handleCreate}
                disabled={isCreating || !data.name || !data.numDays}
                className="px-5 py-2 rounded-[8px] text-[13px] font-medium transition-colors disabled:opacity-40 flex items-center gap-1.5"
                style={{ background: "var(--terra)", color: "var(--arena)" }}>
                {isCreating ? (
                  <><Loader2 className="w-4 h-4 animate-spin" />Creando itinerario…</>
                ) : (
                  <>Crear itinerario <Check className="w-4 h-4" /></>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
