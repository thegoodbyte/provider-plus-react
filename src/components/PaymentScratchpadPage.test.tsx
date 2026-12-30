import React from 'react';
import {FinanceAccessContext} from '../finance/FinanceAccessContext';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PaymentScratchpadPage from './PaymentScratchpadPage';
import { scratchpadApi, paymentsApi, clientsApi, bookingsApi, paymentRequestsApi } from '../services/api';
jest.mock('../services/api', () => ({ scratchpadApi: { delete: jest.fn(), matches: jest.fn(), list: jest.fn(), create: jest.fn(), detail: jest.fn(), candidates: jest.fn(), edit: jest.fn(), correctDate: jest.fn(), correctAmountCurrency: jest.fn(), state: jest.fn(), reconcile: jest.fn() }, paymentsApi: { linkRequest: jest.fn() }, clientsApi: { getAll: jest.fn() }, bookingsApi: { getAll: jest.fn() }, paymentRequestsApi: { getAllFresh: jest.fn(), getSettlement: jest.fn() } }));
jest.mock('./SearchableClientSelect', () => ({ __esModule: true, default: (p: any) => <select aria-label={p.ariaLabel} value={p.value} onChange={e=>p.onChange(e.target.value)}><option value="">Choose</option><option value="client">Synthetic client</option></select> }));
jest.mock('./Tasks/SearchableSelect', () => ({ SearchableSelect: (p: any) => <select id={p.id} value={p.value} onChange={e=>p.onChange(e.target.value)}>{p.options.map((o:any)=><option key={o.id} value={o.id}>{o.label}</option>)}</select> }));
const api = scratchpadApi as jest.Mocked<typeof scratchpadApi>;
const row: any = { _id:'receipt', revision:0, receivedDate:'2026-10-16', amount:'5100.00', amountMinor:510000, currency:'PLN', provider:'csob', account:'PLN wallet', payer:'Synthetic Payer', requestNumber:'001243', reference:'Transfer', status:'unassigned', history:[] };
const snapshot: any = { items:[row], total:1, page:1, limit:25, refreshedAt:'2026-10-16T12:00:00Z', totals:[{currency:'PLN',status:'logged',count:1,amount:'5100.00'},{currency:'PLN',status:'unassigned',count:1,amount:'5100.00'}] };
beforeEach(()=>{
  jest.resetAllMocks(); Object.defineProperty(window.crypto,'randomUUID',{configurable:true,value:()=> '11111111-1111-4111-8111-111111111111'});
  api.matches.mockRejectedValue({response:{status:404}});
  api.list.mockResolvedValue({data:snapshot} as any); api.detail.mockResolvedValue({data:row} as any); api.candidates.mockResolvedValue({data:{payments:[],requests:[]}} as any);
  (clientsApi.getAll as jest.Mock).mockResolvedValue({data:[]}); (bookingsApi.getAll as jest.Mock).mockResolvedValue({data:[]}); (paymentRequestsApi.getAllFresh as jest.Mock).mockResolvedValue({data:[]});
});
const mount=()=>render(<MemoryRouter initialEntries={["/admin/payments/scratchpad"]}><PaymentScratchpadPage /></MemoryRouter>);
it('keeps pending receipt matching reachable without reopening locked financial edits',async()=>{
 const pending={...row,reconciliationPending:true};api.list.mockResolvedValue({data:{...snapshot,items:[pending]}} as any);api.detail.mockResolvedValue({data:pending} as any);
 mount();fireEvent.click(await screen.findByRole('link',{name:'View receipt Synthetic Payer'}));
 await screen.findByRole('region',{name:'Receipt details'});
 expect(screen.queryByRole('button',{name:'Edit receipt',exact:true})).not.toBeInTheDocument();
 const progress=screen.getByRole('list',{name:'Scratchpad progress'});
 fireEvent.click(screen.getByRole('button',{name:'Record payment from SP',exact:true}));
 await waitFor(()=>expect(screen.getByRole('dialog')).toBeVisible());
 expect(progress.querySelector('[aria-current="step"]')).toHaveTextContent('Match payment request & confirm');
 expect(api.reconcile).not.toHaveBeenCalled();
});
it('identifies the booking step for a converted receipt while preserving the audit disclosure',async()=>{
 const linked={...row,status:'converted',paymentId:'payment',payment:{_id:'payment',display_id:1001,amount:5100,currency:'PLN',status:'completed'}};
 api.list.mockResolvedValue({data:{...snapshot,items:[linked]}} as any);api.detail.mockResolvedValue({data:linked} as any);
 mount();fireEvent.click(await screen.findByRole('link',{name:'View receipt Synthetic Payer'}));await screen.findByRole('region',{name:'Receipt details'});
 expect(screen.getByRole('list',{name:'Scratchpad progress'}).querySelector('[aria-current="step"]')).toHaveTextContent('Create or open booking');
 expect(screen.queryByRole('button',{name:'Record payment from SP',exact:true})).not.toBeInTheDocument();
 fireEvent.click(screen.getByText('Receipt history',{exact:true}));
 expect(screen.getByText('Receipt history',{exact:true}).closest('details')).toHaveAttribute('open');
 expect(api.reconcile).not.toHaveBeenCalled();
});
it('retains the previous snapshot and refresh time after a failed refresh',async()=>{
  mount(); await screen.findByText('Synthetic Payer',{exact:false});
  api.list.mockRejectedValueOnce(new Error('Network down')); fireEvent.click(screen.getByRole('button',{name:'Refresh',exact:true}));
  await screen.findByText(/Previous snapshot is available in View totals/); fireEvent.click(screen.getByRole('button',{name:'View totals'})); expect(screen.getAllByText(/5,?100.00/).length).toBeGreaterThanOrEqual(2); expect(screen.getAllByText(/Last successful refresh/).length).toBeGreaterThan(0);
});
it('retains capture fields and the retry key after a failed save',async()=>{
  mount(); fireEvent.click(screen.getByRole('button',{name:'New receipt'}));
  fireEvent.change(screen.getByLabelText('Amount received'),{target:{value:'5100.00'}}); fireEvent.change(screen.getByLabelText('Payment request number (optional)'),{target:{value:'001243'}});
  api.create.mockRejectedValue(new Error('Timeout')); fireEvent.click(screen.getByRole('button',{name:'Save receipt'}));
  await screen.findByRole('alert'); expect(screen.getByLabelText('Amount received')).toHaveValue('5100.00'); expect(screen.getByLabelText('Payment request number (optional)')).toHaveValue('001243');
  fireEvent.click(screen.getByRole('button',{name:'Save receipt'})); await waitFor(()=>expect(api.create).toHaveBeenCalledTimes(2));
  expect(api.create.mock.calls[0][0].captureKey).toBe(api.create.mock.calls[1][0].captureKey);
  expect(api.reconcile).not.toHaveBeenCalled();
});
it('creates a payment from a receipt once a client is picked, with no separate review checkbox',async()=>{
  mount(); fireEvent.click(await screen.findByRole('button',{name:'Payment from SP for receipt Synthetic Payer'}));
  await screen.findByText('Payment from SP'); expect(screen.getByLabelText('Reconciliation client')).toHaveValue(''); expect(api.reconcile).not.toHaveBeenCalled();
  expect(screen.getByRole('button',{name:'Create payment'})).toBeDisabled();
  expect(screen.queryByLabelText('I reviewed the receipt and selected relationships.')).not.toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Reconciliation client'),{target:{value:'client'}});
  api.reconcile.mockResolvedValue({data:{...row,status:'converted',paymentId:'payment',payment:{display_id:1001,amount:5100,currency:'PLN',status:'completed'}}} as any);
  await waitFor(()=>expect(screen.getByRole('button',{name:'Create payment'})).toBeEnabled());
  fireEvent.click(screen.getByRole('button',{name:'Create payment'}));
  await waitFor(()=>expect(api.reconcile).toHaveBeenCalledWith('receipt',expect.objectContaining({clientId:'client',paymentRequestId:'',confirm:true,action:'convert'})));
  await screen.findByText('Payment created from this receipt. The original received-money total is unchanged.');
});
it('offers explicit linking for a possible existing payment and preserves its relationships',async()=>{
  api.candidates.mockResolvedValue({data:{payments:[{_id:'payment',display_id:1401,clientId:'client',amount:5100,currency:'PLN',paymentDate:'2026-10-16',status:'completed'}],requests:[]}} as any);
  mount(); fireEvent.click(await screen.findByRole('button',{name:'Payment from SP for receipt Synthetic Payer'}));
  fireEvent.click(await screen.findByRole('button',{name:'Have an existing payment for this already? Link it instead →'}));
  await screen.findByText('Link to an existing payment');
  fireEvent.click(await screen.findByRole('checkbox',{name:'Select payment #1401'}));
  fireEvent.click(screen.getByLabelText(/I checked the original transaction/));
  api.reconcile.mockResolvedValue({data:{...row,status:'converted',paymentId:'payment',payment:{display_id:1401}}} as any);
  await waitFor(()=>expect(screen.getByRole('button',{name:'Confirm link to existing payment'})).toBeEnabled());
  fireEvent.click(screen.getByRole('button',{name:'Confirm link to existing payment'}));
  await waitFor(()=>expect(api.reconcile).toHaveBeenCalledWith('receipt',expect.objectContaining({action:'link',paymentId:'payment',clientId:'client',confirmAccount:true})));
});
it('returns to the default payment-from-SP flow when toggling link mode back off',async()=>{
  api.candidates.mockResolvedValue({data:{payments:[{_id:'payment',display_id:1401,clientId:'client',amount:5100,currency:'PLN',paymentDate:'2026-10-16',status:'completed'}],requests:[]}} as any);
  mount(); fireEvent.click(await screen.findByRole('button',{name:'Payment from SP for receipt Synthetic Payer'}));
  fireEvent.click(await screen.findByRole('button',{name:'Have an existing payment for this already? Link it instead →'}));
  await screen.findByText('Link to an existing payment');
  fireEvent.click(screen.getByRole('button',{name:'← Use a new payment instead'}));
  await screen.findByText('Payment from SP');
  expect(screen.queryByLabelText('I reviewed the receipt and selected relationships.')).not.toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Select existing payment'})).not.toBeInTheDocument();
});

it('uses a grid without inline capture or matching forms, and remembers filters in the URL',async()=>{
 mount(); await screen.findByRole('table',{name:'Receipts'}); expect(screen.queryByLabelText('Amount received')).not.toBeInTheDocument();
 fireEvent.change(screen.getByLabelText('Filter currency'),{target:{value:'USD'}});
 fireEvent.change(screen.getByLabelText('Sort receipts'),{target:{value:'amount-asc'}});
 await waitFor(()=>expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({currency:'USD',sort:'amount-asc',page:1})));
 fireEvent.click(screen.getByRole('link',{name:'View receipt Synthetic Payer'}));
 await screen.findByRole('region',{name:'Receipt details'}); expect(screen.queryByRole('table')).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'← Back to list'}));
 await screen.findByRole('table',{name:'Receipts'}); expect(screen.getByLabelText('Filter currency')).toHaveValue('USD'); expect(screen.getByLabelText('Sort receipts')).toHaveValue('amount-asc');
 fireEvent.click(screen.getByRole('button',{name:'Clear filters'})); await waitFor(()=>expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({currency:'',sort:'date-desc',page:1})));
});
it('shows the linked payment in the grid once a receipt is converted',async()=>{
 const linked={...row,status:'converted',paymentId:'payment',payment:{_id:'payment',display_id:1001}};
 api.list.mockResolvedValue({data:{...snapshot,items:[linked]}} as any); mount();
 const cell=await screen.findByRole('link',{name:'#1001'}); expect(cell).toHaveAttribute('href','/admin/payments/payment');
});
it('shows a dash in the payment column when a receipt has no linked payment yet',async()=>{
 mount(); await screen.findByRole('table',{name:'Receipts'}); expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(1);
});
it('filters by account and switches receipt status via the compact status toggle',async()=>{
 mount(); await screen.findByRole('table',{name:'Receipts'});
 fireEvent.change(screen.getByLabelText('Filter account'),{target:{value:'PLN wallet'}});
 await waitFor(()=>expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({account:'PLN wallet',page:1})));
 expect(screen.getByRole('button',{name:'Unassigned'})).toHaveAttribute('aria-pressed','true');
 fireEvent.click(screen.getByRole('button',{name:'Converted / linked'}));
 await waitFor(()=>expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({status:'converted',page:1})));
 expect(screen.getByRole('button',{name:'Converted / linked'})).toHaveAttribute('aria-pressed','true');
 expect(screen.getByRole('button',{name:'Unassigned'})).toHaveAttribute('aria-pressed','false');
});
it('shows per-currency totals in the totals overlay',async()=>{
 mount(); await screen.findByRole('table',{name:'Receipts'}); fireEvent.click(screen.getByRole('button',{name:'View totals'})); const totals = await screen.findByRole('table',{name:'Totals by currency and status'});
 expect(totals).toHaveTextContent('PLN');
 expect(totals).toHaveTextContent('5,100.00');
});
it('opens edit as a separate screen and preserves fields after a failed edit',async()=>{
 mount(); fireEvent.click(await screen.findByRole('button',{name:'Edit receipt Synthetic Payer'}));
 await screen.findByRole('heading',{name:'Edit receipt'}); expect(screen.queryByRole('table')).not.toBeInTheDocument();
 fireEvent.change(screen.getByLabelText('Notes (optional)'),{target:{value:'Keep my note'}}); api.edit.mockRejectedValueOnce(new Error('failed'));
 fireEvent.click(screen.getByRole('button',{name:'Save receipt'})); await screen.findByRole('alert'); expect(screen.getByLabelText('Notes (optional)')).toHaveValue('Keep my note');
});
it('warns before discarding an edited receipt',async()=>{
 const confirm=jest.spyOn(window,'confirm').mockReturnValue(false); mount(); fireEvent.click(screen.getByRole('button',{name:'New receipt'}));
 fireEvent.change(await screen.findByLabelText('Amount received'),{target:{value:'23.00'}}); fireEvent.click(screen.getByRole('button',{name:'Cancel'}));
 expect(confirm).toHaveBeenCalledWith('Discard unsaved receipt changes?'); expect(screen.getByLabelText('Amount received')).toHaveValue('23.00'); confirm.mockRestore();
});
it('allows date correction but keeps matching locked on linked receipts',async()=>{
 api.list.mockResolvedValue({data:{...snapshot,items:[{...row,status:'converted'}]}} as any); mount();
 expect(await screen.findByRole('button',{name:'Edit receipt Synthetic Payer'})).toBeEnabled(); expect(screen.getByRole('button',{name:'Payment from SP for receipt Synthetic Payer'})).toBeDisabled();
});
it('canceling the matching popup never reconciles',async()=>{
 mount(); fireEvent.click(await screen.findByRole('button',{name:'Payment from SP for receipt Synthetic Payer'})); await screen.findByRole('dialog');
 fireEvent.click(screen.getByRole('button',{name:'Close'})); await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument()); expect(api.reconcile).not.toHaveBeenCalled();
});
it('navigates across page boundaries in the active ordering',async()=>{
 const items=Array.from({length:25},(_,i)=>({...row,_id:'row'+i,payer:'Payer '+i})); const second={...row,_id:'row25',payer:'Payer 25'};
 api.list.mockImplementation(async(q:any)=>({data:{...snapshot,items:q.page===2?[second]:items,total:26,page:q.page,limit:25}} as any));
 api.detail.mockImplementation(async(id:string)=>({data:items.find(r=>r._id===id)||second} as any)); mount();
 fireEvent.click(await screen.findByRole('link',{name:'View receipt Payer 24'})); await screen.findByText('Receipt 25 of 26'); fireEvent.click(screen.getByRole('button',{name:'Next receipt'}));
 await screen.findByText('Receipt 26 of 26'); expect(screen.getByRole('button',{name:'Next receipt'})).toBeDisabled(); expect(screen.getByRole('button',{name:'Previous receipt'})).toBeEnabled();
});

it('omits account/reference inputs and keeps phone plus optional transaction ID on failed capture',async()=>{
 mount();fireEvent.click(screen.getByRole('button',{name:'New receipt'}));
 expect(screen.queryByLabelText('Receiving account (optional)')).not.toBeInTheDocument();
 expect(screen.queryByLabelText('Reference (optional)')).not.toBeInTheDocument();
 expect(screen.getByLabelText('Transaction ID (optional)')).not.toBeRequired();
 fireEvent.change(screen.getByLabelText('Phone number (optional)'),{target:{value:'+420 777 123 456'}});
 fireEvent.change(screen.getByLabelText('Amount received'),{target:{value:'42.00'}});
 api.create.mockRejectedValue(new Error('Timeout'));fireEvent.click(screen.getByRole('button',{name:'Save receipt'}));
 await screen.findByRole('alert');
 expect(api.create.mock.calls[0][0]).not.toHaveProperty('account');
 expect(api.create.mock.calls[0][0]).not.toHaveProperty('reference');
 expect(api.create).toHaveBeenCalledWith(expect.objectContaining({externalId:'',phone:'+420 777 123 456'}));
 expect(screen.getByLabelText('Phone number (optional)')).toHaveValue('+420 777 123 456');
});
it('finds request by client or number and fills its relationships without reconciling automatically',async()=>{
 (clientsApi.getAll as jest.Mock).mockResolvedValue({data:[{_id:'client',firstName:'Synthetic',lastName:'Client',display_id:101}]});
 (paymentRequestsApi.getAllFresh as jest.Mock).mockResolvedValue({data:[{_id:'request',display_id:1243,invoiceNumber:'001243',clientId:'client',bookingId:'booking',currency:'PLN',status:'pending'}]});
 mount();fireEvent.click(await screen.findByRole('button',{name:'Payment from SP for receipt Synthetic Payer'}));
 const search=await screen.findByLabelText('Search payment request number or client');
 fireEvent.change(search,{target:{value:'Synthetic Client'}});
 expect(screen.getByRole('option',{name:/#1243.*Synthetic Client/})).toBeInTheDocument();
 fireEvent.change(screen.getByLabelText('Payment request (optional)'),{target:{value:'request'}});
 expect(screen.getByLabelText('Reconciliation client')).toHaveValue('client');
 await waitFor(()=>expect(api.candidates).toHaveBeenCalledWith('receipt',{clientId:'client',paymentRequestId:'request'}));
 expect(api.reconcile).not.toHaveBeenCalled();
 await waitFor(()=>expect(screen.getByRole('button',{name:'Create payment'})).toBeEnabled());
});
it('keeps candidate lookup errors retryable while in link mode, and blocks confirmation until they clear',async()=>{
 api.candidates.mockImplementation((_id, params)=> params?.clientId ? Promise.reject({response:{data:{message:'Lookup failed'}}}) : Promise.resolve({data:{payments:[],requests:[]}} as any));
 mount();fireEvent.click(await screen.findByRole('button',{name:'Payment from SP for receipt Synthetic Payer'}));
 fireEvent.click(await screen.findByRole('button',{name:'Have an existing payment for this already? Link it instead →'}));
 fireEvent.change(await screen.findByLabelText('Reconciliation client'),{target:{value:'client'}});
 const retry=await screen.findByRole('button',{name:'Retry matching payments'});
 expect(screen.getByRole('button',{name:'Confirm link to existing payment'})).toBeDisabled();
 api.candidates.mockResolvedValue({data:{payments:[],requests:[]}} as any);fireEvent.click(retry);
 await waitFor(()=>expect(screen.getByText('No matching payment found.')).toBeInTheDocument());
 expect(api.reconcile).not.toHaveBeenCalled();
});
it('can retry a pending reconciliation after closing an unfinished candidate lookup',async()=>{
 api.candidates.mockResolvedValueOnce({data:{payments:[],requests:[]}} as any).mockImplementationOnce(()=>new Promise(()=>{}));
 mount();fireEvent.click(await screen.findByRole('button',{name:'Payment from SP for receipt Synthetic Payer'}));
 fireEvent.click(await screen.findByRole('button',{name:'Have an existing payment for this already? Link it instead →'}));
 await screen.findByText('Loading matching payments…');
 fireEvent.keyDown(document,{key:'Escape'});
 await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
 api.detail.mockResolvedValue({data:{...row,reconciliationPending:true,reconciliation:{action:'link',paymentId:'payment',targets:{clientId:'client'}}}} as any);
 api.candidates.mockResolvedValue({data:{payments:[],requests:[]}} as any);
 fireEvent.click(screen.getByRole('button',{name:'Payment from SP for receipt Synthetic Payer'}));
 fireEvent.click(await screen.findByLabelText(/I checked the original transaction/));
 await waitFor(()=>expect(screen.getByRole('button',{name:'Retry reconciliation'})).toBeEnabled());
});

it('shows exact matches but requires explicit payment selection and staff approval',async()=>{
 const payment={_id:'payment',display_id:1001,amount:5100,currency:'PLN',paymentRequestId:'request',clientId:'client',bookingId:'booking'};
 const request={_id:'request',display_id:1243,clientId:'client',bookingId:'booking',currency:'PLN',status:'pending'};
 api.candidates.mockResolvedValue({data:{payments:[payment],requests:[request],match:{status:'exact_request',requestId:'request',clientId:'client',bookingId:'booking',paymentId:'payment',phoneMatch:true}}} as any);
 (paymentRequestsApi.getAllFresh as jest.Mock).mockResolvedValue({data:[request]});(bookingsApi.getAll as jest.Mock).mockResolvedValue({data:[{_id:'booking',clientId:'client',currency:'PLN'}]});
 mount();fireEvent.click(await screen.findByRole('button',{name:'Payment from SP for receipt Synthetic Payer'}));
 expect(await screen.findByRole('checkbox',{name:'Select payment #1001'})).not.toBeChecked();expect(screen.queryByLabelText('Payment request (optional)')).not.toBeInTheDocument();
 expect(screen.getByRole('button',{name:'Confirm link to existing payment'})).toBeDisabled();expect(api.reconcile).not.toHaveBeenCalled();expect(screen.getByText(/Client, booking and request are prefilled/)).toBeInTheDocument();
});
it('corrects only the date on a converted receipt and records the reason',async()=>{
 const linked={...row,status:'converted',revision:2,paymentId:'payment',payment:{display_id:1001,amount:5100,currency:'PLN',status:'completed'}};
 api.list.mockResolvedValue({data:{...snapshot,items:[linked]}} as any);api.detail.mockResolvedValue({data:linked} as any);
 api.correctDate.mockResolvedValue({data:{...linked,receivedDate:'2026-10-17',revision:4}} as any);
 mount();fireEvent.click(await screen.findByRole('button',{name:'Edit receipt Synthetic Payer'}));
 const input=await screen.findByLabelText('Correct received date');expect(screen.queryByLabelText('Amount received')).not.toBeInTheDocument();
 fireEvent.change(input,{target:{value:'2026-10-17'}});fireEvent.change(screen.getByLabelText('Reason for correction'),{target:{value:'Bank statement date'}});fireEvent.click(screen.getByRole('button',{name:'Save receipt correction'}));
 await waitFor(()=>expect(api.correctDate).toHaveBeenCalledWith('receipt',{revision:2,receivedDate:'2026-10-17',reason:'Bank statement date'}));expect(api.edit).not.toHaveBeenCalled();expect(api.reconcile).not.toHaveBeenCalled();
 expect(await screen.findByText(/Received date corrected on the scratchpad/)).toBeInTheDocument();
});

it('renders the amount/currency correction form with the receipt\'s current values on a converted receipt',async()=>{
 const linked={...row,status:'converted',revision:2,paymentId:'payment',payment:{display_id:1001,amount:5100,currency:'PLN',status:'completed'}};
 api.list.mockResolvedValue({data:{...snapshot,items:[linked]}} as any);api.detail.mockResolvedValue({data:linked} as any);
 mount();fireEvent.click(await screen.findByRole('button',{name:'Edit receipt Synthetic Payer'}));
 await screen.findByLabelText('Correct amount');
 await waitFor(()=>expect(screen.getByLabelText('Correct amount')).toHaveValue('5100.00'));
 expect(screen.getByLabelText('Correct currency')).toHaveValue('PLN');
 expect(screen.getByLabelText('Reason for correction')).toHaveValue('');
 expect(screen.getByRole('button',{name:'Save receipt correction'})).toBeDisabled();
});

it('corrects amount and currency on a converted receipt and records the reason',async()=>{
 const linked={...row,status:'converted',revision:2,paymentId:'payment',payment:{display_id:1001,amount:5100,currency:'PLN',status:'completed'}};
 api.list.mockResolvedValue({data:{...snapshot,items:[linked]}} as any);api.detail.mockResolvedValue({data:linked} as any);
 api.correctAmountCurrency.mockResolvedValue({data:{...linked,amount:'5200.00',currency:'EUR',revision:4}} as any);
 mount();fireEvent.click(await screen.findByRole('button',{name:'Edit receipt Synthetic Payer'}));
 fireEvent.change(await screen.findByLabelText('Correct amount'),{target:{value:'5200.00'}});
 fireEvent.change(screen.getByLabelText('Correct currency'),{target:{value:'EUR'}});
 fireEvent.change(screen.getByLabelText('Reason for correction'),{target:{value:'Wrong currency recorded'}});
 fireEvent.click(screen.getByRole('button',{name:'Save receipt correction'}));
 await waitFor(()=>expect(api.correctAmountCurrency).toHaveBeenCalledWith('receipt',{revision:2,amount:5200,currency:'EUR',reason:'Wrong currency recorded'}));
 expect(api.correctDate).not.toHaveBeenCalled();expect(api.reconcile).not.toHaveBeenCalled();
 expect(await screen.findByText(/Amount\/currency corrected on the scratchpad/)).toBeInTheDocument();
});

it('shows a blocking amount/currency correction error without crashing and keeps the entered values',async()=>{
 const linked={...row,status:'converted',revision:2,paymentId:'payment',payment:{display_id:1001,amount:5100,currency:'PLN',status:'completed'}};
 api.list.mockResolvedValue({data:{...snapshot,items:[linked]}} as any);api.detail.mockResolvedValue({data:linked} as any);
 api.correctAmountCurrency.mockRejectedValue({response:{data:{message:'Currency differs from the linked payment request. Use the payment’s own edit page for cross-currency corrections, or unlink the request first.'}}});
 mount();fireEvent.click(await screen.findByRole('button',{name:'Edit receipt Synthetic Payer'}));
 fireEvent.change(await screen.findByLabelText('Correct amount'),{target:{value:'5100.00'}});
 fireEvent.change(screen.getByLabelText('Correct currency'),{target:{value:'EUR'}});
 fireEvent.change(screen.getByLabelText('Reason for correction'),{target:{value:'Fix currency'}});
 fireEvent.click(screen.getByRole('button',{name:'Save receipt correction'}));
 await screen.findByRole('alert');
 expect(screen.getByText(/Currency differs from the linked payment request/)).toBeInTheDocument();
 expect(screen.getByLabelText('Correct amount')).toHaveValue('5100.00');
 expect(screen.getByLabelText('Correct currency')).toHaveValue('EUR');
});

it('disables the amount/currency inputs and offers a retry while a correction is pending',async()=>{
 const pendingCorrection={...row,status:'converted',revision:2,paymentId:'payment',payment:{display_id:1001,amount:5100,currency:'PLN',status:'completed'},amountCurrencyCorrection:{amountMinor:520000,currency:'EUR',reason:'Fix currency'},amountCurrencyCorrectionError:'Could not complete the amount/currency correction. Retry to resume.'};
 api.list.mockResolvedValue({data:{...snapshot,items:[pendingCorrection]}} as any);api.detail.mockResolvedValue({data:pendingCorrection} as any);
 mount();fireEvent.click(await screen.findByRole('button',{name:'Edit receipt Synthetic Payer'}));
 await screen.findByLabelText('Correct amount');
 await waitFor(()=>expect(screen.getByLabelText('Correct amount')).toHaveValue('5200.00'));
 expect(screen.getByLabelText('Correct amount')).toBeDisabled();
 expect(screen.getByLabelText('Correct currency')).toBeDisabled();
 expect(screen.getByLabelText('Reason for correction')).toBeDisabled();
 expect(screen.getByRole('button',{name:'Retry receipt correction'})).toBeInTheDocument();
 expect(screen.getAllByText('Could not complete the amount/currency correction. Retry to resume.').length).toBeGreaterThanOrEqual(1);
 expect(screen.getByLabelText('Correct received date')).toBeEnabled();
});

it('distinguishes same-client requests by requested amount/currency, not the full booking quote',async()=>{
 (clientsApi.getAll as jest.Mock).mockResolvedValue({data:[{_id:'client',firstName:'Synthetic',lastName:'Payer'}]});
 (paymentRequestsApi.getAllFresh as jest.Mock).mockResolvedValue({data:[
  {_id:'request-a',display_id:1352,clientId:'client',currency:'PLN',status:'pending',requestedAmount:5100.5,fullPrice:20000},
  {_id:'request-b',display_id:1351,clientId:'client',currency:'PLN',status:'pending',requestedAmount:2500.75,fullPrice:20000},
  {_id:'request-c',display_id:1350,clientId:'client',currency:'EUR',status:'pending',requestedAmount:0,amountPaid:999},
  {_id:'request-legacy',display_id:1349,clientId:'client',currency:'CZK',status:'pending',amountPaid:125},
  {_id:'request-missing',display_id:1348,clientId:'client',currency:'USD',status:'pending'},
 ]});
 mount();fireEvent.click(await screen.findByRole('button',{name:'Payment from SP for receipt Synthetic Payer'}));
 const first=await screen.findByRole('option',{name:/#1352.*Requested: 5,100.50 PLN/});expect(first).toBeInTheDocument();
 expect(screen.getByRole('option',{name:/#1351.*Requested: 2,500.75 PLN/})).toBeInTheDocument();expect(screen.getByRole('option',{name:/#1350.*Requested: 0.00 EUR/})).toBeInTheDocument();
 expect(screen.getByRole('option',{name:/#1349.*Requested: 125.00 CZK/})).toBeInTheDocument();expect(screen.getByRole('option',{name:/#1348.*Requested amount unavailable/})).toBeInTheDocument();
 fireEvent.change(screen.getByLabelText('Payment request (optional)'),{target:{value:'request-a'}});expect(screen.getByLabelText('Payment request (optional)')).toHaveDisplayValue(/Requested: 5,100.50 PLN/);expect(api.reconcile).not.toHaveBeenCalled();
});
it('finds booking-review cases with actual request and existing-booking links without creating records',async()=>{
 const needed={...row,status:'converted',bookingReview:{kind:'booking_needed',label:'Review booking creation',message:'Confirm the retreat booking.',client:{_id:'client',firstName:'Synthetic',lastName:'Client'},request:{_id:'request-live',invoiceNumber:'1907'},bookings:[]}};
 const existing={...row,_id:'existing-row',status:'converted',bookingReview:{kind:'existing_booking',label:'Review existing booking',message:'Check the existing booking first.',client:{_id:'client'},request:null,bookings:[{_id:'booking-live',bookingNumber:1908,status:'confirmed'}]}};
 api.list.mockImplementation(async params=>({data:params.status==='booking-review'?{...snapshot,items:[needed,existing],total:2}:snapshot} as any));
 mount();fireEvent.click(await screen.findByRole('button',{name:'Booking review',exact:true}));
 await waitFor(()=>expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({status:'booking-review',page:1})));
 expect(await screen.findByRole('link',{name:'Review request',exact:true})).toHaveAttribute('href','/admin/payment-requests/request-live');
 expect(screen.getByRole('link',{name:'Booking #1908 · confirmed'})).toHaveAttribute('href','/admin/bookings/booking-live');expect(screen.getByText('#1907')).toBeInTheDocument();expect(screen.getByText('Review booking creation')).toBeInTheDocument();
 expect(api.reconcile).not.toHaveBeenCalled();expect(api.create).not.toHaveBeenCalled();expect(bookingsApi.getAll).not.toHaveBeenCalled();
});

it('shows scratchpad, payment and booking numbers with explicit navigation links',async()=>{
  api.list.mockResolvedValue({data:{...snapshot,items:[{...row,display_id:919,status:'converted',payment:{_id:'pay-919',display_id:1202,bookingId:'book-919',booking:{_id:'book-919',bookingNumber:1333}}}]}} as any);
  mount();
  expect(await screen.findByRole('link',{name:'SP-919'})).toHaveAttribute('href','/admin/payments/scratchpad/receipt');
  expect(screen.getByRole('link',{name:'#1202'})).toHaveAttribute('href','/admin/payments/pay-919');
  expect(screen.getByRole('link',{name:'#1333'})).toHaveAttribute('href','/admin/bookings/book-919');
  expect(api.reconcile).not.toHaveBeenCalled();
});
it('offers booking linking for a payment with no booking, without claiming a booking exists',async()=>{
  api.list.mockResolvedValue({data:{...snapshot,items:[{...row,display_id:920,status:'converted',payment:{_id:'unbooked-payment',display_id:1203}}]}} as any);
  mount();expect(await screen.findByRole('link',{name:'Link booking'})).toHaveAttribute('href','/admin/payments/unbooked-payment');
  expect(api.reconcile).not.toHaveBeenCalled();
});
it('opens the existing-payment review flow directly from the grid',async()=>{
  mount();fireEvent.click(await screen.findByRole('button',{name:'Link payment',exact:true}));
  expect(await screen.findByRole('button',{name:'Confirm link to existing payment'})).toBeDisabled();
  expect(screen.queryByLabelText(/I checked the original transaction/)).not.toBeInTheDocument();
  expect(api.reconcile).not.toHaveBeenCalled();
});
it('shows the receipt email envelope beside its own linked payment ID',async()=>{
 api.list.mockResolvedValue({data:{...snapshot,items:[{...row,status:'converted',paymentId:'payment-a',payment:{_id:'payment-a',display_id:1938,receiptEmail:{status:'sent'}}},{...row,_id:'other',status:'converted',paymentId:'payment-b',payment:{_id:'payment-b',display_id:1939,receiptEmail:{status:'not_sent'}}}]}} as any);
 mount();const sent=await screen.findByRole('img',{name:'Receipt email sent'});expect(sent.closest('td')).toHaveTextContent('#1938');expect(screen.getByRole('img',{name:'No receipt email recorded for this payment'}).closest('td')).toHaveTextContent('#1939');expect(screen.getByRole('link',{name:'#1938'})).toHaveAttribute('href','/admin/payments/payment-a');
});

it('search filters work independently and changing them clears an existing selection',async()=>{
 api.candidates.mockResolvedValue({data:{payments:[{_id:'payment',display_id:1401,clientId:'client',amount:5100,currency:'PLN',paymentDate:'2026-10-16',status:'completed'}],requests:[],total:1,page:1,limit:25}} as any);
 mount();fireEvent.click(await screen.findByRole('button',{name:'Link payment',exact:true}));
 fireEvent.click(await screen.findByRole('button',{name:'Clear payment filters'}));
 fireEvent.change(screen.getByLabelText('Payment amount'),{target:{value:'5100'}});
 fireEvent.change(screen.getByLabelText('Match filters'),{target:{value:'any'}});
 await waitFor(()=>expect(api.candidates).toHaveBeenLastCalledWith('receipt',expect.objectContaining({search:'true',amount:'5100',dateFrom:'',dateTo:'',clientId:'',bookingId:'',matchMode:'any'})));
 fireEvent.click(await screen.findByRole('checkbox',{name:'Select payment #1401'}));
 expect(screen.getByRole('checkbox',{name:'Select payment #1401'})).toBeChecked();
 fireEvent.change(screen.getByLabelText('Payment date from'),{target:{value:'2026-10-01'}});
 expect(screen.getByRole('button',{name:'Confirm link to existing payment'})).toBeDisabled();
 await waitFor(()=>expect(screen.getByRole('checkbox',{name:'Select payment #1401'})).not.toBeChecked());
 expect(api.reconcile).not.toHaveBeenCalled();
});

it('explicitly attaches a selected existing payment to a compatible request before scratchpad confirmation',async()=>{
 const payment={_id:'payment',display_id:1401,clientId:'client',amount:5100,currency:'PLN',status:'completed'};
 api.candidates.mockResolvedValue({data:{payments:[payment],requests:[]}} as any);
 (paymentRequestsApi.getAllFresh as jest.Mock).mockResolvedValue({data:[{_id:'request',display_id:1243,clientId:'client',currency:'PLN',status:'pending',requestedAmount:5100}]});
 (paymentsApi.linkRequest as jest.Mock).mockResolvedValue({data:{...payment,paymentRequestId:'request'}});
 mount();fireEvent.click(await screen.findByRole('button',{name:'Link payment',exact:true}));
 fireEvent.click(await screen.findByRole('checkbox',{name:'Select payment #1401'}));
 fireEvent.change(screen.getByLabelText('Link selected payment to a payment request (optional)'),{target:{value:'request'}});
 fireEvent.click(screen.getByRole('button',{name:'Link payment to request',exact:true}));
 await waitFor(()=>expect(paymentsApi.linkRequest).toHaveBeenCalledWith('payment','request'));
 expect(await screen.findByRole('link',{name:'View linked request'})).toHaveAttribute('href','/admin/payment-requests/request');
 expect(api.reconcile).not.toHaveBeenCalled();
});

it('clears a saved pending request link after successful retry so receipt confirmation can proceed',async()=>{
 const payment={_id:'payment',display_id:1401,clientId:'client',paymentRequestId:'request',requestLinkPending:true,amount:5100,currency:'PLN',status:'completed'};
 api.candidates.mockResolvedValue({data:{payments:[payment],requests:[]}} as any);
 (paymentsApi.linkRequest as jest.Mock).mockResolvedValue({data:{...payment,requestLinkPending:undefined}});
 mount();fireEvent.click(await screen.findByRole('button',{name:'Link payment',exact:true}));
 fireEvent.click(await screen.findByRole('checkbox',{name:'Select payment #1401'}));
 fireEvent.click(screen.getByRole('button',{name:'Retry payment request link'}));
 await waitFor(()=>expect(screen.queryByRole('button',{name:'Retry payment request link'})).not.toBeInTheDocument());
 fireEvent.click(screen.getByLabelText(/I checked the original transaction/));
 await waitFor(()=>expect(screen.getByRole('button',{name:'Confirm link to existing payment'})).toBeEnabled());
});

// PPVC-912: one deliberate transaction review supplies both API gates. Missing
// receiving-account metadata must never require discovering a second checkbox.
it('links a missing-account payment after exactly one transaction review, without submitting beforehand',async()=>{
 const payment={_id:'payment',display_id:1211,clientId:'client',bookingId:'booking',paymentRequestId:'request',amount:2400,currency:'USD',paymentMethod:'paypal',paymentDate:'2026-10-26'};
 api.detail.mockResolvedValue({data:{...row,account:undefined,accountKey:undefined,amount:'2400.00',currency:'USD',receivedDate:'2026-10-27'}} as any);
 api.candidates.mockResolvedValue({data:{payments:[payment],requests:[]}} as any);
 api.reconcile.mockResolvedValue({data:{...row,status:'converted',paymentId:'payment'}} as any);
 mount();fireEvent.click(await screen.findByRole('button',{name:'Link payment',exact:true}));
 fireEvent.click(await screen.findByRole('checkbox',{name:'Select payment #1211'}));
 expect(screen.getByText(/Account details are missing/)).toBeInTheDocument();
 expect(screen.getAllByRole('checkbox')).toHaveLength(2); // selection + one review
 const submit=screen.getByRole('button',{name:'Confirm link to existing payment'});
 expect(submit).toBeDisabled();expect(api.reconcile).not.toHaveBeenCalled();
 fireEvent.click(screen.getByLabelText(/I checked the original transaction/));
 await waitFor(()=>expect(submit).toBeEnabled());fireEvent.click(submit);
 await waitFor(()=>expect(api.reconcile).toHaveBeenCalledTimes(1));
 expect(api.reconcile).toHaveBeenCalledWith('receipt',expect.objectContaining({action:'link',paymentId:'payment',clientId:'client',bookingId:'booking',paymentRequestId:'request',confirm:true,confirmAccount:true,revision:0}));
});
it('requires a fresh transaction review after changing payment or search filters',async()=>{
 api.candidates.mockResolvedValue({data:{payments:[{_id:'a',display_id:1211,clientId:'client'},{_id:'b',display_id:1212,clientId:'client'}],requests:[]}} as any);
 mount();fireEvent.click(await screen.findByRole('button',{name:'Link payment',exact:true}));
 const a=await screen.findByRole('checkbox',{name:'Select payment #1211'}),b=screen.getByRole('checkbox',{name:'Select payment #1212'});
 fireEvent.click(a);fireEvent.click(screen.getByLabelText(/I checked the original transaction/));
 const submit=screen.getByRole('button',{name:'Confirm link to existing payment'});await waitFor(()=>expect(submit).toBeEnabled());
 fireEvent.click(b);expect(a).not.toBeChecked();expect(b).toBeChecked();expect(submit).toBeDisabled();
 expect(screen.getByLabelText(/I checked the original transaction/)).not.toBeChecked();
 fireEvent.click(screen.getByLabelText(/I checked the original transaction/));
 fireEvent.change(screen.getByLabelText('Payment amount'),{target:{value:'5100'}});
 expect(submit).toBeDisabled();expect(screen.queryByLabelText(/I checked the original transaction/)).not.toBeInTheDocument();
 await waitFor(()=>expect(api.candidates).toHaveBeenLastCalledWith('receipt',expect.objectContaining({amount:'5100'})));
 fireEvent.click(await screen.findByRole('checkbox',{name:'Select payment #1211'}));
 expect(screen.getByLabelText(/I checked the original transaction/)).not.toBeChecked();expect(api.reconcile).not.toHaveBeenCalled();
});

it('keeps receipt fields and client/PR together on failed edit and sends one atomic save without reconciliation',async()=>{
 (paymentRequestsApi.getAllFresh as jest.Mock).mockResolvedValue({data:[{_id:'request',display_id:3100,clientId:'client',currency:'PLN',requestedAmount:1000,status:'pending'}]});
 (paymentRequestsApi.getSettlement as jest.Mock).mockResolvedValue({data:{amountOutstanding:600}});
 api.edit.mockRejectedValue({response:{data:{message:'Retry this edit'}}});
 render(<MemoryRouter initialEntries={['/admin/payments/scratchpad/receipt/edit']}><PaymentScratchpadPage/></MemoryRouter>);
 const picker=await screen.findByLabelText('Payment request (optional)',{exact:true});fireEvent.change(picker,{target:{value:'request'}});fireEvent.change(screen.getByLabelText('Notes (optional)'),{target:{value:'Keep matching'}});fireEvent.click(screen.getByRole('button',{name:'Save receipt',exact:true}));
 await screen.findByRole('alert');expect(picker).toHaveValue('request');expect(screen.getByLabelText('Receipt client (optional)')).toHaveValue('client');expect(screen.getByLabelText('Notes (optional)')).toHaveValue('Keep matching');
 expect(screen.queryByLabelText(/Receiving account|^Reference \(optional\)/)).toBeNull();
 expect(api.edit.mock.calls[0][1]).not.toHaveProperty('account');
 expect(api.edit.mock.calls[0][1]).not.toHaveProperty('reference');
 expect(api.edit).toHaveBeenCalledTimes(1);expect(api.edit).toHaveBeenCalledWith('receipt',expect.objectContaining({revision:0,notes:'Keep matching',matchingDetails:{clientId:'client',paymentRequestId:'request'}}));expect(api.reconcile).not.toHaveBeenCalled();
});

it('saves money before the date using the returned revision and the same reason',async()=>{
 const linked={...row,status:'converted',revision:2,paymentId:'payment',payment:{display_id:1001,amount:5100,currency:'PLN',status:'completed'}};
 api.list.mockResolvedValue({data:{...snapshot,items:[linked]}} as any);api.detail.mockResolvedValue({data:linked} as any);
 api.correctAmountCurrency.mockResolvedValue({data:{...linked,amount:'5200.00',revision:5}} as any);
 api.correctDate.mockResolvedValue({data:{...linked,amount:'5200.00',receivedDate:'2026-10-18',revision:7}} as any);
 mount();fireEvent.click(await screen.findByRole('button',{name:'Edit receipt Synthetic Payer'}));
 fireEvent.change(await screen.findByLabelText('Correct amount'),{target:{value:'5200.00'}});
 fireEvent.change(screen.getByLabelText('Correct received date'),{target:{value:'2026-10-18'}});
 fireEvent.change(screen.getByLabelText('Reason for correction'),{target:{value:'Bank statement correction'}});
 fireEvent.click(screen.getByRole('button',{name:'Save receipt correction'}));
 await waitFor(()=>expect(api.correctDate).toHaveBeenCalledWith('receipt',{revision:5,receivedDate:'2026-10-18',reason:'Bank statement correction'}));
 expect(api.correctAmountCurrency).toHaveBeenCalledWith('receipt',{revision:2,amount:5200,currency:'PLN',reason:'Bank statement correction'});
 expect(await screen.findByText('Receipt corrections saved on the scratchpad and linked payment.')).toBeInTheDocument();
});

it('grid deletion identifies the receipt, cancels safely, retains reason on failure and retries before removing the row',async()=>{
 api.delete.mockRejectedValueOnce({response:{data:{message:'Delete failed; retry'}}}).mockResolvedValueOnce({data:{deleted:true,paymentPreserved:false}} as any);mount();const remove=await screen.findByRole('button',{name:'Delete receipt receipt'});fireEvent.click(remove);let dialog=await screen.findByRole('dialog',{name:'Delete scratchpad receipt?'});expect(dialog).toHaveTextContent('Synthetic Payer');expect(dialog).toHaveTextContent('stay unchanged');fireEvent.click(screen.getByRole('button',{name:'Cancel',exact:true}));await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());expect(api.delete).not.toHaveBeenCalled();
 fireEvent.click(remove);await screen.findByRole('dialog');fireEvent.change(screen.getByLabelText('Reason for deletion'),{target:{value:'Duplicate bank entry'}});fireEvent.click(screen.getByRole('button',{name:'Delete from scratchpad'}));expect(await screen.findByRole('alert')).toHaveTextContent('Delete failed');expect(screen.getByLabelText('Reason for deletion')).toHaveValue('Duplicate bank entry');api.list.mockResolvedValue({data:{...snapshot,items:[],total:0,totals:[]}} as any);fireEvent.click(screen.getByRole('button',{name:'Delete from scratchpad'}));await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());expect(api.delete).toHaveBeenLastCalledWith('receipt',{revision:0,reason:'Duplicate bank entry'});expect(screen.queryByRole('link',{name:'View receipt Synthetic Payer'})).not.toBeInTheDocument();
});
it('denies grid edit/delete without capabilities and disables removal during a pending correction',async()=>{
 const view=render(<FinanceAccessContext.Provider value={()=>false}><MemoryRouter initialEntries={['/admin/payments/scratchpad']}><PaymentScratchpadPage/></MemoryRouter></FinanceAccessContext.Provider>);expect(await screen.findByRole('button',{name:'Delete receipt receipt'})).toBeDisabled();expect(screen.getByRole('button',{name:'Edit receipt Synthetic Payer'})).toBeDisabled();view.unmount();api.list.mockResolvedValue({data:{...snapshot,items:[{...row,status:'converted',detailsCorrection:{reason:'Resume'}}]}} as any);mount();expect(await screen.findByRole('button',{name:'Delete receipt receipt'})).toBeDisabled();
});
it('saving linked receipt metadata preserves unsaved money/date corrections in the other form',async()=>{
 const converted={...row,status:'converted',paymentId:'payment',payment:{amount:5100,currency:'PLN'},reconciliationPending:false};api.list.mockResolvedValue({data:{...snapshot,items:[converted]}} as any);api.detail.mockResolvedValue({data:converted} as any);api.edit.mockResolvedValue({data:{...converted,revision:2,payer:'Corrected'}} as any);mount();fireEvent.click(await screen.findByRole('button',{name:'Edit receipt Synthetic Payer'}));await screen.findByRole('region',{name:'Edit receipt details'});fireEvent.change(screen.getByLabelText('Correct amount'),{target:{value:'5200.00'}});fireEvent.change(screen.getByLabelText('Correct received date'),{target:{value:'2026-10-17'}});fireEvent.change(screen.getByLabelText('Reason for details correction'),{target:{value:'Correct metadata'}});fireEvent.click(screen.getByRole('button',{name:'Save receipt details'}));await screen.findByText(/Receipt details saved on the scratchpad/);expect(screen.getByLabelText('Correct amount')).toHaveValue('5200.00');expect(screen.getByLabelText('Correct received date')).toHaveValue('2026-10-17');
});
