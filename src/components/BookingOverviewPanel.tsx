import { MONEY_CURRENCIES } from '../config/moneyCurrencies';
import React, { useEffect, useMemo, useState } from 'react';
import { RefreshCw, CheckCircle2, Clock3 } from 'lucide-react';
import AppleButton from './AppleButton';
import { Card as SurfaceCard } from './ui';
import './BookingOverviewCompact.css';
import CurrencyDisplay from './CurrencyDisplay';
import { paymentsApi } from '../services/api';
import { useBookingRequirements } from './useBookingRequirements';
import { confirmationState } from './bookingStatusSelectors';
import { formatCalendarDate, parseCalendarDate } from '../utils/dateFormat';
import { BookingType } from '../constants/eventTypes';

export const formatBookingDate = (date?: string | Date) => {
  if (!date) return 'N/A';
  const value = new Date(typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T12:00:00Z` : date);
  return Number.isNaN(value.getTime()) ? 'N/A' : value.toLocaleDateString('en-US', {timeZone:'Europe/Prague',year:'numeric',month:'short',day:'numeric'});
};
export const formatHistoryDateTime = (date?: string | Date) => { if (!date) return 'N/A'; const value = new Date(date); if (Number.isNaN(value.getTime())) return 'N/A'; return value.toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); };
export const retreatTown = (retreat: any) => String(retreat?.location_town || retreat?.locationTown || retreat?.generalTown || retreat?.general_town || retreat?.house?.generalTown || retreat?.house?.general_town || retreat?.house?.city || retreat?.houseId?.generalTown || retreat?.houseId?.general_town || retreat?.houseId?.city || retreat?.location || '').trim();
export { sentConfirmationStep } from './bookingStatusSelectors';

type Props = { refreshKey?: number; bookingId: string; booking: any; client: any; retreat: any; clientName: string; bookingTypeCode: string; retreatCode: string; retreatAddress: string; onEditClient: () => void; onBookingRefresh: () => void; onOpenTab?: (tab: 'payments' | 'requirements' | 'medical') => void; onSendConfirmation?: () => void; };
const objectId = (value: any) => typeof value === 'object' ? value?._id || value?.id : value;
const dateValue = (retreat: any, edge: 'startDate' | 'endDate', booking?: any) => {
  if (booking?.bookingType === BookingType.BOOSTER) {
    const candidates = edge === 'startDate'
      ? [booking.boosterStartDate, booking.booster_start_date, booking.arrivalDate, booking.arrival_date, booking.checkInDate, booking.check_in_date, booking.startDate, booking.ceremonyId?.date]
      : [booking.boosterEndDate, booking.booster_end_date, booking.departureDate, booking.departure_date, booking.checkOutDate, booking.check_out_date, booking.endDate, booking.boosterCheckoutDate];
    const value = candidates.find(Boolean);
    if (value) return value;
  }
  return retreat?.[edge] || retreat?.dates?.[edge];
};
const timeValue = (retreat: any, edge: 'startTime' | 'endTime', booking?: any) => {
  if (booking?.bookingType === BookingType.BOOSTER) {
    const candidates = edge === 'startTime'
      ? [booking.boosterStartTime, booking.booster_start_time, booking.arrivalTime, booking.arrival_time, booking.checkInTime, booking.check_in_time, booking.startTime, booking.ceremonyId?.startTime]
      : [booking.boosterEndTime, booking.booster_end_time, booking.departureTime, booking.departure_time, booking.checkOutTime, booking.check_out_time, booking.endTime, booking.ceremonyId?.endTime];
    const value = candidates.find(Boolean);
    if (value) return value;
  }
  return retreat?.[edge] || retreat?.dates?.[edge] || '';
};
export const bookingStartDays = (value: string | Date | undefined, now = new Date()) => {
  const date = parseCalendarDate(value);
  if (!date) return null;
  const day = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((day(date) - day(now)) / 86400000);
};

const BookingOverviewPanel: React.FC<Props> = ({ bookingId, booking, client, retreat, clientName, retreatCode, retreatAddress, onEditClient, onOpenTab, onSendConfirmation, refreshKey = 0 }) => {
  const clientId = objectId(client); const retreatId = objectId(retreat);
  const requirements = useBookingRequirements({ bookingId, clientId, retreatId, refreshKey });
  const confirmation = useMemo(() => confirmationState(booking, requirements.items), [booking, requirements.items]);
  const confirmationSent = confirmation.sent; const confirmationSentAt = confirmation.sentAt;
  const medicalRows = requirements.rows.filter(row => ['ekg', 'liver'].includes(row.key));
  const clinicalAccepted = (row: any) => row.required === false || (row.key === 'ekg'
    ? row.canonicalState === 'accepted'
    : Boolean(row.latestReview && ['approved','completed'].includes(row.latestReview.status) && ['approved','OK'].includes(row.latestReview.decision || row.latestReview.reviewDecision || row.latestReview.status)));
  const medicalKnown = !requirements.loading && !requirements.error && ['ekg', 'liver'].every(key => medicalRows.some(row => row.key === key));
  const medicallyCleared = medicalKnown && medicalRows.every(clinicalAccepted);
  const medicalPending = medicalRows.filter(row => !clinicalAccepted(row)).map(row => row.label);
  const contract = requirements.rows.find(row => row.key === 'contract');
  const contractSigned = !requirements.loading && !requirements.error && Boolean(contract?.satisfied);

  const start = dateValue(retreat, 'startDate', booking); const end = dateValue(retreat, 'endDate', booking);
  const startTime = timeValue(retreat, 'startTime', booking); const endTime = timeValue(retreat, 'endTime', booking);
  const startIn = bookingStartDays(start);
  const checkIn = start; const checkOut = end;
  const confirmationLabel = confirmationSent ? 'Confirmation sent' : requirements.loading ? 'Checking confirmation…' : requirements.error ? 'Confirmation unavailable' : 'Confirmation not sent';

  const [summary, setSummary] = useState<{ currency: string; price: number; netPaid: number; balance: number; overpayment: number; sourceState: string; paidInFull: boolean; refunded?: number } | null>(null);
  const [summaryError, setSummaryError] = useState('');
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryAttempt, setSummaryAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setSummaryLoading(true); setSummaryError(''); setSummary(null);
    paymentsApi.getFinancialSummary(bookingId).then(({ data }) => {
      if (!active) return;
      if (!data || typeof data.paidInFull !== 'boolean' || !['verified_ledger', 'missing_conversion', 'unreconciled_history'].includes(data.sourceState) || !MONEY_CURRENCIES.includes(data.currency) || !['price', 'netPaid', 'balance', 'overpayment'].every(key => typeof data[key] === 'number' && Number.isFinite(data[key])) || ['price', 'balance', 'overpayment'].some(key => data[key] < 0)) {
        throw new Error('Unavailable financial summary');
      }
      setSummary(data);
    }).catch(() => { if (active) setSummaryError('Financial summary unavailable.'); }).finally(() => { if (active) setSummaryLoading(false); });
    return () => { active = false; };
  }, [bookingId, refreshKey, summaryAttempt]);
  const isPaidInFull = Boolean(summary && summary.price > 0 && summary.sourceState === 'verified_ledger' && summary.paidInFull);


  const paymentDetail = summaryLoading ? 'Checking payment…' : summaryError || !summary ? 'Financial summary unavailable.'
    : summary.sourceState !== 'verified_ledger' ? 'Payment history needs reconciliation. Open payments to review.'
    : summary.price === 0 ? 'No booking price recorded' : isPaidInFull ? summary.overpayment > 0 ? 'Paid in full · credit available' : 'Paid in full' : 'Balance due';
  const tiles = [
    { label: 'Paid', ok: isPaidInFull, tab: 'payments' as const, detail: <>{paymentDetail}{summary && summary.sourceState === 'verified_ledger' && summary.price > 0 && (summary.overpayment > 0 || !isPaidInFull) && <> · <CurrencyDisplay amount={summary.overpayment || summary.balance} currency={summary.currency as any} showUSD={false} /></>}</> },
    { label: 'Medically cleared', ok: medicallyCleared, tab: 'medical' as const, detail: requirements.loading ? 'Checking…' : requirements.error || !medicalKnown ? 'Medical status unavailable' : medicallyCleared ? 'Entry EKG and liver panel accepted' : `Review needed${medicalPending.length ? ' · ' + medicalPending.join(', ') : ''}` },
    { label: 'Contract signed', ok: contractSigned, tab: 'requirements' as const, detail: requirements.loading ? 'Checking…' : requirements.error || !contract ? 'Contract status unavailable' : contractSigned ? 'Signed' : 'Not signed yet' },
    { label: 'Confirmation sent', ok: confirmationSent, tab: 'requirements' as const, detail: confirmationSent ? confirmationSentAt ? `Last sent ${formatHistoryDateTime(confirmationSentAt)}.` : 'Booking confirmation sent.' : confirmationLabel },
  ];
  return <section role="region" aria-label="Booking overview" className="booking-compact-overview">
    <SurfaceCard>
      <header className="booking-compact-heading"><div><p>{booking?.bookingType === BookingType.BOOSTER ? 'Booster stay' : 'Retreat stay'}</p><h2>{clientName}</h2><p>{retreatCode} · {formatBookingDate(checkIn)}{startTime ? ` · ${startTime}` : ''} – {formatBookingDate(checkOut)}{endTime ? ` · ${endTime}` : ''}</p></div><span className="booking-start-countdown">{startIn === null ? 'Date unavailable' : startIn < 0 ? `Started ${Math.abs(startIn)}d ago` : startIn === 0 ? 'Starts today' : `Starts in ${startIn}d`}</span></header>
      <div className="booking-readiness-tiles">{tiles.map(tile => <AppleButton key={tile.label} variant="secondary" className={`booking-readiness-tile ${tile.ok ? 'is-ready' : 'is-pending'}`} disabled={!onOpenTab} onClick={() => onOpenTab?.(tile.tab)}><span aria-hidden="true">{tile.ok ? <CheckCircle2/> : <Clock3/>}</span><span><strong>{tile.label}</strong><span>{tile.detail}</span></span></AppleButton>)}</div>
      <div className="booking-compact-actions"><AppleButton size="sm" variant="secondary" aria-label="Refresh payment summary" onClick={() => setSummaryAttempt(value => value + 1)} disabled={summaryLoading}><RefreshCw size={14}/> Refresh payments</AppleButton><AppleButton size="sm" variant="secondary" disabled={requirements.loading} onClick={requirements.reload}>Refresh requirements</AppleButton><AppleButton size="sm" disabled={!onSendConfirmation || requirements.loading || Boolean(requirements.error)} onClick={onSendConfirmation}>{confirmationSent ? 'Send again' : 'Send confirmation'}</AppleButton></div>
      {summaryError && <div role="alert">{summaryError}<AppleButton size="sm" variant="secondary" onClick={() => setSummaryAttempt(value => value + 1)}>Retry payment summary</AppleButton></div>}
      {requirements.error && <div role="alert">{requirements.error}<AppleButton size="sm" variant="secondary" onClick={requirements.reload}>Retry requirements</AppleButton></div>}
    </SurfaceCard>
    <SurfaceCard><div className="booking-compact-contact"><div><strong>{clientName}</strong><p>{client?.email ? <a href={`mailto:${client.email}`}>{client.email}</a> : 'Email not recorded'} · {client?.phone ? <a href={`tel:${client.phone}`}>{client.phone}</a> : 'Phone not recorded'}</p></div><AppleButton variant="secondary" onClick={onEditClient}>Edit client</AppleButton></div></SurfaceCard>
  </section>;
};
export default BookingOverviewPanel;
