jest.mock('../services/roomInventoryApi', () => ({ roomInventoryApi: { paymentAccommodation: async () => ({ data: { options: [], rooms: [], configured: false, house: null } }), options: async () => ({data:[]}), preference: async () => ({data:{key:''}}) } }));
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import PaymentRequestForm, { calculateRoomAdjustedPrice } from './PaymentRequestForm';
import {
  bookingsApi, ceremoniesApi, clientsApi, paymentRequestsApi, paymentRequestTypesApi, paymentsApi, retreatsApi, revolutPaymentLinksApi,
} from '../services/api';

jest.mock('../services/api', () => ({
  clientsApi: { getAll: jest.fn() },
  retreatsApi: { getAll: jest.fn() },
  paymentRequestTypesApi: { getAll: jest.fn() },
  paymentRequestsApi: { getNextDisplayIdFresh: jest.fn(), getAllFresh: jest.fn() },
  bookingsApi: { getAllFresh: jest.fn().mockResolvedValue({ data: [] }), getByClient: jest.fn() },
  paymentsApi: { getPlanSettings: jest.fn().mockResolvedValue({ data: { depositPercentage: 40, balanceDueDaysBeforeRetreat: 30 } }), getByClient: jest.fn(), convertToUsd: jest.fn(), convert: jest.fn() },
  ceremoniesApi: { getByRetreat: jest.fn() },
  revolutPaymentLinksApi: { list: jest.fn().mockResolvedValue({ data: [] }) },
}));

jest.mock('./SearchableClientSelect', () => (props: any) => (
  <select aria-label="Client" value={props.selectedClientId || ''} onChange={(event) => props.onClientSelect(event.target.value)}>
    <option value="">Select client</option>
    {props.clients.map((client: any) => <option key={client._id} value={client._id}>{client.firstName} {client.lastName}</option>)}
  </select>
));

describe('room price calculation', () => {
  it('adds a room surcharge to the effective booking price', () => {
    expect(calculateRoomAdjustedPrice(9500, 'surcharge', 1000)).toBe(10500);
  });

  it('subtracts a room discount without allowing a negative price', () => {
    expect(calculateRoomAdjustedPrice(9500, 'discount', 1000)).toBe(8500);
    expect(calculateRoomAdjustedPrice(500, 'discount', 1000)).toBe(0);
  });
});
jest.mock('./SearchableRetreatSelect', () => (props: any) => (
  <select aria-label="Retreat" value={props.selectedRetreatId || ''} onChange={(event) => props.onRetreatSelect(event.target.value)}>
    <option value="">Select retreat</option>
    {props.retreats.map((retreat: any) => <option key={retreat._id} value={retreat._id}>{retreat.name}</option>)}
  </select>
));

const client1 = { _id: 'client-1', firstName: 'Alice', lastName: 'A', display_id: 1, email: 'alice@example.com' };
const retreat1 = { _id: 'retreat-1', name: 'JNO-01', ceremonyCount: 2, startDate: '2026-12-15' };
const requestTypeCatalog = [
  { _id: 't1', key: 'deposit', label: 'Deposit', active: true, sortOrder: 10, system: true },
  { _id: 't2', key: 'balance', label: 'Balance', active: true, sortOrder: 20, system: true },
  { _id: 't3', key: 'payment', label: 'Payment', active: true, sortOrder: 30, system: true },
];

const setUp = (overrides: Partial<Record<string, any>> = {}) => {
  (clientsApi.getAll as jest.Mock).mockResolvedValue({ data: overrides.clients ?? [client1] });
  (retreatsApi.getAll as jest.Mock).mockResolvedValue({ data: overrides.retreats ?? [retreat1] });
  (paymentRequestTypesApi.getAll as jest.Mock).mockResolvedValue({ data: overrides.requestTypes ?? requestTypeCatalog });
  (paymentRequestsApi.getNextDisplayIdFresh as jest.Mock).mockResolvedValue({ data: overrides.nextDisplayId ?? 2001 });
  (paymentRequestsApi.getAllFresh as jest.Mock).mockResolvedValue({ data: overrides.existingRequests ?? [] });
  (bookingsApi.getAllFresh as jest.Mock).mockResolvedValue({ data: overrides.bookings ?? [] });
  (bookingsApi.getByClient as jest.Mock).mockResolvedValue({ data: overrides.bookings ?? [] });
  (paymentsApi.getByClient as jest.Mock).mockResolvedValue({ data: overrides.payments ?? [] });
  (paymentsApi.convertToUsd as jest.Mock).mockResolvedValue({ data: { usd_amount: 100 } });
  (ceremoniesApi.getByRetreat as jest.Mock).mockResolvedValue({ data: overrides.ceremonies ?? [] });
  (revolutPaymentLinksApi.list as jest.Mock).mockResolvedValue({ data: [] });
};

const originalAlert = window.alert;

describe('PaymentRequestForm', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (paymentsApi.getPlanSettings as jest.Mock).mockResolvedValue({ data: { depositPercentage: 40, balanceDueDaysBeforeRetreat: 30 } });
    window.alert = jest.fn();
    setUp();
  });
  afterAll(() => { window.alert = originalAlert; });

  const view = (props: Partial<React.ComponentProps<typeof PaymentRequestForm>> = {}) => {
    const onSave = jest.fn().mockResolvedValue(undefined);
    const onCancel = jest.fn();
    render(<PaymentRequestForm onSave={onSave} onCancel={onCancel} {...props} />);
    return { onSave, onCancel };
  };

  it('keeps the summary in sync and lets staff review or cancel without saving', async () => {
    const { onSave, onCancel } = view({ isEdit: true, paymentRequest: {
      invoiceNumber: '1280', clientId: client1._id, retreatId: retreat1._id, requestType: 'deposit',
      requestedAmount: 400, fullPrice: 1000, currency: 'EUR', dueDate: '2099-03-01',
    } });
    const panel = screen.getByRole('complementary', { name: 'Payment request summary' });
    await waitFor(() => expect(panel).toHaveTextContent('Alice A'));
    expect(panel).toHaveTextContent('JNO-01');
    expect(panel).toHaveTextContent('400.00 EUR');
    fireEvent.change(screen.getByLabelText('Requested Amount *'), { target: { value: '256.01' } });
    fireEvent.change(screen.getByLabelText('Currency *'), { target: { value: 'PLN' } });
    expect(panel).toHaveTextContent('256.01 PLN');
    fireEvent.click(screen.getByRole('button', { name: 'Review request summary' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('256.01 PLN');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('brings a rejected submission into focus', async () => {
    const { onSave } = view();
    await waitFor(() => expect(screen.getByLabelText('Invoice Number')).toHaveValue('2001'));
    fireEvent.submit(screen.getByText('Create Request').closest('form')!);
    expect(screen.getByRole('alert')).toHaveFocus();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('loads the next display ID and seeds the invoice number for a new request', async () => {
    view();
    await waitFor(() => expect(screen.getByLabelText('Invoice Number')).toHaveValue('2001'));
  });

  it('keeps the call retreat when the selected client only has an active booking elsewhere', async () => {
    setUp({ bookings: [{ _id: 'foreign-booking', clientId: client1._id, retreatId: 'other-retreat', status: 'confirmed', totalAmount: 999, amountPaid: 0 }] });
    view({ paymentRequest: { retreatId: retreat1._id } });
    fireEvent.change(await screen.findByLabelText('Client'), { target: { value: client1._id } });
    await screen.findByText('No active booking found for this client.');
    expect(screen.getByLabelText('Retreat')).toHaveValue(retreat1._id);
    expect(screen.getByLabelText('Request Type')).toHaveValue('deposit');
    expect(screen.queryByText(/Active booking defaults loaded/)).not.toBeInTheDocument();
  });

  it('uses the booking at the preselected retreat instead of a newer foreign booking', async () => {
    const own = { _id: 'own-booking', clientId: client1._id, retreatId: { _id: retreat1._id }, status: 'confirmed', totalAmount: 500, amountPaid: 100, currency: 'PLN', checkInDate: '2026-01-01' };
    setUp({ bookings: [own, { ...own, _id: 'foreign', retreatId: 'other-retreat', checkInDate: '2027-01-01', currency: 'EUR' }] });
    view({ paymentRequest: { retreatId: retreat1._id } });
    fireEvent.change(await screen.findByLabelText('Client'), { target: { value: client1._id } });
    await screen.findByText(/Active booking defaults loaded/);
    expect(screen.getByLabelText('Retreat')).toHaveValue(retreat1._id);
    expect(screen.getByLabelText('Requested Amount *')).toHaveValue(400);
    expect(screen.getByLabelText('Currency *')).toHaveValue('PLN');
  });

  it('uses the manually changed retreat instead of the original call context', async () => {
    setUp({ retreats: [retreat1, {...retreat1, _id: 'retreat-2', name: 'Other retreat'}], bookings: [{_id:'b2',retreatId:'retreat-2',status:'confirmed',totalAmount:500,amountPaid:100,currency:'PLN'}] });
    view({paymentRequest:{retreatId:retreat1._id}});
    fireEvent.change(await screen.findByLabelText('Retreat'), {target:{value:'retreat-2'}});
    fireEvent.change(screen.getByLabelText('Client'), {target:{value:client1._id}});
    await screen.findByText(/Active booking defaults loaded/);
    expect(screen.getByLabelText('Retreat')).toHaveValue('retreat-2');
    expect(screen.getByLabelText('Requested Amount *')).toHaveValue(400);
  });

  it('ignores a delayed booking response for the previous retreat after a manual switch', async () => {
    let resolveOld!: (value: any) => void;
    const old = {_id:'old',retreatId:retreat1._id,status:'confirmed',totalAmount:900,amountPaid:0,currency:'EUR'};
    const current = {...old,_id:'current',retreatId:'retreat-2',totalAmount:500,amountPaid:100,currency:'PLN'};
    setUp({retreats:[retreat1,{...retreat1,_id:'retreat-2',name:'Other retreat'}]});
    (bookingsApi.getByClient as jest.Mock).mockImplementationOnce(() => new Promise(resolve => {resolveOld=resolve;})).mockResolvedValue({data:[old,current]});
    view({paymentRequest:{retreatId:retreat1._id}});
    fireEvent.change(await screen.findByLabelText('Client'),{target:{value:client1._id}});
    await waitFor(() => expect(bookingsApi.getByClient).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText('Retreat'),{target:{value:'retreat-2'}});
    await screen.findByText(/Active booking defaults loaded/);
    await act(async () => {resolveOld({data:[old]});});
    expect(screen.getByLabelText('Retreat')).toHaveValue('retreat-2');
    expect(screen.getByLabelText('Requested Amount *')).toHaveValue(400);
    expect(screen.getByLabelText('Currency *')).toHaveValue('PLN');
  });

  it('does not fetch a next display ID when editing an existing request', async () => {
    view({ isEdit: true, paymentRequest: { _id: 'pr-1', display_id: 500, invoiceNumber: '500' } });
    await screen.findByLabelText('Client');
    expect(paymentRequestsApi.getNextDisplayIdFresh).not.toHaveBeenCalled();
  });

  it('corrects the client on a persisted legacy balance before a booking exists', async () => {
    setUp({ clients: [{...client1, display_id: 1311}, {...client1, _id: 'client-2', display_id: 1333, firstName: 'Correct'}] });
    const {onSave} = view({isEdit: true, paymentRequest: {_id: 'legacy-balance', invoiceNumber: '4901', clientId: 'client-1', retreatId: 'retreat-1', requestType: 'balance', requestedAmount: 800, fullPrice: 2000, currency: 'PLN', status: 'pending'}});
    fireEvent.change(await screen.findByLabelText('Client'), {target: {value: 'client-2'}});
    fireEvent.click(screen.getByRole('button', {name: 'Update Request'}));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({clientId: 'client-2', bookingId: undefined, requestType: 'balance', requestedAmount: 800, currency: 'PLN'})));
  });

  it.each(['new', 'duplicate', 'conversion', 'unpersisted edit'])('still requires a booking for %s balance requests', async (scenario) => {
    const request = {invoiceNumber: '4902', clientId: 'client-1', retreatId: 'retreat-1', requestType: scenario === 'conversion' ? 'deposit' : 'balance', requestedAmount: 800, fullPrice: 2000, currency: 'PLN', status: 'pending'} as any;
    if (scenario !== 'unpersisted edit') request._id = 'source';
    const {onSave} = view({isEdit: scenario === 'conversion' || scenario === 'unpersisted edit', isDuplicate: scenario === 'duplicate', paymentRequest: request});
    await screen.findByLabelText('Client');
    if (scenario === 'conversion') fireEvent.change(screen.getByLabelText('Request Type'), {target: {value: 'balance'}});
    fireEvent.click(screen.getByRole('button', {name: scenario === 'conversion' || scenario === 'unpersisted edit' ? 'Update Request' : 'Create Request'}));
    await screen.findByText('Select a booking for the final balance request. It is created after the deposit is paid.');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('renders Request Type options from the configurable catalog', async () => {
    view();
    await screen.findByLabelText('Client');
    expect(screen.getByRole('option', { name: 'Deposit' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Balance' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Payment' })).toBeInTheDocument();
  });

  describe('returning clients (PPVC-1306)', () => {
    const next = { ...retreat1, _id: 'next', name: 'Next retreat' };
    const booking = { _id: 'previous', clientId: client1._id, retreatId: retreat1._id, status: 'confirmed', totalAmount: 1800, amountPaid: 100, currency: 'PLN' };
    const choose = (field: string, value: string) => fireEvent.change(screen.getByLabelText(field), { target: { value } });

    it('does not default a confirmed booking after its retreat ended', async () => {
      setUp({ bookings: [{ ...booking, retreatId: { ...retreat1, endDate: '2020-01-01' } }] });
      view({ paymentRequest: { clientId: client1._id } });
      await screen.findByText('No active booking found for this client.');
      expect(screen.getByLabelText('Retreat')).toHaveValue('');
      expect(screen.getByLabelText('Request Type')).toHaveValue('deposit');
    });

    it.each([false, true])('detaches an old link before saving a new deposit (explicit booking: %s)', async (explicit) => {
      setUp({ retreats: [retreat1, next], bookings: [booking] });
      const { onSave } = view({ paymentRequest: explicit ? {clientId:client1._id, retreatId:retreat1._id, bookingId:booking._id} : {clientId:client1._id} });
      await screen.findByText(/Active booking defaults loaded/);
      choose('Retreat', next._id);
      await screen.findByText('No active booking found for this client.');
      expect(screen.getByLabelText('Base Booking Price *')).toHaveValue(null);
      expect(screen.getByLabelText('Requested Amount *')).toHaveValue(null);
      expect(screen.getByLabelText('Currency *')).toHaveValue('EUR');
      choose('Base Booking Price *', '1000');
      await waitFor(() => expect(screen.getByLabelText('Requested Amount *')).toHaveValue(400));
      fireEvent.submit(screen.getByText('Create Request').closest('form')!);
      await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
        bookingId: undefined, clientId: client1._id, retreatId: next._id, requestType: 'deposit', requestedAmount: 400,
      })));
    });

    it('keeps a retreat chosen before the client even when their active booking is elsewhere', async () => {
      setUp({ retreats: [retreat1, next], bookings: [booking] });
      view();
      await screen.findByLabelText('Retreat');
      choose('Retreat', next._id);
      choose('Client', client1._id);
      await screen.findByText('No active booking found for this client.');
      expect(screen.getByLabelText('Retreat')).toHaveValue(next._id);
    });

    it('does not submit an unavailable explicit booking from a mismatched link', async () => {
      setUp({ retreats: [retreat1, next], bookings: [booking] });
      const {onSave} = view({paymentRequest:{clientId:client1._id,retreatId:next._id,bookingId:booking._id,fullPriceQuote:1000,requestedAmount:400}});
      await screen.findByText(/The selected booking is unavailable/);
      fireEvent.submit(screen.getByText('Create Request').closest('form')!);
      await screen.findByText(/Verify the linked booking/);
      expect(onSave).not.toHaveBeenCalled();
    });

    it('clears the prior client booking even when the next lookup fails', async () => {
      setUp({ clients: [client1, {...client1,_id:'other'}], bookings: [booking] });
      view({paymentRequest:{clientId:client1._id}});
      await screen.findByText(/Active booking defaults loaded/);
      (bookingsApi.getByClient as jest.Mock).mockRejectedValueOnce(new Error('offline'));
      choose('Client', 'other');
      await screen.findByText('Unable to load active booking defaults.');
      expect(screen.getByText('Not linked')).toBeInTheDocument();
      expect(screen.getByLabelText('Request Type')).toHaveValue('deposit');
    });
  });

  describe('active booking defaults (PPVC-567)', () => {
    const booking = { _id: 'booking-1', retreatId: 'retreat-1', totalAmount: 5000, amountPaid: 1500, currency: 'PLN', status: 'confirmed', checkInDate: '2026-06-01', bookingType: 'full_retreat' };

    it('preselects the retreat, switches to balance, and prefills the full price and remaining balance', async () => {
      setUp({ bookings: [booking] });
      view();

      fireEvent.change(await screen.findByLabelText('Client'), { target: { value: 'client-1' } });

      await waitFor(() => expect(screen.getByLabelText('Retreat')).toHaveValue('retreat-1'));
      const select = screen.getByDisplayValue('Balance') as HTMLSelectElement;
      expect(select.value).toBe('balance');
      expect(screen.getByLabelText('Requested Amount *')).toHaveValue(3500);
      expect(screen.getByText(/5,000 PLN/)).toBeInTheDocument();
    });

    it('lets the admin discard the auto-filled balance defaults to start a separate booking, like a booster', async () => {
      setUp({ bookings: [booking], retreats: [{ ...retreat1, _id: 'retreat-1' }] });
      view();

      fireEvent.change(await screen.findByLabelText('Client'), { target: { value: 'client-1' } });
      await waitFor(() => expect(screen.getByDisplayValue('Balance')).toBeInTheDocument());
      expect(screen.getByLabelText('Requested Amount *')).toHaveValue(3500);

      fireEvent.click(screen.getByRole('button', { name: /Not a balance payment.*Clear this/ }));

      expect(screen.getByDisplayValue('Deposit')).toBeInTheDocument();
      expect((screen.getByLabelText('Requested Amount *') as HTMLInputElement).value).toBe('');
      expect(screen.queryByText(/Active booking defaults loaded/)).not.toBeInTheDocument();
      // Booking type is only editable while requestType is 'deposit' -- clearing
      // the auto-fill must land there, or the admin is still stuck unable to
      // pick "booster".
      fireEvent.change(screen.getByLabelText('Booking type *'), { target: { value: 'booster' } });
      expect((screen.getByLabelText('Booking type *') as HTMLSelectElement).value).toBe('booster');
    });

    it('shows an existing final request before saving and links directly to it', async () => {
      setUp({ bookings: [booking], existingRequests: [{ _id: 'request-1332', bookingId: { _id: 'booking-1' }, requestType: 'balance', status: 'pending', invoiceNumber: '1332', requestedAmount: 3500, currency: 'PLN', dueDate: '2026-10-30' }] });
      const { onSave } = view();
      fireEvent.change(await screen.findByLabelText('Client'), { target: { value: 'client-1' } });
      expect(await screen.findByRole('link', { name: 'Open existing final payment request' })).toHaveAttribute('href', '/admin/payment-requests/request-1332');
      expect(screen.getByRole('button', { name: 'Create Request' })).toBeDisabled();
      fireEvent.submit(screen.getByRole('button', { name: 'Create Request' }).closest('form')!);
      await waitFor(() => expect(paymentRequestsApi.getAllFresh).toHaveBeenCalled());
      expect(onSave).not.toHaveBeenCalled();
      fireEvent.change(screen.getByLabelText('Request Type'), { target: { value: 'deposit' } });
      await waitFor(() => expect(screen.queryByRole('link', { name: 'Open existing final payment request' })).not.toBeInTheDocument());
    });

    it('does not treat a paid or cancelled balance request as active', async () => {
      setUp({ bookings: [booking], existingRequests: [
        { _id: 'paid', bookingId: 'booking-1', requestType: 'balance', status: 'paid' },
        { _id: 'cancelled', bookingId: 'booking-1', requestType: 'balance', status: 'cancelled' },
      ] });
      const { onSave } = view();
      fireEvent.change(await screen.findByLabelText('Client'), { target: { value: 'client-1' } });
      await waitFor(() => expect(screen.getByLabelText('Retreat')).toHaveValue('retreat-1'));
      fireEvent.click(screen.getByRole('button', { name: 'Create Request' }));
      await waitFor(() => expect(onSave).toHaveBeenCalled());
    });

    it('defaults the currency to the last completed payment on that booking, not the booking currency', async () => {
      setUp({
        bookings: [booking],
        payments: [{ bookingId: 'booking-1', status: 'completed', currency: 'EUR', paymentDate: '2026-05-01' }],
      });
      view();

      fireEvent.change(await screen.findByLabelText('Client'), { target: { value: 'client-1' } });

      await waitFor(() => expect(screen.getByLabelText('Currency *')).toHaveValue('EUR'));
    });

    it('shows a message and leaves the form untouched when the client has no active booking', async () => {
      setUp({ bookings: [] });
      view();

      fireEvent.change(await screen.findByLabelText('Client'), { target: { value: 'client-1' } });

      expect(await screen.findByText('No active booking found for this client.')).toBeInTheDocument();
      expect(screen.getByLabelText('Retreat')).toHaveValue('');
    });
  });

  describe('booking type / ceremony / retreat date summary (PPVC-?)', () => {
    const retreatWithDates = { _id: 'retreat-1', name: 'JNO-01', ceremonyCount: 2, startDate: '2026-12-01', endDate: '2026-12-10' };
    const ceremonies = [
      { _id: 'cer-1', ceremonyNumber: 1, date: '2026-12-02', startTime: '19:00', endTime: '23:00' },
      { _id: 'cer-2', ceremonyNumber: 2, date: '2026-12-07', startTime: '19:00', endTime: '23:00' },
    ];

    it('shows the booster ceremony number and date, plus the retreat date range, for an existing booster request', async () => {
      setUp({ retreats: [retreatWithDates], ceremonies });
      view({
        isEdit: true,
        paymentRequest: {
          _id: 'pr-booster', display_id: 700, invoiceNumber: '700',
          retreatId: 'retreat-1', bookingType: 'booster', ceremonyId: 'cer-2', ceremonyNumber: 2, requestType: 'payment',
        },
      });

      expect(await screen.findByText(/Booster — Ceremony 2/)).toBeInTheDocument();
      expect(screen.getByText(/Ceremony date: Dec 7, 2026/)).toBeInTheDocument();
      expect(screen.getByText(/Retreat dates: Dec 1, 2026 – Dec 10, 2026/)).toBeInTheDocument();
    });

    it('shows "Full retreat" and the retreat date range, with no ceremony mention, for a non-booster request', async () => {
      setUp({ retreats: [retreatWithDates], ceremonies });
      view({
        isEdit: true,
        paymentRequest: { _id: 'pr-full', display_id: 701, invoiceNumber: '701', retreatId: 'retreat-1', bookingType: 'full_retreat', requestType: 'balance' },
      });

      expect(await screen.findByText('Full retreat')).toBeInTheDocument();
      expect(screen.getByText(/Retreat dates: Dec 1, 2026 – Dec 10, 2026/)).toBeInTheDocument();
      expect(screen.queryByText(/Ceremony date/)).not.toBeInTheDocument();
    });

    it('flags a missing ceremony selection on a booster request instead of silently showing nothing', async () => {
      setUp({ retreats: [retreatWithDates], ceremonies });
      view({
        isEdit: true,
        paymentRequest: { _id: 'pr-booster-unset', display_id: 702, invoiceNumber: '702', retreatId: 'retreat-1', bookingType: 'booster', requestType: 'payment' },
      });

      expect(await screen.findByText(/Booster — ceremony not selected/)).toBeInTheDocument();
      expect(screen.getByText(/Ceremony date not set/)).toBeInTheDocument();
    });
  });

  it('auto-calculates the requested amount as 40% of the full price for a deposit', async () => {
    view();
    await screen.findByLabelText('Client');

    fireEvent.change(screen.getByLabelText('Base Booking Price *'), { target: { value: '1000' } });

    await waitFor(() => expect(screen.getByLabelText('Requested Amount *')).toHaveValue(400));
  });

  it('lets the admin override the auto-calculated deposit amount and keeps their value (PPVC-716)', async () => {
    view();
    await screen.findByLabelText('Client');

    fireEvent.change(screen.getByLabelText('Base Booking Price *'), { target: { value: '1000' } });
    await waitFor(() => expect(screen.getByLabelText('Requested Amount *')).toHaveValue(400));

    fireEvent.change(screen.getByLabelText('Requested Amount *'), { target: { value: '250' } });
    expect(screen.getByLabelText('Requested Amount *')).toHaveValue(250);

    // Changing something that feeds the auto-calc (e.g. the full price)
    // must not silently reset the admin's manual override back to 40%.
    fireEvent.change(screen.getByLabelText('Base Booking Price *'), { target: { value: '1200' } });
    await waitFor(() => expect(screen.getByLabelText('Base Booking Price *')).toHaveValue(1200));
    expect(screen.getByLabelText('Requested Amount *')).toHaveValue(250);
    expect(screen.getByText(/Overridden manually/)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Reset to 40% of the total price'));
    await waitFor(() => expect(screen.getByLabelText('Requested Amount *')).toHaveValue(480));
  });

  it('does not reset an existing deposit request\'s stored custom amount back to 40% on load (PPVC-716)', async () => {
    view({ isEdit: true, paymentRequest: { _id: 'pr-1', display_id: 500, invoiceNumber: '500', requestType: 'deposit', fullPriceQuote: 1000, requestedAmount: 300, clientId: 'client-1', retreatId: 'retreat-1' } });
    await screen.findByLabelText('Client');

    expect(screen.getByLabelText('Requested Amount *')).toHaveValue(300);
    await waitFor(() => expect(screen.getByLabelText('Requested Amount *')).toHaveValue(300));
  });

  it('blocks saving when another payment request already uses the same invoice number', async () => {
    setUp({ existingRequests: [{ _id: 'other', invoiceNumber: '2001' }] });
    const { onSave } = view();
    await screen.findByLabelText('Client');

    fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'client-1' } });
    fireEvent.change(screen.getByLabelText('Retreat'), { target: { value: 'retreat-1' } });
    fireEvent.change(screen.getByLabelText('Base Booking Price *'), { target: { value: '1000' } });
    fireEvent.click(screen.getByText('Create Request'));

    const invoice = screen.getByLabelText('Invoice Number');
    expect(await screen.findByText(/Invoice number 2001 already exists/)).toBeInTheDocument();
    expect(invoice).toHaveFocus();
    expect(invoice).toHaveAccessibleDescription(/Invoice number 2001 already exists/);
    fireEvent.change(invoice, { target: { value: '2002' } });
    expect(invoice).toHaveAttribute('aria-invalid', 'false');
    expect(screen.queryByText(/already exists/)).toBeNull();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('alerts and refuses to save when required fields are missing', async () => {
    view();
    await screen.findByLabelText('Client');

    fireEvent.submit(screen.getByText('Create Request').closest('form')!);

    expect(await screen.findByText('Please fill in all required fields.')).toBeInTheDocument();
  });

  it('blocks saving when the itemized total has a row missing a description or amount', async () => {
    const { onSave } = view();
    await screen.findByLabelText('Client');

    fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'client-1' } });
    fireEvent.change(screen.getByLabelText('Retreat'), { target: { value: 'retreat-1' } });
    fireEvent.change(screen.getByLabelText('Base Booking Price *'), { target: { value: '1000' } });
    fireEvent.click(screen.getByLabelText('Itemize this payment request'));
    fireEvent.click(screen.getByText('Create Request'));

    expect(await screen.findByText(/Every itemized row needs a description/)).toBeInTheDocument();
    expect(onSave).not.toHaveBeenCalled();
  });

  it('saves a non-itemized request with the expected payload', async () => {
    const { onSave } = view();
    await screen.findByLabelText('Client');

    fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'client-1' } });
    fireEvent.change(screen.getByLabelText('Retreat'), { target: { value: 'retreat-1' } });
    fireEvent.change(screen.getByLabelText('Base Booking Price *'), { target: { value: '1000' } });
    fireEvent.click(screen.getByText('Create Request'));

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      clientId: 'client-1',
      retreatId: 'retreat-1',
      requestType: 'deposit',
      requestedAmount: 400,
      fullPriceQuote: 1000,
      invoiceNumber: '2001',
    })));
  });

  describe('full booking price lock (PPVC-683)', () => {
    const linkedBooking = { _id: 'booking-1', bookingNumber: 42, clientId: 'client-1', retreatId: 'retreat-1', totalAmount: 5000, status: 'confirmed' };

    it('keeps the full price read-only for a balance request while a booking is linked', async () => {
      setUp({ bookings: [linkedBooking] });
      view({ isEdit: true, paymentRequest: { _id: 'pr-1', display_id: 500, invoiceNumber: '500', clientId: 'client-1', retreatId: 'retreat-1', bookingId: 'booking-1', requestType: 'balance', fullPriceQuote: 5000, currency: 'EUR' } });
      await screen.findByLabelText('Client');

      expect(screen.queryByLabelText('Base Booking Price *')).not.toBeInTheDocument();
      expect(screen.getByText(/5,000 EUR/)).toBeInTheDocument();
    });

    it('unlocks the full price for editing once the linked booking is cleared', async () => {
      setUp({ bookings: [linkedBooking] });
      view({ isEdit: true, paymentRequest: { _id: 'pr-1', display_id: 500, invoiceNumber: '500', clientId: 'client-1', retreatId: 'retreat-1', bookingId: 'booking-1', requestType: 'balance', fullPriceQuote: 5000, currency: 'EUR' } });
      await screen.findByLabelText('Client');

      fireEvent.click(screen.getByRole('button', { name: 'Clear booking' }));

      const priceInput = await screen.findByLabelText('Base Booking Price *');
      fireEvent.change(priceInput, { target: { value: '4200' } });
      expect(priceInput).toHaveValue(4200);
    });

    it('leaves the full price editable for a balance request with no booking linked at all', async () => {
      view();
      await screen.findByLabelText('Client');

      fireEvent.change(screen.getByLabelText('Request Type'), { target: { value: 'balance' } });

      expect(await screen.findByLabelText('Base Booking Price *')).toBeInTheDocument();
    });
  });

  it('uses configured deposit and due-date settings, and keeps an overridden deposit', async () => {
    (paymentsApi.getPlanSettings as jest.Mock).mockResolvedValueOnce({ data: { depositPercentage: 25, balanceDueDaysBeforeRetreat: 14 } });
    const { onSave } = view();
    await screen.findByLabelText('Client');
    fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'client-1' } });
    fireEvent.change(screen.getByLabelText('Retreat'), { target: { value: 'retreat-1' } });
    fireEvent.change(screen.getByLabelText('Base Booking Price *'), { target: { value: '4000' } });
    await waitFor(() => expect(screen.getByLabelText('Requested Amount *')).toHaveValue(1000));
    fireEvent.change(screen.getByLabelText('Requested Amount *'), { target: { value: '1500' } });
    expect(screen.getByLabelText('Requested Amount *')).toHaveValue(1500);
    expect(screen.getByText(/2026-12-01/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Create Request'));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      requestedAmount: 1500, fullPrice: 4000, baseBookingPrice: 4000,
    })));
  });

  it('calculates the deposit from the complete itemized booking price', async () => {
    view({ paymentRequest: { requestType: 'deposit', baseBookingPrice: 2950, lineItems: [{ type: 'charge', description: 'Private bedroom', amount: 650 }, { type: 'charge', description: 'Private tub', amount: 400 }] } });
    await waitFor(() => expect(screen.getByLabelText('Requested Amount *')).toHaveValue(1600));
    expect(screen.getByText('4000.00 EUR')).toBeInTheDocument();
  });

  it('reopens an itemized deposit without adding its charges twice', async () => {
    const { onSave } = view({ isEdit: true, paymentRequest: {
      clientId: 'client-1', retreatId: 'retreat-1', invoiceNumber: '1234', requestType: 'deposit',
      baseBookingPrice: 2950, fullPrice: 4000, fullPriceQuote: 4000, requestedAmount: 1200,
      lineItems: [{ type: 'charge', description: 'Private bedroom', amount: 650 }, { type: 'charge', description: 'Private tub', amount: 400 }],
    } });
    await screen.findByLabelText('Client');
    expect(screen.getByLabelText('Base Booking Price *')).toHaveValue(2950);
    expect(screen.getByLabelText('Requested Amount *')).toHaveValue(1200);
    await screen.findByRole('option', { name: 'Deposit' });
    fireEvent.click(screen.getByText('Update Request'));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ fullPrice: 4000, baseBookingPrice: 2950, requestedAmount: 1200 })));
  });

  it('preserves a legacy itemized deposit when reopened', async () => {
    view({ isEdit: true, paymentRequest: {
      requestType: 'deposit', fullPrice: 4000, requestedAmount: 1600,
      lineItems: [{ type: 'charge', description: 'Private room', amount: 1050 }],
    } });
    await screen.findByLabelText('Client');
    expect(screen.getByLabelText('Base Booking Price *')).toHaveValue(2950);
    expect(screen.getByLabelText('Requested Amount *')).toHaveValue(1600);
    expect(screen.getByText('4000.00 EUR')).toBeInTheDocument();
  });

  describe('deferred final balance plan', () => {
    it('keeps an explicitly requested deposit and previews the booked price after existing payments', async () => {
      setUp({bookings:[{_id:'chosen',clientId:'client-1',retreatId:'retreat-1',status:'confirmed',totalAmount:5000,amountPaid:1000,currency:'EUR'}]});
      view({paymentRequest:{clientId:'client-1',retreatId:'retreat-1',bookingId:'chosen',requestType:'deposit'}});
      await waitFor(()=>expect(screen.getByLabelText('Requested Amount *')).toHaveValue(2000));
      expect(screen.getByLabelText('Request Type')).toHaveValue('deposit');
      expect(screen.getByLabelText('Final balance plan')).toHaveTextContent('2,000 EUR');
    });
    it('previews the remaining balance and due date without an immediate-create checkbox or second-request payload', async () => {
      const { onSave } = view();
      await screen.findByLabelText('Client');
      fireEvent.change(screen.getByLabelText('Client'), { target: { value: 'client-1' } });
      fireEvent.change(screen.getByLabelText('Retreat'), { target: { value: 'retreat-1' } });
      fireEvent.change(screen.getByLabelText('Base Booking Price *'), { target: { value: '1000' } });
      await waitFor(() => expect(screen.getByLabelText('Requested Amount *')).toHaveValue(400));
      expect(screen.getByLabelText('Final balance plan')).toHaveTextContent('600 EUR');
      expect(screen.getByLabelText('Final balance plan')).toHaveTextContent('2026-11-15');
      expect(screen.queryByLabelText('Also create the final payment request')).not.toBeInTheDocument();
      fireEvent.click(screen.getByText('Create Request'));
      await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
      expect(onSave.mock.calls[0][0]).not.toHaveProperty('finalPaymentRequestPreview');
      expect(onSave.mock.calls[0][0].requestType).toBe('deposit');
    });
    it('does not offer a final-plan preview for a different request type', async () => {
      view(); await screen.findByLabelText('Client');
      fireEvent.change(screen.getByLabelText('Request Type'), { target: { value: 'balance' } });
      expect(screen.queryByLabelText('Final balance plan')).not.toBeInTheDocument();
    });
    it('explains a missing retreat date without issuing a premature balance', async () => {
      setUp({ retreats: [{ _id:'retreat-1', name:'JNO-01', ceremonyCount:2 }] });
      view(); await screen.findByLabelText('Client');
      fireEvent.change(screen.getByLabelText('Retreat'), { target: { value:'retreat-1' } });
      expect(screen.getByLabelText('Final balance plan')).toHaveTextContent('Choose a retreat with a start date');
    });
  });
  it('requires consent by default for deposits, lets staff opt out and submits the explicit boolean',async()=>{const {onSave}=view({isEdit:true,paymentRequest:{_id:'pr-consent',invoiceNumber:'1967',clientId:'client-1',retreatId:'retreat-1',requestType:'deposit',requestedAmount:400,fullPrice:1000,currency:'EUR',status:'pending'}});const checkbox=await screen.findByLabelText('Require consent before payment');expect(checkbox).toBeChecked();fireEvent.click(checkbox);expect(checkbox).not.toBeChecked();fireEvent.click(screen.getByRole('button',{name:'Update Request'}));await waitFor(()=>expect(onSave).toHaveBeenCalledWith(expect.objectContaining({consentRequired:false,requestType:'deposit'})));});
  it('preserves a saved consent waiver and resets to required when choosing a new deposit type',async()=>{view({isEdit:true,paymentRequest:{_id:'pr-consent',invoiceNumber:'1967',clientId:'client-1',retreatId:'retreat-1',requestType:'deposit',consentRequired:false,requestedAmount:400,fullPrice:1000,currency:'EUR'}});expect(await screen.findByLabelText('Require consent before payment')).not.toBeChecked();fireEvent.change(screen.getByLabelText('Request Type'),{target:{value:'payment'}});expect(screen.queryByLabelText('Require consent before payment')).toBeNull();expect(screen.getByText(/Additional and non-deposit payments go directly/)).toBeInTheDocument();fireEvent.change(screen.getByLabelText('Request Type'),{target:{value:'deposit'}});expect(screen.getByLabelText('Require consent before payment')).toBeChecked();});
  it('keeps consent checked for a new deposit opened with only client/retreat prefill',async()=>{view({paymentRequest:{clientId:'client-1',retreatId:'retreat-1'}});expect(await screen.findByLabelText('Require consent before payment')).toBeChecked();});
test('new balance started from a specific booking does not jump to another more recent booking for that client',async()=>{
 const chosen={_id:'chosen',clientId:'client-1',retreatId:'retreat-1',status:'confirmed',totalAmount:5000,amountPaid:2000,currency:'PLN',checkInDate:'2026-01-01'};
 const later={...chosen,_id:'later',checkInDate:'2027-01-01',totalAmount:9000,amountPaid:1000};
 setUp({bookings:[chosen,later]});view({paymentRequest:{clientId:'client-1',bookingId:'chosen',retreatId:'retreat-1',requestType:'balance'}});
 await waitFor(()=>expect(screen.getByLabelText('Requested Amount *')).toHaveValue(3000));expect(screen.queryByDisplayValue('8000')).not.toBeInTheDocument();
});

});
it('preserves duplicate request pricing/type instead of applying the active booking balance defaults',async()=>{
 jest.clearAllMocks();
 (paymentsApi.getPlanSettings as jest.Mock).mockResolvedValue({data:{depositPercentage:40,balanceDueDaysBeforeRetreat:30}});
 setUp({bookings:[{_id:'chosen',clientId:'client-1',retreatId:'retreat-1',totalAmount:9500,amountPaid:1000,currency:'EUR'}]});
 render(<PaymentRequestForm isDuplicate paymentRequest={{clientId:'client-1',retreatId:'retreat-1',bookingId:'chosen',requestType:'payment',baseBookingPrice:100,requestedAmount:100,fullPrice:100,currency:'EUR',status:'pending'}} onSave={jest.fn()} onCancel={jest.fn()}/>);
 await waitFor(()=>expect(screen.getByLabelText('Invoice Number')).toHaveValue('2001'));
 expect(screen.getByLabelText('Request Type')).toHaveValue('payment');expect(screen.getByLabelText('Requested Amount *')).toHaveValue(100);
 expect(bookingsApi.getByClient).not.toHaveBeenCalled();
});
