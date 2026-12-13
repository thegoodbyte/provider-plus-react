import React from 'react';
import { Link } from 'react-router-dom';
import { Retreat } from '../types';
import { authService } from '../services/authService';
import { countOccupyingRetreatBookings } from './RetreatsGrid.helpers';
import RetreatPaymentRequests from './RetreatPaymentRequests';
import './RetreatCallSummary.css';

/** The call overview shares the register's capacity rules; requests never reserve places. */
export default function RetreatCallSummary({ retreat, retreatId, bookings, routePrefix }: {
  retreat: Retreat; retreatId: string; bookings: Array<{ status?: string }>; routePrefix: string;
}) {
  const capacity = Number(retreat.capacity);
  const knownCapacity = Number.isFinite(capacity) && capacity > 0;
  const occupied = countOccupyingRetreatBookings(bookings);
  const places = knownCapacity ? Math.max(0, capacity - occupied) : null;
  const canManageRequests = ['admin', 'medical_staff'].includes(authService.getUser()?.role || '');

  return <div className="holistic-call-summary">
    <div className="holistic-call-actions">
      <div>
        <strong>{retreat.disabled ? 'Disabled · bookings closed' : places === null ? 'Capacity not configured' : places === 0 ? 'Full · no places open' : `${places} ${places === 1 ? 'place' : 'places'} open`}</strong>
        <span>{occupied} occupying bookings{knownCapacity ? ` / ${capacity} places` : ''}</span>
      </div>
      {canManageRequests && !retreat.disabled && <Link className="holistic-create-request" to={`/${routePrefix}/payment-requests/new?retreatId=${encodeURIComponent(retreatId)}`}>Create payment request</Link>}
    </div>
    {canManageRequests && <>
      <p className="holistic-call-note">Payment requests do not reserve places. Open a request to check its outstanding balance.</p>
      <RetreatPaymentRequests key={retreatId} retreatId={retreatId} routePrefix={routePrefix} />
    </>}
  </div>;
}
