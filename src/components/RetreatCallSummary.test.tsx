import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { paymentRequestsApi } from '../services/api';
import { authService } from '../services/authService';
import RetreatHolisticView from './RetreatHolisticView';

jest.mock('../services/api', () => ({ paymentRequestsApi: { getByRetreatFresh: jest.fn() } }));
jest.mock('../services/authService', () => ({ authService: { getUser: jest.fn() } }));
const reads = paymentRequestsApi.getByRetreatFresh as jest.Mock;
const actor = authService.getUser as jest.Mock;
const props: any = {
  retreats: [{ _id: 'r1', code: 'CALL-1', capacity: 4, startDate: '2099-01-01', endDate: '2099-01-08' },
    { _id: 'r2', code: 'CALL-2', capacity: 1, startDate: '2099-02-01', endDate: '2099-02-08' },
    { _id: 'r3', code: 'CALL-3', startDate: '2099-03-01', endDate: '2099-03-08' }],
  options: [], selectedKey: '', onSelect: jest.fn(), matrices: {},
  getId: (x: any) => typeof x === 'string' ? x : x?._id || '',
  getBookings: (r: any) => r._id === 'r1' ? [{ _id: 'b1', status: 'confirmed' }, { _id: 'b2', status: 'conditional' }, { _id: 'b3', status: 'cancelled' }] : [{ _id: 'b4', status: 'confirmed' }],
  getCode: (r: any) => r.code, getTown: () => 'Town', getClientName: () => 'Guest', getClientDisplayId: () => 1, getClientLanguage: () => 'EN', routePrefix: 'admin',
};
const group = (code: string) => screen.getByText(code).closest('section')!;
beforeEach(() => {
  actor.mockReturnValue({ role: 'admin' });
  reads.mockReset().mockImplementation((id: string) => Promise.resolve({ data: id === 'r1' ? [{ _id: 'pr1', display_id: 111, status: 'sent', requestedAmount: 500, currency: 'PLN' }] : [] }));
});

test.each([false, true])('compares separate retreat requests and availability in requirements=%s', async requirementsMode => {
  render(<MemoryRouter><RetreatHolisticView {...props} requirementsMode={requirementsMode} /></MemoryRouter>);
  expect(await within(group('CALL-1')).findByRole('link', { name: 'PR #111' })).toHaveAttribute('href', '/admin/payment-requests/pr1');
  expect(group('CALL-1')).toHaveTextContent('3 places open');
  expect(group('CALL-1')).toHaveTextContent('1 occupying bookings / 4 places');
  expect(group('CALL-1')).toHaveTextContent('No booking linked');
  expect(group('CALL-2')).toHaveTextContent('Full · no places open');
  expect(await within(group('CALL-2')).findByText('No payment requests for this retreat.')).toBeVisible();
  expect(group('CALL-3')).toHaveTextContent('Capacity not configured');
  for (const [code, id] of [['CALL-1', 'r1'], ['CALL-2', 'r2']]) {
    expect(within(group(code)).getByRole('link', { name: 'Create payment request' })).toHaveAttribute('href', `/admin/payment-requests/new?retreatId=${id}`);
  }
  fireEvent.click(screen.getByText('Collapse all'));
  expect(within(group('CALL-1')).getByRole('link', { name: 'PR #111' })).toBeVisible();
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'absent-client' } });
  expect(within(group('CALL-1')).getByRole('link', { name: 'Create payment request' })).toBeVisible();
});

test('one retreat read failure does not hide another retreat; refresh retries only its own list', async () => {
  reads.mockImplementation((id: string) => id === 'r2' ? Promise.reject(new Error('Unavailable')) : Promise.resolve({ data: [] }));
  render(<MemoryRouter><RetreatHolisticView {...props} /></MemoryRouter>);
  expect(await within(group('CALL-2')).findByRole('alert')).toBeVisible();
  expect(await within(group('CALL-1')).findByText('No payment requests for this retreat.')).toBeVisible();
  reads.mockResolvedValue({ data: [] });
  fireEvent.click(within(group('CALL-2')).getByRole('button', { name: 'Refresh requests' }));
  expect(await within(group('CALL-2')).findByText('No payment requests for this retreat.')).toBeVisible();
  expect(reads.mock.calls.map(x => x[0])).toEqual(['r1', 'r2', 'r3', 'r2']);
});

test.each(['facilitator', 'client', 'helper'])('does not fetch or expose financial requests for %s', role => {
  actor.mockReturnValue({ role });
  render(<MemoryRouter><RetreatHolisticView {...props} /></MemoryRouter>);
  expect(screen.queryByRole('link', { name: 'Create payment request' })).not.toBeInTheDocument();
  expect(reads).not.toHaveBeenCalled();
  expect(group('CALL-1')).toHaveTextContent('3 places open');
});

test('disabled retreats keep existing requests visible without advertising places', async () => {
  const retreats = [{ ...props.retreats[0], disabled: true }];
  render(<MemoryRouter><RetreatHolisticView {...props} retreats={retreats} /></MemoryRouter>);
  expect(await screen.findByRole('link', { name: 'PR #111' })).toBeVisible();
  expect(group('CALL-1')).toHaveTextContent('Disabled · bookings closed');
  expect(group('CALL-1')).not.toHaveTextContent('places open');
  expect(screen.queryByRole('link', { name: 'Create payment request' })).not.toBeInTheDocument();
});
