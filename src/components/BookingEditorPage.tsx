import { BookingType } from '../constants/eventTypes';
import React from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { EditorPage } from './ui/editor/Editor';
import BookingEditorForm from './BookingEditorForm';

interface Props {
  mode: 'create' | 'edit';
}

const toFiniteNumber = (value: string | null) => {
  if (value === null || value === '') return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
};

export function matchingBookingReturnPath(returnTo: string | null, routePrefix: string, bookingId: string, origin: string) {
  if (!returnTo) return null;
  try {
    const target = new URL(returnTo,origin);
    const joint = target.pathname === `${routePrefix}/payments/joint/new`;
    const scratchpad = new RegExp(`^${routePrefix}/payments/scratchpad/[a-f0-9]{24}$`,'i').test(target.pathname);
    if (target.origin !== origin || !joint && !scratchpad) return null;
    target.searchParams.set('createdBookingId',bookingId);
    if (scratchpad) target.searchParams.set('match','1');
    return target.pathname + target.search;
  } catch { return null; }
}

const BookingEditorPage: React.FC<Props> = ({ mode }) => {
  const navigate = useNavigate();
  const [saving,setSaving]=React.useState(false);
  const location = useLocation();
  const { bookingId } = useParams();
  const createPrefill = React.useMemo(() => {
    const params = new URLSearchParams(location.search);
    return {
      ...(params.get('paymentPlanEnabled') === 'false' ? { paymentPlanEnabled: false } : {}),
      clientId: params.get('clientId') || undefined,
      retreatId: params.get('retreatId') || undefined,
      paymentRequestId: params.get('paymentRequestId') || undefined,
      ...(Object.values(BookingType).includes(params.get('bookingType') as BookingType) ? { bookingType: params.get('bookingType') as BookingType } : {}),
      ...(params.get('ceremonyId') ? { ceremonyId: params.get('ceremonyId')! } : {}),
      ...(toFiniteNumber(params.get('ceremonyNumber')) !== undefined ? { ceremonyNumber: String(toFiniteNumber(params.get('ceremonyNumber'))) } : {}),
      totalAmount: toFiniteNumber(params.get('totalAmount')),
      amountPaid: toFiniteNumber(params.get('amountPaid')),
      currency: (params.get('currency') as 'EUR' | 'USD' | 'CZK' | 'PLN' | 'GBP' | null) || undefined,
      status: (params.get('status') as 'pending' | 'confirmed' | 'checked-in' | 'checked-out' | 'cancelled' | null) || undefined,
    };
  }, [location.search]);
  const routePrefix = React.useMemo(() => {
    const firstSegment = location.pathname.split('/').filter(Boolean)[0];
    return ['admin', 'medical', 'staff', 'user'].includes(firstSegment) ? `/${firstSegment}` : '';
  }, [location.pathname]);

  return (
    <EditorPage title={mode === 'edit' ? 'Edit booking' : 'Add booking'} busy={saving} onCancel={() => navigate(-1)}>
        <BookingEditorForm
          mode={mode}
          presentation="page"
          onSavingChange={setSaving}
          bookingId={bookingId}
          initialBookingData={createPrefill}
          onCancel={() => navigate(-1)}
          onSaved={(booking) => {
            const returnTo = new URLSearchParams(location.search).get('returnTo');
            const backToMatch = mode === 'create' && booking?._id ? matchingBookingReturnPath(returnTo,routePrefix,booking._id,window.location.origin) : null;
            if (backToMatch) { navigate(backToMatch); return; }
            if (mode === 'create' && createPrefill.paymentRequestId && booking?._id) { navigate(`${routePrefix}/bookings/${encodeURIComponent(booking._id)}`); return; }
            navigate(routePrefix ? `${routePrefix}/bookings` : '/bookings');
          }}
        />
    </EditorPage>
  );
};

export default BookingEditorPage;
