import React, { useEffect, useMemo, useState } from 'react';
import { Retreat } from '../types';
import { formatCalendarDate } from '../utils/dateFormat';
import { Modal } from './ui';
import EditorChoices from './ui/editor/EditorChoices';
import './ui/editor/Editor.css';

const reasons = [
  ['client_requested', 'Client requested'], ['illness', 'Illness'],
  ['missing_artifacts', 'Required artifacts not received'], ['medical_delay', 'Medical delay'],
  ['travel_problem', 'Travel problem'], ['administrative_change', 'Administrative change'], ['other', 'Other'],
];
const id = (value: any) => (typeof value === 'object' ? value?._id : value);
const code = (retreat: any) => retreat.code || retreat.retreatCode || retreat.name || 'Retreat';
const date = (value: any) => { const formatted = formatCalendarDate(value); return formatted === 'N/A' ? '—' : formatted; };
const availablePlaces = (retreat: any) => {
  const capacity = Number(retreat.capacity || 0);
  return capacity > 0 ? Math.max(0, capacity - Number(retreat.currentOccupancy || 0)) : null;
};

type Props = {
  hasPrimaryPaymentRequest?: boolean; currentRetreatId: string; currentRetreatStartDate?: string; retreats: Retreat[]; isAdmin?: boolean; saving: boolean; error?: string; onClose: () => void;
  onSubmit: (data: { targetRetreatId: string; reason: string; note: string; sendEmail: boolean; allowEarlierRetreat: boolean; clearPaymentRequest?: boolean }) => Promise<void>;
};

export default function BookingRescheduleDialog({ hasPrimaryPaymentRequest = false, currentRetreatId, currentRetreatStartDate, retreats, isAdmin = false, saving, error, onClose, onSubmit }: Props) {
  const [targetRetreatId, setTargetRetreatId] = useState('');
  const [reason, setReason] = useState('client_requested');
  const [note, setNote] = useState('');
  const [sendEmail, setSendEmail] = useState(false);
  const [clearPaymentRequest, setClearPaymentRequest] = useState(false);
  const [allowEarlierRetreat, setAllowEarlierRetreat] = useState(false);
  const currentRetreat: any = useMemo(() => retreats.find((retreat: any) => id(retreat) === currentRetreatId), [retreats, currentRetreatId]);
  const sourceStart = new Date(currentRetreatStartDate || currentRetreat?.startDate || 0).getTime();
  const options = useMemo(() => retreats
    .filter((retreat: any) => id(retreat) !== currentRetreatId && retreat.status !== 'cancelled'
      && new Date(retreat.endDate || retreat.startDate || 0).getTime() >= Date.now()
      && ((isAdmin && allowEarlierRetreat) || !Number.isFinite(sourceStart) || new Date(retreat.startDate).getTime() >= sourceStart))
    .sort((left: any, right: any) => new Date(left.startDate).getTime() - new Date(right.startDate).getTime()), [allowEarlierRetreat, currentRetreatId, isAdmin, retreats, sourceStart]);
  const selected: any = options.find((retreat: any) => id(retreat) === targetRetreatId);
  const selectedIsFull = selected && availablePlaces(selected) === 0;
  useEffect(() => { if (targetRetreatId && !selected) setTargetRetreatId(''); }, [selected, targetRetreatId]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void onSubmit({ targetRetreatId, reason, note, sendEmail, allowEarlierRetreat: isAdmin && allowEarlierRetreat, clearPaymentRequest: hasPrimaryPaymentRequest && clearPaymentRequest });
  };

  return (
    <form onSubmit={handleSubmit} noValidate style={{ '--booking-green': '#2c6657', '--booking-border': '#dbe3df' } as React.CSSProperties}>
      <Modal
        open
        onClose={onClose}
        title="Reschedule booking"
        size="lg"
        footer={<>
          <button type="button" onClick={onClose} disabled={saving} className="rounded border border-gray-300 px-4 py-2">Cancel</button>
          <button type="submit" disabled={saving || !targetRetreatId || note.trim().length < 2} className="rounded bg-[#2c6657] px-5 py-2 font-semibold text-white disabled:opacity-50">{saving ? 'Rescheduling…' : 'Confirm reschedule'}</button>
        </>}
      >
        <p className="text-sm text-gray-600">The booking price and completed payments stay the same. Documents, medical reviews and steps remain. Arrival and departure will change to the destination’s dates and times (Europe/Prague). Retreat-relative deadlines will be recalculated. Booster bookings move to the same ceremony number in the destination and retain a one-night stay.</p>
        {error && <div role="alert" className="mt-4 rounded border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700">{error}</div>}

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-gray-200 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Current stay</p>
            <p className="mt-1 font-semibold text-gray-900">{currentRetreat ? code(currentRetreat) : 'Current retreat'}</p>
            <p className="text-sm text-gray-600">{currentRetreat ? `${date(currentRetreat.startDate)} – ${date(currentRetreat.endDate)}` : '—'}</p>
          </div>
          <div className="rounded-xl border border-[#c6d4cd] bg-[#f1f7f4] p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-[#245848]">New stay</p>
            {selected ? (
              <>
                <p className="mt-1 font-semibold text-gray-900">{code(selected)}</p>
                <p className="text-sm text-gray-700">{date(selected.startDate)} – {date(selected.endDate)}</p>
                <p className="text-sm text-gray-600">Arrival: {selected.startTime || selected.dates?.startTime || '00:00'} · Departure: {selected.endTime || selected.dates?.endTime || '00:00'} (Europe/Prague)</p>
              </>
            ) : <p className="mt-1 text-sm text-gray-500">Select an available retreat below.</p>}
          </div>
        </div>

        {isAdmin && <label className="mt-5 flex items-start gap-3 rounded border border-amber-200 bg-amber-50 p-3 text-sm"><input type="checkbox" checked={allowEarlierRetreat} onChange={(event) => setAllowEarlierRetreat(event.target.checked)} /><span><strong>Show earlier retreat dates</strong><br /><span className="text-amber-800">Includes retreats before the booking’s current retreat, but never retreats that have already ended.</span></span></label>}
        <label className="mt-5 block text-sm font-semibold">Move to retreat
          <select required value={targetRetreatId} onChange={(event) => setTargetRetreatId(event.target.value)} className="mt-2 w-full rounded border border-gray-300 p-3">
            <option value="">Select an available retreat</option>
            {options.map((retreat: any) => {
              const places = availablePlaces(retreat); const full = places === 0;
              return <option key={id(retreat)} value={id(retreat)} disabled={full && !isAdmin}>{code(retreat)} · {date(retreat.startDate)} – {date(retreat.endDate)} · {full ? 'Full — admin override available' : places === null ? 'Capacity not set' : `${places} places open`}</option>;
            })}
          </select>
        </label>
        {selectedIsFull && <div role="alert" className="mt-3 rounded border border-amber-300 bg-amber-50 p-3 text-sm font-semibold text-amber-900">Warning: this retreat is full. Confirming will add the client above the retreat’s configured capacity.</div>}

        <div className="mt-5">
          <EditorChoices label="Reason" value={reason} onChange={setReason} required options={reasons.map(([value, label]) => ({ value, label }))} />
        </div>

        <label className="mt-4 block text-sm font-semibold">Internal note<textarea required minLength={2} rows={3} value={note} onChange={(event) => setNote(event.target.value)} className="mt-2 w-full rounded border border-gray-300 p-3" placeholder="Why is this booking being moved?" /></label>

        <div className="mt-4 space-y-3">
          {hasPrimaryPaymentRequest && <label className="flex items-start gap-3 rounded border border-gray-200 p-3 text-sm"><input type="checkbox" checked={clearPaymentRequest} onChange={(event) => setClearPaymentRequest(event.target.checked)} /><span><strong>Clear the primary payment request link</strong><br /><span className="text-gray-500">Keep issued requests, payments and receipts in the financial history. You can link a new request after moving.</span></span></label>}
          <label className="flex items-start gap-3 rounded border border-gray-200 p-3 text-sm"><input type="checkbox" checked={sendEmail} onChange={(event) => setSendEmail(event.target.checked)} /><span><strong>Send reschedule email after moving</strong><br /><span className="text-gray-500">Off by default. Enable only with permission to email this client.</span></span></label>
        </div>
      </Modal>
    </form>
  );
}
