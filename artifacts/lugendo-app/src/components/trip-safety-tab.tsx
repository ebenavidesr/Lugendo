import { useGetMyTripTravelAdvisories } from "@workspace/api-client-react";
import { OfflineNotice } from "@/components/offline-banner";
import { useOffline } from "@/lib/offline";
import { TripSafetyAdvisories } from "@/components/trip-safety-advisories";

interface TripSafetyTabProps {
  tripId: number;
}

export function TripSafetyTab({ tripId }: TripSafetyTabProps) {
  const { data, isLoading } = useGetMyTripTravelAdvisories(tripId);
  const offline = useOffline();

  if (offline && !isLoading && !data) return <OfflineNotice>Los avisos de seguridad se guardan al abrirlos con conexión. Ábrelos aquí cuando tengas red.</OfflineNotice>;

  return <TripSafetyAdvisories data={data} isLoading={isLoading} showMaucPromo={data?.international ?? false} />;
}
