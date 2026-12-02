import React, { useEffect, useState } from 'react';
import AppleButton from './AppleButton';
import { Link } from 'react-router-dom';
import { paymentRequestsApi } from '../services/api';
import type { PaymentRequest } from '../types';
import { requestBookingReferences } from './requestBookingState';

type RetreatRequest = Omit<PaymentRequest, 'clientId'> & {
  clientId: PaymentRequest['clientId'] | { firstName?: string; lastName?: string } | null;
  requestedAmount?: number;
};

const statuses = {
  overdue: { label: 'Overdue', priority: 0, style: 'bg-red-50 text-red-800' },
  sent: { label: 'Awaiting payment', priority: 1, style: 'bg-blue-50 text-blue-800' },
  pending: { label: 'Pending', priority: 2, style: 'bg-amber-50 text-amber-900' },
  paid: { label: 'Paid', priority: 3, style: 'bg-emerald-50 text-emerald-800' },
  cancelled: { label: 'Cancelled', priority: 4, style: 'bg-slate-100 text-slate-700' },
};
const unknownStatus = { label: 'Unknown', priority: 5, style: 'bg-slate-100 text-slate-700' };

export default function RetreatPaymentRequests({ retreatId, routePrefix = 'admin' }: { retreatId: string; routePrefix?: string }) {
  const [requests, setRequests] = useState<RetreatRequest[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setState('loading');
    paymentRequestsApi.getByRetreatFresh(retreatId).then(({ data }) => {
      if (!current) return;
      setRequests([...data].sort((a, b) =>
        (statuses[a.status]?.priority ?? unknownStatus.priority) -
        (statuses[b.status]?.priority ?? unknownStatus.priority)));
      setState('ready');
    }).catch(() => { if (current) setState('error'); });
    return () => { current = false; };
  }, [retreatId, attempt]);

  return (
    <section aria-label="Retreat payment requests" className="mb-6 rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-900">Payment requests</h2>
        <AppleButton variant="secondary" size="sm" type="button" onClick={() => setAttempt((value) => value + 1)}
          disabled={state === 'loading'} className="min-h-10 rounded-lg border border-slate-300 px-3 text-sm font-medium disabled:opacity-50">
          Refresh requests
        </AppleButton>
      </div>
      {state === 'loading' && <p role="status" className="mt-3 text-sm">Loading payment requests…</p>}
      {state === 'error' && <p role="alert" className="mt-3 text-sm text-red-800">Could not load payment requests. Try refreshing.</p>}
      {state === 'ready' && (requests.length ? (
        <ul className="mt-3 divide-y divide-slate-200 border-t border-slate-200">
          {requests.map((request) => {
            const status = statuses[request.status] || unknownStatus;
            const client = request.clientId;
            const clientName = client && typeof client === 'object'
              ? [client.firstName, client.lastName].filter(Boolean).join(' ')
              : '';
            const bookings = [...requestBookingReferences(request).entries()];
            const reference = request.display_id || request.invoiceNumber;
            return (
              <li key={request._id} className="grid min-w-0 grid-cols-2 gap-3 py-3 text-sm sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center">
                <div className="min-w-0 break-words">
                  {request._id && <Link className="font-semibold text-blue-800 underline" to={`/${routePrefix}/payment-requests/${encodeURIComponent(request._id)}`}>
                    {reference ? `PR #${reference}` : 'Open request'}
                  </Link>}
                  <div className="mt-1 text-slate-700">{clientName || 'Client unavailable'}</div>
                </div>
                <div className="min-w-0 break-words text-slate-700">
                  {bookings.length ? bookings.map(([bookingId, booking]) => (
                    <Link key={bookingId} className="block text-blue-800 underline" to={`/${routePrefix}/bookings/${encodeURIComponent(bookingId)}`}>
                      {booking?.bookingNumber ? `Booking #${booking.bookingNumber}` : 'Linked booking'}
                    </Link>
                  )) : 'No booking linked'}
                </div>
                <div>
                  <span className="block text-xs text-slate-600">Requested</span>
                  <strong className="tabular-nums">{Number.isFinite(request.requestedAmount)
                    ? `${request.requestedAmount!.toLocaleString(undefined, { maximumFractionDigits: 2 })} ${request.currency}` : '—'}</strong>
                </div>
                <div><span className={`inline-block rounded-full px-2.5 py-1 text-xs font-semibold ${status.style}`}>{status.label}</span></div>
              </li>
            );
          })}
        </ul>
      ) : <p className="mt-3 text-sm text-slate-600">No payment requests for this retreat.</p>)}
    </section>
  );
}
