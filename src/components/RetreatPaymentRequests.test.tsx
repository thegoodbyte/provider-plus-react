import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { paymentRequestsApi } from '../services/api';
import RetreatPaymentRequests from './RetreatPaymentRequests';

jest.mock('../services/api', () => ({ paymentRequestsApi: { getByRetreatFresh: jest.fn() } }));
const getRequests = paymentRequestsApi.getByRetreatFresh as jest.Mock;
const show = () => render(<MemoryRouter><RetreatPaymentRequests retreatId="retreat-a" /></MemoryRouter>);

beforeEach(() => getRequests.mockReset());

test('groups by request status without inferring payment from booking or the legacy amountPaid field', async () => {
  getRequests.mockResolvedValue({ data: [
    { _id: 'closed', status: 'cancelled', display_id: 1 },
    { _id: 'paid', status: 'paid', display_id: 2 },
    { _id: 'draft', status: 'pending', display_id: 3 },
    { _id: 'sent', status: 'sent', display_id: 4, amountPaid: 125,
      requestedAmount: 125, currency: 'PLN',
      participantBookings: [{ bookingId: { _id: 'booking', bookingNumber: 52 } }] },
  ] });
  show();
  const rows = await screen.findAllByRole('listitem');
  expect(rows.map(row => within(row).getAllByRole('link')[0].textContent))
    .toEqual(['PR #4', 'PR #3', 'PR #2', 'PR #1']);
  expect(rows[0]).toHaveTextContent('Awaiting payment');
  expect(within(rows[0]).getByRole('link', { name: 'Booking #52' })).toHaveAttribute('href', '/admin/bookings/booking');
  expect(rows[2]).toHaveTextContent('No booking linked');
  expect(rows[2]).toHaveTextContent('Paid');
});

test('allows an explicit refresh after an error and identifies the empty result', async () => {
  getRequests.mockRejectedValueOnce(new Error('Unavailable')).mockResolvedValueOnce({ data: [] });
  show();
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not load payment requests');
  fireEvent.click(screen.getByRole('button', { name: 'Refresh requests' }));
  expect(await screen.findByText('No payment requests for this retreat.')).toBeVisible();
  expect(getRequests).toHaveBeenLastCalledWith('retreat-a');
});
