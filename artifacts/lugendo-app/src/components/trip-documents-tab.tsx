import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  FileText, FileImage, File, Upload, Trash2, Download, Plane, Building2, Eye, ExternalLink, Users, Link2,
} from "lucide-react";
import {
  useListTripDocuments, useCreateTripDocument, useDeleteTripDocument,
  useAddTripDocumentShares, useRemoveTripDocumentShare,
  useListTripMembers, getListTripMembersQueryKey,
  getTripDocumentDownloadUrl,
} from "@workspace/api-client-react";
import type { TripDocument, TravelerTripDetail } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/hooks/use-auth";
import { OfflineDocumentsCard } from "@/components/offline-documents-card";
import { OfflineNotice } from "@/components/offline-banner";
import { offlineSupported, readSavedDocument, savedDocumentIds, useOffline } from "@/lib/offline";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { ResourceSharePanel } from "@/components/resource-share-panel";
import { TripLinksSection } from "@/components/trip-links-section";

const PdfViewer = lazy(() => import("@/components/pdf-viewer"));

// En un ordenador, el visor del navegador (buscar, imprimir); en táctiles, el nuestro.
const hasNativePdfViewer = navigator.pdfViewerEnabled === true && window.matchMedia("(hover: hover) and (pointer: fine)").matches;

function getMimeIcon(mimeType: string) {
  if (mimeType.startsWith("image/")) return FileImage;
  if (mimeType === "application/pdf") return FileText;
  return File;
}

function isPreviewable(mimeType: string) {
  return mimeType.startsWith("image/") || mimeType === "application/pdf";
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "numeric" });
}

function FlightCard({ label, airline, flightNumber, flightTime, reservationCode }: {
  label: string;
  airline?: string | null;
  flightNumber?: string | null;
  flightTime?: string | null;
  reservationCode?: string | null;
}) {
  if (!airline && !flightNumber && !reservationCode) return null;
  return (
    <div className="p-4 rounded-[22px] bg-card space-y-2">
      <div className="flex items-center gap-2 mb-1">
        <Plane className="w-4 h-4" style={{ color: "var(--indigo)" }} />
        <span className="text-[15px] font-medium text-muted-foreground">{label}</span>
      </div>
      <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[15px]">
        {airline && (
          <>
            <span className="text-muted-foreground">Aerolínea</span>
            <span className="font-medium" style={{ color: "var(--noche)" }}>{airline}</span>
          </>
        )}
        {flightNumber && (
          <>
            <span className="text-muted-foreground">Vuelo</span>
            <span className="font-medium" style={{ color: "var(--noche)" }}>{flightNumber}</span>
          </>
        )}
        {flightTime && (
          <>
            <span className="text-muted-foreground">Hora</span>
            <span className="font-medium" style={{ color: "var(--noche)" }}>{flightTime}</span>
          </>
        )}
        {reservationCode && (
          <>
            <span className="text-muted-foreground">Reserva</span>
            <span className="font-medium font-mono" style={{ color: "var(--terra)" }}>{reservationCode}</span>
          </>
        )}
      </div>
    </div>
  );
}

interface TripDocumentsTabProps {
  tripId: number;
  trip: TravelerTripDetail;
}

interface PreviewState {
  doc: TripDocument;
  url: string;
  /** Presente cuando se abre la copia guardada en el dispositivo. */
  file?: Blob;
}

export function TripDocumentsTab({ tripId, trip }: TripDocumentsTabProps) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const { user } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [previewingId, setPreviewingId] = useState<number | null>(null);
  const [preview, setPreview] = useState<PreviewState | null>(null);
  const [showShareAllDialog, setShowShareAllDialog] = useState(false);
  const [isSharingAll, setIsSharingAll] = useState(false);
  const [subTab, setSubTab] = useState<"documents" | "links">("documents");

  const { data: documents, isLoading } = useListTripDocuments(tripId);
  const offline = useOffline();
  const [savedIds, setSavedIds] = useState<Set<number>>(new Set());
  const refreshSaved = useCallback(
    () => savedDocumentIds(tripId).then(setSavedIds).catch(() => {}),
    [tripId],
  );
  // También al cambiar la lista: lo que ya no está en ella se borra del dispositivo.
  useEffect(() => { void refreshSaved(); }, [refreshSaved, documents]);

  // La copia guardada se enseña con una URL temporal que hay que liberar al cerrar.
  const previewUrl = preview?.file ? preview.url : null;
  useEffect(() => (previewUrl ? () => URL.revokeObjectURL(previewUrl) : undefined), [previewUrl]);

  const createDoc = useCreateTripDocument();
  const deleteDoc = useDeleteTripDocument();
  const addShares = useAddTripDocumentShares();
  const removeShare = useRemoveTripDocumentShare();
  const membersQuery = useListTripMembers(tripId, {
    query: { queryKey: getListTripMembersQueryKey(tripId) },
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: [`/api/me/trips/${tripId}/documents`] });

  const handleAddShares = (doc: TripDocument, travelerIds: number[], shareWithAll?: boolean) => {
    addShares.mutate(
      { tripId, documentId: doc.id, data: { travelerIds, shareWithAll } },
      {
        onSuccess: invalidate,
        onError: () => toast({ variant: "destructive", title: "No se pudo compartir el documento" }),
      },
    );
  };

  const handleRemoveShare = (doc: TripDocument, travelerId: number) => {
    removeShare.mutate(
      { tripId, documentId: doc.id, travelerId },
      {
        onSuccess: () => { invalidate(); toast({ title: "Documento actualizado" }); },
        onError: () => toast({ variant: "destructive", title: "No se pudo actualizar la compartición" }),
      },
    );
  };

  const hasOutbound = !!(trip.airline || trip.flightNumber || trip.reservationCode);
  const hasReturn = !!(trip.returnAirline || trip.returnFlightNumber || trip.returnReservationCode);
  const hasFlightInfo = hasOutbound || hasReturn;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    setIsUploading(true);
    try {
      const urlRes = await fetch("/api/storage/uploads/request-url", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: file.name,
          size: file.size,
          contentType: file.type || "application/octet-stream",
        }),
      });
      if (!urlRes.ok) throw new Error("No se pudo obtener la URL de subida");
      const { uploadURL, objectPath } = await urlRes.json() as { uploadURL: string; objectPath: string };

      const uploadRes = await fetch(uploadURL, {
        method: "PUT",
        body: file,
        headers: { "Content-Type": file.type || "application/octet-stream" },
      });
      if (!uploadRes.ok) throw new Error("Error al subir el archivo");

      createDoc.mutate(
        {
          tripId,
          data: {
            filename: file.name,
            mimeType: file.type || "application/octet-stream",
            storageKey: objectPath,
          },
        },
        {
          onSuccess: () => {
            invalidate();
            toast({ title: `"${file.name}" subido correctamente` });
          },
          onError: () => toast({ variant: "destructive", title: "Error al registrar el documento" }),
          onSettled: () => setIsUploading(false),
        }
      );
    } catch (err) {
      toast({ variant: "destructive", title: (err as Error).message ?? "Error al subir el archivo" });
      setIsUploading(false);
    }
  };

  const handleDelete = (doc: TripDocument) => {
    if (!window.confirm(`¿Eliminar "${doc.filename}"?`)) return;
    setDeletingId(doc.id);
    deleteDoc.mutate(
      { tripId, documentId: doc.id },
      {
        onSuccess: () => { invalidate(); toast({ title: "Documento eliminado" }); },
        onError: () => toast({ variant: "destructive", title: "Error al eliminar" }),
        onSettled: () => setDeletingId(null),
      }
    );
  };

  const handleDownload = async (doc: TripDocument) => {
    setDownloadingId(doc.id);
    try {
      const file = await readSavedDocument(doc);
      const href = file ? URL.createObjectURL(file) : (await getTripDocumentDownloadUrl(tripId, doc.id)).signedUrl;
      if (file) setTimeout(() => URL.revokeObjectURL(href), 60_000);
      const a = document.createElement("a");
      a.href = href;
      a.download = doc.filename;
      if (!file) a.target = "_blank";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch {
      toast({ variant: "destructive", title: offline ? "Este documento no está guardado en este dispositivo" : "No se pudo obtener el enlace de descarga" });
    } finally {
      setDownloadingId(null);
    }
  };

  const handlePreview = async (doc: TripDocument) => {
    if (!isPreviewable(doc.mimeType)) {
      return handleDownload(doc);
    }
    setPreviewingId(doc.id);
    try {
      const file = await readSavedDocument(doc);
      if (file) { setPreview({ doc, url: URL.createObjectURL(file), file }); return; }
      const { signedUrl } = await getTripDocumentDownloadUrl(tripId, doc.id);
      setPreview({ doc, url: signedUrl });
    } catch {
      toast({ variant: "destructive", title: offline ? "Este documento no está guardado en este dispositivo" : "No se pudo abrir la vista previa" });
    } finally {
      setPreviewingId(null);
    }
  };

  const isAgencyUpload = (d: TripDocument) => ["admin", "manager", "agent", "advisor"].includes(d.uploaderRole);
  const agencyDocs = documents?.filter((d: TripDocument) => isAgencyUpload(d)) ?? [];
  const travelerDocs = documents?.filter((d: TripDocument) => !isAgencyUpload(d)) ?? [];

  // "Compartir todos" (#155 follow-up): only fills gaps -- documents where the owner deliberately
  // left someone out are left untouched, matching the per-document picker's semantics.
  const otherMembers = (membersQuery.data?.members ?? []).filter(m => m.id !== user?.id);
  const ownDocs = (documents as TripDocument[] | undefined)?.filter(d => d.userId === user?.id) ?? [];
  const docGaps = ownDocs
    .map(doc => ({
      doc,
      missing: otherMembers.filter(m => !(doc.sharedWith ?? []).some(s => s.id === m.id)),
    }))
    .filter(g => g.missing.length > 0);
  const affectedTravelerCount = new Set(docGaps.flatMap(g => g.missing.map(m => m.id))).size;
  const canShareAll = ownDocs.length > 0 && otherMembers.length > 0;

  const handleShareAll = async () => {
    setIsSharingAll(true);
    try {
      await Promise.all(docGaps.map(g => addShares.mutateAsync({
        tripId, documentId: g.doc.id, data: { travelerIds: g.missing.map(m => m.id), shareWithAll: true },
      })));
      invalidate();
      toast({ title: "Documentos compartidos" });
      setShowShareAllDialog(false);
    } catch {
      toast({ variant: "destructive", title: "No se pudieron compartir todos los documentos" });
    } finally {
      setIsSharingAll(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1 p-1 rounded-[10px] w-fit" style={{ background: "var(--arena)" }}>
        {([
          { key: "documents", label: "Documentos", icon: FileText },
          { key: "links", label: "Enlaces", icon: Link2 },
        ] as const).map(t => (
          <button
            key={t.key}
            onClick={() => setSubTab(t.key)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[15px] font-medium transition-colors"
            style={subTab === t.key
              ? { background: "var(--card)", color: "var(--noche)" }
              : { color: "var(--noche)", opacity: 0.6 }}
          >
            <t.icon className="w-3.5 h-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      {subTab === "links" && <TripLinksSection tripId={tripId} />}

      {subTab === "documents" && <>
      {hasFlightInfo && (
        <div className="space-y-2">
          <p className="text-[15px] font-medium text-muted-foreground">
            Información de vuelo
          </p>
          {hasOutbound && (
            <FlightCard
              label="Vuelo de ida"
              airline={trip.airline}
              flightNumber={trip.flightNumber}
              flightTime={trip.flightTime}
              reservationCode={trip.reservationCode}
            />
          )}
          {hasReturn && (
            <FlightCard
              label="Vuelo de vuelta"
              airline={trip.returnAirline}
              flightNumber={trip.returnFlightNumber}
              flightTime={trip.returnFlightTime}
              reservationCode={trip.returnReservationCode}
            />
          )}
        </div>
      )}

      {offlineSupported && import.meta.env.PROD && !!documents?.length && (
        <OfflineDocumentsCard tripId={tripId} documents={documents} savedIds={savedIds} onChange={refreshSaved} />
      )}

      {/* Agency-uploaded documents */}
      {!isLoading && agencyDocs.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Building2 className="w-3.5 h-3.5 text-muted-foreground" />
            <p className="text-[15px] font-medium text-muted-foreground">
              Documentos de la agencia
            </p>
          </div>
          <div className="space-y-2">
            {agencyDocs.map((doc: TripDocument) => {
              const Icon = getMimeIcon(doc.mimeType);
              const canPreview = isPreviewable(doc.mimeType);
              return (
                <div key={doc.id} className="flex items-center gap-3 p-3 rounded-[22px] bg-card">
                  <button
                    onClick={() => handlePreview(doc)}
                    disabled={previewingId === doc.id}
                    className="w-11 h-11 rounded-[10px] flex items-center justify-center shrink-0 transition-opacity disabled:opacity-50"
                    style={{ background: "rgba(61,47,107,0.08)" }}
                    title={canPreview ? "Ver documento" : "Descargar"}
                  >
                    <Icon className="w-4 h-4" style={{ color: "var(--indigo)" }} />
                  </button>
                  <button
                    onClick={() => handlePreview(doc)}
                    disabled={previewingId === doc.id}
                    className="flex-1 min-w-0 text-left disabled:opacity-50"
                  >
                    <div className="flex items-center gap-1.5 mb-0.5">
                      <p className="text-[15px] font-medium truncate" style={{ color: "var(--noche)" }}>
                        {doc.filename}
                      </p>
                      <span
                        className="shrink-0 text-[13px] font-semibold px-1.5 py-0.5 rounded-full "
                        style={{ background: "rgba(61,47,107,0.10)", color: "var(--indigo)" }}
                      >
                        Agencia
                      </span>
                    </div>
                    <p className="text-[13px] text-muted-foreground">{fmtDate(doc.createdAt)}{savedIds.has(doc.id) && " · Guardado"}</p>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    {canPreview && (
                      <button
                        onClick={() => handlePreview(doc)}
                        disabled={previewingId === doc.id}
                        className="p-2.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-accent transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Ver"
                      >
                        <Eye className={`w-4 h-4 ${previewingId === doc.id ? "animate-pulse" : ""}`} />
                      </button>
                    )}
                    <button
                      onClick={() => handleDownload(doc)}
                      disabled={downloadingId === doc.id}
                      className="p-2.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-accent transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Descargar"
                    >
                      <Download className={`w-4 h-4 ${downloadingId === doc.id ? "animate-pulse" : ""}`} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Traveler documents (own + shared-trip uploads from other travelers) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-[15px] font-medium" style={{ color: "var(--noche)" }}>
            Mis documentos
          </p>
          <div className="flex items-center gap-2">
            {canShareAll && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowShareAllDialog(true)}
                className="h-11 gap-1.5 text-[15px]"
                style={{ borderColor: "var(--indigo)", color: "var(--indigo)" }}
              >
                <Users className="w-3.5 h-3.5" />
                Compartir todos
              </Button>
            )}
            <Button
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading || offline}
              style={{ background: "var(--terra)", color: "#fff" }}
              className="h-11 gap-1.5 text-[15px]"
            >
              <Upload className="w-3.5 h-3.5" />
              {isUploading ? "Subiendo…" : "Subir archivo"}
            </Button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="*/*"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>

        <Dialog open={showShareAllDialog} onOpenChange={setShowShareAllDialog}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle style={{ color: "var(--noche)" }}>Compartir todos tus documentos</DialogTitle>
            </DialogHeader>
            <p className="text-[15px] text-muted-foreground">
              {docGaps.length === 0
                ? "Ya has compartido todos tus documentos con todos los viajeros de este viaje."
                : `Vas a compartir ${docGaps.length} documento${docGaps.length === 1 ? "" : "s"} con ${affectedTravelerCount} viajero${affectedTravelerCount === 1 ? "" : "s"} que aún no ${affectedTravelerCount === 1 ? "tiene" : "tienen"} acceso a alguno de ellos. No se quitará a nadie de los documentos ya compartidos.`}
            </p>
            <DialogFooter>
              {docGaps.length === 0 ? (
                <Button size="sm" onClick={() => setShowShareAllDialog(false)}>Entendido</Button>
              ) : (
                <>
                  <Button size="sm" variant="outline" onClick={() => setShowShareAllDialog(false)} disabled={isSharingAll}>
                    Cancelar
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleShareAll}
                    disabled={isSharingAll}
                    style={{ background: "var(--terra)", color: "#fff" }}
                  >
                    {isSharingAll ? "Compartiendo…" : "Compartir"}
                  </Button>
                </>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {isLoading ? (
          <div className="space-y-2">
            <div className="h-14 bg-card rounded-[22px] animate-pulse" />
            <div className="h-14 bg-card rounded-[22px] animate-pulse" />
          </div>
        ) : !documents && offline ? (
          <OfflineNotice>La lista de documentos no está guardada en este dispositivo. La verás al recuperar la red.</OfflineNotice>
        ) : travelerDocs.length === 0 ? (
          <div
            className="bg-card rounded-[22px] p-8 text-center"
            style={{ background: "var(--arena)" }}
          >
            <FileText className="w-8 h-8 mx-auto mb-3" style={{ color: "var(--indigo)" }} />
            <p className="text-sm text-muted-foreground mb-4">
              Guarda aquí tu e-ticket, seguro de viaje o reservas de hotel
            </p>
            <Button
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading || offline}
              style={{ background: "var(--terra)", color: "#fff" }}
            >
              <Upload className="w-3.5 h-3.5 mr-1.5" />
              Subir archivo
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {travelerDocs.map((doc: TripDocument) => {
              const Icon = getMimeIcon(doc.mimeType);
              const canPreview = isPreviewable(doc.mimeType);
              const isOwn = doc.userId === user?.id;
              return (
                <div key={doc.id} className="flex flex-col gap-2 p-3 rounded-[22px] bg-card">
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => handlePreview(doc)}
                    disabled={previewingId === doc.id}
                    className="w-11 h-11 rounded-[10px] flex items-center justify-center shrink-0 transition-opacity disabled:opacity-50"
                    style={{ background: "rgba(61,47,107,0.08)" }}
                    title={canPreview ? "Ver documento" : "Descargar"}
                  >
                    <Icon className="w-4 h-4" style={{ color: "var(--indigo)" }} />
                  </button>
                  <button
                    onClick={() => handlePreview(doc)}
                    disabled={previewingId === doc.id}
                    className="flex-1 min-w-0 text-left disabled:opacity-50"
                  >
                    <p className="text-[15px] font-medium truncate" style={{ color: "var(--noche)" }}>
                      {doc.filename}
                    </p>
                    <p className="text-[13px] text-muted-foreground">{fmtDate(doc.createdAt)}{savedIds.has(doc.id) && " · Guardado"}</p>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    {canPreview && (
                      <button
                        onClick={() => handlePreview(doc)}
                        disabled={previewingId === doc.id}
                        className="p-2.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-accent transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Ver"
                      >
                        <Eye className={`w-4 h-4 ${previewingId === doc.id ? "animate-pulse" : ""}`} />
                      </button>
                    )}
                    <button
                      onClick={() => handleDownload(doc)}
                      disabled={downloadingId === doc.id}
                      className="p-2.5 rounded-full text-muted-foreground hover:text-foreground hover:bg-accent transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      title="Descargar"
                    >
                      <Download className={`w-4 h-4 ${downloadingId === doc.id ? "animate-pulse" : ""}`} />
                    </button>
                    {isOwn && (
                      <button
                        onClick={() => handleDelete(doc)}
                        disabled={deletingId === doc.id}
                        className="p-2.5 rounded-full text-muted-foreground hover:text-destructive hover:bg-accent transition-colors"
                        title="Eliminar"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
                <div className="pl-12">
                  <ResourceSharePanel
                    tripId={tripId}
                    isOwner={isOwn}
                    isRecipient={!isOwn}
                    sharedWith={doc.sharedWith ?? []}
                    sharedWithAll={doc.sharedWithAll}
                    currentUserId={user?.id}
                    isAdding={addShares.isPending}
                    isRemoving={removeShare.isPending}
                    onAdd={(travelerIds, shareWithAll) => handleAddShares(doc, travelerIds, shareWithAll)}
                    onRemove={(travelerId) => handleRemoveShare(doc, travelerId)}
                  />
                </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Preview dialog */}
      <Dialog open={!!preview} onOpenChange={(open) => { if (!open) setPreview(null); }}>
        <DialogContent
          className="w-full p-0 gap-0 overflow-hidden sm:max-w-4xl"
          style={{ maxHeight: "90svh" }}
        >
          <DialogHeader className="flex flex-row items-center justify-between px-4 py-3 border-b shrink-0">
            <DialogTitle className="text-[16px] font-medium truncate pr-4" style={{ color: "var(--noche)" }}>
              {preview?.doc.filename}
            </DialogTitle>
            <div className="flex items-center gap-1 shrink-0 pr-10">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => preview && handleDownload(preview.doc)}
                disabled={!!downloadingId}
                className="h-11 gap-1.5 text-[15px]"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Descargar</span>
              </Button>
            </div>
          </DialogHeader>

          <div data-pdf-scroll className="overflow-auto flex-1" style={{ maxHeight: "calc(90svh - 57px)" }}>
            {preview?.file && preview.doc.mimeType === "application/pdf" && !hasNativePdfViewer && (
              <Suspense fallback={<p role="status" className="p-8 text-center text-[17px]">Abriendo el documento…</p>}>
                <PdfViewer file={preview.file} />
              </Suspense>
            )}
            {preview?.doc.mimeType === "application/pdf" && (!preview.file || hasNativePdfViewer) && (
              <>
                {/* Desktop: inline iframe */}
                <iframe
                  src={preview.url}
                  className="hidden sm:block w-full border-0"
                  style={{ height: "calc(90svh - 57px)", minHeight: 400 }}
                  title={preview.doc.filename}
                />
                {/* Mobile: native open prompt (iOS Safari can't render PDF in iframe) */}
                <div className="flex sm:hidden flex-col items-center justify-center gap-4 p-8 text-center min-h-[260px]">
                  <div
                    className="w-16 h-16 rounded-[18px] flex items-center justify-center"
                    style={{ background: "rgba(61,47,107,0.10)" }}
                  >
                    <FileText className="w-8 h-8" style={{ color: "var(--indigo)" }} />
                  </div>
                  <div>
                    <p className="text-[15px] font-medium mb-1" style={{ color: "var(--noche)" }}>
                      {preview.doc.filename}
                    </p>
                    <p className="text-[15px] text-muted-foreground">
                      Abre el PDF en tu navegador para verlo o descargarlo
                    </p>
                  </div>
                  <a
                    href={preview.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-[16px] font-medium transition-opacity hover:opacity-90"
                    style={{ background: "var(--terra)", color: "#fff" }}
                  >
                    <ExternalLink className="w-4 h-4" />
                    Abrir PDF
                  </a>
                </div>
              </>
            )}
            {preview?.doc.mimeType.startsWith("image/") && (
              <div className="flex items-center justify-center p-4 min-h-[200px]">
                <img
                  src={preview.url}
                  alt={preview.doc.filename}
                  className="max-w-full max-h-full object-contain rounded-[8px]"
                  style={{ maxHeight: "calc(90svh - 89px)" }}
                />
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
      </>}
    </div>
  );
}
