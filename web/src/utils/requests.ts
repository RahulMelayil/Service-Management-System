import type { ServiceType } from '../api/types';

/** How a service type reads. CHARGEABLE is a paid service call, so it is shown as "Service". */
const LABELS: Record<ServiceType, string> = {
  CHARGEABLE: 'Service', SALE: 'Sale', WARRANTY: 'Warranty', OTHER: 'Other', AMC: 'AMC', INSTALLATION: 'Installation',
};
export const serviceTypeLabel = (t: string) => LABELS[t as ServiceType] ?? t;

/** The choices when logging a request. AMC is worked out from the customer's contract, so it is not picked by hand. */
export const SERVICE_TYPE_OPTIONS: { value: ServiceType; label: string }[] = [
  { value: 'CHARGEABLE', label: 'Service' },
  { value: 'SALE', label: 'Sale' },
  { value: 'WARRANTY', label: 'Warranty' },
  { value: 'OTHER', label: 'Other' },
];

/** How long a request has been waiting: "3d 4h", "5h 20m" or "12m". Stops counting once closed. */
export function ageOf(from: string, until?: string | null) {
  const mins = Math.max(0, Math.floor(((until ? new Date(until).getTime() : Date.now()) - new Date(from).getTime()) / 60_000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const label = d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${mins % 60}m` : `${mins}m`;
  return { label, days: d, mins };
}

/** A link that opens a position on a map. */
export const mapUrl = (lat: number | null, lng: number | null) => (lat != null && lng != null ? `https://www.google.com/maps?q=${lat},${lng}` : null);
