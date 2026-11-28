import { fireEvent, render, screen } from '@testing-library/react';
import { paymentRequestsApi } from '../services/api';
import SearchablePaymentRequestSelect from './SearchablePaymentRequestSelect';

jest.mock('../services/api', () => ({ paymentRequestsApi: { getAllFresh: jest.fn() } }));
const getAllFresh = paymentRequestsApi.getAllFresh as jest.Mock;
const requests: any[] = [
  { _id: 'p1', invoiceNumber: 'INV-100', clientId: { _id: 'c1', firstName: 'Ada', lastName: 'Lovelace' }, retreatId: { _id: 'r1', name: 'Poland', location: 'Poznan' }, requestedAmount: 400, fullPriceQuote: 1000, currency: 'EUR', paymentDate: '2026-08-01' },
  { _id: 'p2', display_id: 22, clientId: 'c2', retreatId: 'r2', requestedAmount: 990, fullPriceQuote: 990, currency: 'USD' },
  { _id: 'p3', clientId: {}, retreatId: {}, requestedAmount: 50, fullPriceQuote: 50, currency: 'PLN' },
];

describe('SearchablePaymentRequestSelect', () => {
  beforeEach(() => { jest.clearAllMocks(); getAllFresh.mockResolvedValue({ data: requests }); });

  it('loads, searches invoice/client/retreat metadata and selects a request', async () => {
    const onSelect = jest.fn();
    render(<SearchablePaymentRequestSelect onPaymentRequestSelect={onSelect} className="wide" />);
    fireEvent.click(screen.getByRole('button', { name: /Search invoice/ }));
    expect(await screen.findByText('INV-100')).toBeInTheDocument();
    expect(screen.getByText('Requested: 400 EUR')).toBeInTheDocument();
    expect(screen.getByText('Full price: 1000 EUR')).toBeInTheDocument();
    const input = screen.getByPlaceholderText('Search invoice, client, or retreat');
    fireEvent.change(input, { target: { value: 'ada' } });
    expect(screen.getByText('Ada Lovelace - Poland - Poznan')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: '2026-08' } });
    expect(screen.getByText('INV-100')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'eur' } });
    fireEvent.click(screen.getByText('INV-100'));
    expect(onSelect).toHaveBeenCalledWith('p1', requests[0]);
  });

  it('filters requests to the supplied client and retreat', async () => {
    render(<SearchablePaymentRequestSelect clientId="c2" retreatId="r2" onPaymentRequestSelect={jest.fn()} />);
    fireEvent.click(screen.getByRole('button'));
    expect(await screen.findByText('#22')).toBeInTheDocument();
    expect(screen.queryByText('INV-100')).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole('textbox'), { target: { value: '990' } });
    expect(screen.getByText('#22')).toBeInTheDocument();
  });

  it('renders the selected request and toggles the menu', async () => {
    render(<SearchablePaymentRequestSelect selectedPaymentRequestId="p2" onPaymentRequestSelect={jest.fn()} />);
    expect(await screen.findByText('#22 - c2')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '#22 - c2' }));
    expect(screen.getByRole('textbox')).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole('button')[0]);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('shows a load error for invalid API data', async () => {
    getAllFresh.mockResolvedValueOnce({ data: {} });
    render(<SearchablePaymentRequestSelect onPaymentRequestSelect={jest.fn()} />);
    fireEvent.click(screen.getByRole('button'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load');
  });
});

test('offers an explicit clear action without selecting another request',async()=>{
 getAllFresh.mockResolvedValue({data:requests});
 const onSelect=jest.fn();render(<SearchablePaymentRequestSelect selectedPaymentRequestId="p2" onPaymentRequestSelect={onSelect} />);
 fireEvent.click(await screen.findByRole('button',{name:'Clear payment request'}));
 expect(onSelect).toHaveBeenCalledWith('');
});

const request = { _id: 'request', display_id: 1397, invoiceNumber: 'INV-2026-580', clientId: 'client', status: 'pending' };

it('finds the request number independently of invoice number and preserves client and status scope', async () => {
  getAllFresh.mockResolvedValue({ data: [
    request,
    { ...request, _id: 'other', clientId: 'other-client', invoiceNumber: 'OTHER' },
    { ...request, _id: 'cancelled', status: 'cancelled', invoiceNumber: 'CANCELLED' },
  ] });
  const select = jest.fn();
  render(<SearchablePaymentRequestSelect clientId="client" onPaymentRequestSelect={select} />);
  fireEvent.click(screen.getByRole('button', { name: 'Search invoice, client, or retreat' }));
  const search = screen.getByRole('textbox');
  fireEvent.change(search, { target: { value: '#1397' } });
  expect(await screen.findByText('Request #1397')).toBeInTheDocument();
  expect(screen.queryByText('OTHER')).not.toBeInTheDocument();
  expect(screen.queryByText('CANCELLED')).not.toBeInTheDocument();
  fireEvent.change(search, { target: { value: 'INV-2026-580' } });
  fireEvent.click(screen.getByRole('button', { name: /INV-2026-580/ }));
  expect(select).toHaveBeenCalledWith('request', request);
});

it('shows a retry instead of an empty list if loading fails', async () => {
  getAllFresh.mockRejectedValueOnce(new Error('unavailable')).mockResolvedValueOnce({ data: [request] });
  render(<SearchablePaymentRequestSelect onPaymentRequestSelect={jest.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Search invoice, client, or retreat' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load');
  expect(screen.queryByText('No payment requests found')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry loading payment requests' }));
  expect(await screen.findByText('INV-2026-580')).toBeInTheDocument();
});
