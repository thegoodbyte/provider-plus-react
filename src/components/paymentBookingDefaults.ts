import { todayDateInputValue, toDateInputValue } from '../utils/dateFormat';

type Stay = { endDate?: string | Date; status?: string };
type Booking = {
  status?: string;
  checkOutDate?: string | Date;
  retreatId?: string | Stay;
  retreatDetails?: Stay;
  retreat?: Stay;
};

// A finished retreat can still have a confirmed booking. Keep it available
// for deliberate accounting work, but never use it to seed a new request.
export function canDefaultPaymentBooking(booking: Booking) {
  if (['cancelled', 'declined', 'moved', 'checked-out'].includes(String(booking.status).toLowerCase())) return false;
  const retreat = booking.retreatDetails || (typeof booking.retreatId === 'object' ? booking.retreatId : booking.retreat);
  const end = toDateInputValue(retreat?.endDate || booking.checkOutDate);
  return retreat?.status !== 'completed' && retreat?.status !== 'cancelled' && (!end || end >= todayDateInputValue());
}
