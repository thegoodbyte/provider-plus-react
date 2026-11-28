import ScratchpadRefundMatch from './ScratchpadRefundMatch';
import { createPortal } from 'react-dom';
import ScratchpadReceiptDetailsForm from './ScratchpadReceiptDetailsForm';
import { MONEY_CURRENCIES } from '../config/moneyCurrencies';
import { useFinancePermission } from '../finance/FinanceAccessContext';
import ScratchpadBookingNextStep from './ScratchpadBookingNextStep';
import ExistingPaymentPicker from './ExistingPaymentPicker';
import ScratchpadEditMatching from './ScratchpadEditMatching';
import ScratchpadGuidedMatch from './ScratchpadGuidedMatch';
import ScratchpadReceiptEmailStatus from './ScratchpadReceiptEmailStatus';
import { clientBookingsPath } from './PaymentRequestBookingLinks';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Modal, message } from 'antd';
import { Eye, Pencil, Trash2, Link2, ChevronLeft, ChevronRight, Ban, X, History, ArrowRight } from 'lucide-react';
import { clientsApi, bookingsApi, paymentRequestsApi, paymentsApi, scratchpadApi, ScratchpadReceipt, ScratchpadSnapshot } from '../services/api';
import SearchableClientSelect from './SearchableClientSelect';
import ScratchpadOverview, { ScratchpadRefresh } from './ScratchpadOverview';
import AppleButton from './AppleButton';
import { Card, Badge, Modal as ReceiptDeleteModal } from './ui';

const SCRATCHPAD_STEPS = [
  { key: 'record', label: 'Record receipt' },
  { key: 'match', label: 'Match payment request & confirm' },
  { key: 'booking', label: 'Create or open booking' },
] as const;

const fieldClass = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900';
const buttonClass = 'rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50';
const primaryClass = 'rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700 disabled:opacity-50';
const scratchpadLabel = (row: ScratchpadReceipt) => row.display_id ? `SP-${row.display_id}` : row._id;
const providers: Record<string, string> = { csob: 'ČSOB', revolut: 'Revolut', paypal: 'PayPal' };
const currencies = MONEY_CURRENCIES;
const resolveId = (v: any): string => typeof v === 'object' ? v?._id || '' : v || '';
const errorText = (e: any) => {
  const message = e?.response?.data?.message;
  return Array.isArray(message) ? message.join(' ') : message || 'Could not save or load this information. Your form values are retained; please retry.';
};
const blankForm = () => ({ captureKey: crypto.randomUUID(), receivedDate: new Date().toLocaleDateString('en-CA'), amount: '', currency: 'PLN', provider: 'csob', account: '', payer: '', phone: '', externalId: '', reference: '', requestNumber: '', notes: '', matchingDetails: {clientId:'',paymentRequestId:''} });
const defaultFilters = { from: '', to: '', provider: '', account: '', currency: '', search: '', status: 'unassigned', sort: 'date-desc' };
const historyFields: Record<string,string> = { receivedDate: 'Received date', amountMinor: 'Amount (minor units)', currency: 'Currency', provider: 'Provider', account: 'Account', payer: 'Payer', phone: 'Phone number', externalId: 'Transaction ID', reference: 'Reference', requestNumber: 'Request hint', notes: 'Notes', matchedClientId: 'Client', matchedPaymentRequestId: 'Payment request', matchedBookingId: 'Booking', status: 'Status', reason: 'Reason', message: 'Result' };
function SearchableSelect({ id, value, options, placeholder, onChange }: { id: string; name: string; value: string; options: Array<{id:string;label:string;sublabel?:string}>; placeholder: string; onChange: (id:string)=>void }) {
  const [search,setSearch] = useState('');
  return <div className="space-y-2"><input className={fieldClass} aria-label={placeholder} placeholder={placeholder} value={search} onChange={e=>setSearch(e.target.value)} /><select id={id} className={fieldClass} value={value} onChange={e=>onChange(e.target.value)}>{options.filter(o=>o.id === value || !o.id || `${o.label} ${o.sublabel || ''}`.toLowerCase().includes(search.toLowerCase())).map(o=><option key={o.id} value={o.id}>{o.label}{o.sublabel ? ` · ${o.sublabel}` : ''}</option>)}</select></div>;
}

export default function PaymentScratchpadPage() {
  const preserveFinancialDrafts=useRef(false);
  const canFinance=useFinancePermission();
  const [deleteRow,setDeleteRow]=useState<ScratchpadReceipt|null>(null);
  const [deleteReason,setDeleteReason]=useState('');
  const [deleteBusy,setDeleteBusy]=useState(false);
  const [deleteError,setDeleteError]=useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const base = '/admin/payments/scratchpad';
  const query = new URLSearchParams(location.search);
  const filters = Object.fromEntries(Object.entries(defaultFilters).map(([key, value]) => [key, query.get(key) ?? value])) as typeof defaultFilters;
  const isBookingReview = filters.status === 'booking-review';
  const isDuplicateReview = filters.status === 'duplicate-review';
  const page = Math.max(1, Number(query.get('page')) || 1);
  const route = location.pathname.split('/scratchpad')[1] || '';
  const recordId = route.split('/')[1];
  const isNew = recordId === 'new';
  const isEdit = route.endsWith('/edit');
  const isIndex = !recordId;
  const filterKey = JSON.stringify(filters);
  const [toast, toastHolder] = message.useMessage();
  const [matching, setMatching] = useState(false);
  const [manualMatching, setManualMatching] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [neighbors, setNeighbors] = useState<{previous?:string;next?:string;position?:number;total:number}>({total:0});
  const navigateTo = (path: string, search = location.search) => {
    if (busy || (dirty && !window.confirm('Discard unsaved receipt changes?'))) return;
    setDirty(false); navigate(path + search);
  };
  const setPage = (value: number | ((page:number)=>number)) => { const q = new URLSearchParams(location.search); q.set('page', String(typeof value === 'function' ? value(page) : value)); navigate(base + '?' + q); };
  const setFilters = (value: typeof defaultFilters) => { const q = new URLSearchParams(location.search); Object.entries(value).forEach(([k,v]) => q.set(k,v)); q.set('page','1'); navigate(base + '?' + q); };
  const [snapshot, setSnapshot] = useState<ScratchpadSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<string>(location.state?.scratchpadNotice || '');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<ReturnType<typeof blankForm> | null>(null);
  const [selected, setSelected] = useState<ScratchpadReceipt | null>(null);
  const [editing, setEditing] = useState(false);
  const [reason, setReason] = useState('');
  const [dateDraft, setDateDraft] = useState('');
  const [amountDraft, setAmountDraft] = useState('');
  const [currencyDraft, setCurrencyDraft] = useState('');
  const [amountCurrencyReason, setAmountCurrencyReason] = useState('');
  const [clients, setClients] = useState<any[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<{ payments: any[]; requests: any[]; match?: any; total?: number; page?: number; limit?: number }>({ payments: [], requests: [] });
  const [target, setTarget] = useState({ clientId: '', bookingId: '', paymentRequestId: '', paymentId: '', action: 'convert', confirmAccount: false });
  // PPVC-917: the common case is "this money arrived, make it a payment" --
  // linkMode gates the secondary "I already have a payment for this"
  // path (candidate search, confirm-match checkbox) behind an explicit
  // opt-in, instead of showing it by default for every receipt.
  const [linkMode, setLinkMode] = useState(false);
  const emptyPaymentSearch = { term: '', clientId: '', bookingId: '', amount: '', dateFrom: '', dateTo: '', matchMode: 'all', page: 1 };
  const [paymentSearch, setPaymentSearch] = useState(emptyPaymentSearch);
  const changePaymentSearch = (changes: Partial<typeof emptyPaymentSearch>) => {
    setError('');
    setPaymentSearch(previous => ({ ...previous, ...changes, page: changes.page || 1 }));
    setTarget(previous => ({ ...previous, paymentId: '', confirmAccount: false }));
    setRequestLinkId(''); setConfirmed(false);
  };
  const [requestLinkId, setRequestLinkId] = useState('');
  const [candidateLoading, setCandidateLoading] = useState(false);
  const [candidateError, setCandidateError] = useState('');
  const [candidateAttempt, setCandidateAttempt] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const root = useRef<HTMLElement>(null);
  const scrollKey = `scratchpad-scroll:${location.search}`;
  const rememberScroll = () => {
    const values = [window.scrollY]; let parent = root.current?.parentElement;
    while (parent) { values.push(parent.scrollTop); parent = parent.parentElement; }
    sessionStorage.setItem(scrollKey, JSON.stringify(values));
  };
  useEffect(() => {
    if (!isIndex || loading || !snapshot) return;
    const frame = requestAnimationFrame(() => {
      try { const values = JSON.parse(sessionStorage.getItem(scrollKey) || '[]'); if (!values.length) return;
        window.scrollTo(0,values[0]); let parent=root.current?.parentElement, index=1;
        while(parent) {parent.scrollTop=values[index++] || 0;parent=parent.parentElement;}
      } catch { /* A malformed browser scroll preference must not block payments. */ }
    }); return () => cancelAnimationFrame(frame);
  }, [isIndex, loading, snapshot, scrollKey]);
  useEffect(() => {
    if (isIndex && snapshot && !loading && !listError && page > Math.max(1, Math.ceil(snapshot.total / snapshot.limit))) {
      const q = new URLSearchParams(location.search); q.set('page', String(Math.max(1,Math.ceil(snapshot.total/snapshot.limit)))); navigate(`${base}?${q}`,{replace:true});
    }
  }, [isIndex, snapshot, loading, listError, page]);
  const sequence = useRef(0);
  const saving = useRef(false);
  const detailSequence = useRef(0);

  const load = useCallback(async () => {
    const seq = ++sequence.current; setLoading(true); setListError('');
    try {
      const { data } = await scratchpadApi.list({ ...filters, page });
      if (seq === sequence.current) setSnapshot(data);
    } catch (e) { if (seq === sequence.current) setListError(errorText(e)); }
    finally { if (seq === sequence.current) setLoading(false); }
  }, [filterKey, page]);
  useEffect(() => { const timer = setTimeout(load, 200); return () => { clearTimeout(timer); ++sequence.current; }; }, [load]);
  const changeFilter = (key: string, value: string) => setFilters({ ...filters, [key]: value });
  const mutate = async (action: () => Promise<void>) => {
    if (saving.current) return;
    saving.current = true; setBusy(true); setError(''); setNotice('');
    try { await action(); await load(); }
    catch (e) {
      setError(errorText(e)); void toast.error(errorText(e));
      if (selected && !form) try {
        const { data } = await scratchpadApi.detail(selected._id); setSelected(data);
        if (data.reconciliationPending) setTarget(v => ({ ...v, ...data.reconciliation.targets, paymentId: data.reconciliation.paymentId, action: data.reconciliation.action, confirmAccount: data.reconciliation.confirmAccount }));
      } catch { /* Keep the last known receipt and visible error for explicit reload. */ }
    }
    finally { saving.current = false; setBusy(false); }
  };
  const open = async (id: string) => {
    const seq = ++detailSequence.current; setManualMatching(false);
    setRequestLinkId(''); setError(''); setSelected(null); setForm(null); setEditing(false); setReason(''); setConfirmed(false);
    setDetailLoading(true);
    try {
      const [detail, suggestions, cs, bs, rs] = await Promise.all([scratchpadApi.detail(id), scratchpadApi.candidates(id), clientsApi.getAll(), bookingsApi.getAll(), paymentRequestsApi.getAllFresh()]);
      if (seq !== detailSequence.current) return;
      setPaymentSearch({ ...emptyPaymentSearch, amount: String(detail.data.amount), dateFrom: detail.data.receivedDate, dateTo: detail.data.receivedDate });
      setSelected(detail.data); setCandidates(suggestions.data); setClients(cs.data); setBookings(bs.data); setRequests(rs.data);
      const pending = detail.data.reconciliation;
      const exact = suggestions.data.match?.status === 'exact_request' ? suggestions.data.match : null;
      const action = pending?.action || (exact?.paymentId ? 'link' : 'convert');
      setTarget({ clientId: pending?.targets?.clientId || exact?.clientId || '', bookingId: pending?.targets?.bookingId || exact?.bookingId || '', paymentRequestId: pending?.targets?.paymentRequestId || exact?.requestId || '', paymentId: pending?.paymentId || '', action, confirmAccount: pending?.confirmAccount || false });
      setLinkMode(action === 'link');
      if (new URLSearchParams(location.search).get('match') === '1') setMatching(true);
    } catch (e) { if (seq === detailSequence.current) setError(errorText(e)); }
    finally { if (seq === detailSequence.current) setDetailLoading(false); }
  };
  const saveCapture = (e: React.FormEvent) => {
    e.preventDefault(); if (!form) return;
    void mutate(async () => {
      const payload = Object.fromEntries(Object.keys(blankForm()).map(key=>[key,form[key as keyof typeof form]]));
      if (selected?.status === 'excluded') delete payload.matchingDetails;
      const response = editing && selected ? await scratchpadApi.edit(selected._id, { ...payload, revision: selected.revision }) : await scratchpadApi.create(payload);
      const duplicate = (response.data as any).possibleDuplicates?.length;
      setNotice(`${(response.data as any).alreadyRecorded ? 'This receipt was already recorded. No duplicate was created.' : 'Receipt saved. No payment or balance was changed.'}${duplicate ? ' Possible duplicate receipts found—review the matching date, amount and reference before reconciliation.' : ''}`);
      void toast.success('Receipt saved.'); setDirty(false); navigate(`${base}/${response.data._id}${location.search}`); await open(response.data._id);
    });
  };
  const setRequest = (id: string) => {
    const request = requests.find(r => r._id === id);
    setTarget(v => ({ ...v, paymentRequestId: id, paymentId: '', confirmAccount: false, ...(request ? { clientId: resolveId(request.clientId), bookingId: resolveId(request.bookingId) } : {}) })); setConfirmed(false);
  };
  const setExisting = (id: string) => {
    setError(''); setRequestLinkId('');
    const payment = candidates.payments.find(p => p._id === id);
    if (payment) { setTarget(v => ({ ...v, action: 'link', paymentId: id, clientId: resolveId(payment.clientId), bookingId: resolveId(payment.bookingId), paymentRequestId: resolveId(payment.paymentRequestId), confirmAccount: false })); setConfirmed(false); }
  };
  const linkSelectedRequest = () => {
    const payment = candidates.payments.find(item => item._id === target.paymentId);
    const requestId = resolveId(payment?.paymentRequestId) || requestLinkId;
    if (!payment || !requestId) return;
    void mutate(async () => {
      const { data } = await paymentsApi.linkRequest(payment._id, requestId);
      setCandidates(previous => ({ ...previous, payments: previous.payments.map(item => item._id === payment._id ? { ...item, ...data, requestLinkPending: Boolean(data.requestLinkPending) } : item) }));
      setTarget(previous => ({ ...previous, paymentRequestId: resolveId(data.paymentRequestId), bookingId: resolveId(data.bookingId), clientId: resolveId(data.clientId), confirmAccount: false }));
      setConfirmed(false); setNotice('Payment linked to the request. Review and confirm the scratchpad link separately.');
    });
  };
  const finish = (e: React.FormEvent) => {
    e.preventDefault(); if (!selected) return;
    void mutate(async () => {
      // Creating a payment from this receipt needs no separate "I reviewed
      // this" tick -- the date/amount shown are the receipt's own, and
      // picking "Create payment" already is the confirmation. Linking to an
      // existing record still requires the explicit review checkbox below.
      const confirm = target.action === 'link' ? confirmed : true;
      const { data } = await scratchpadApi.reconcile(selected._id, { ...target, revision: selected.revision, confirm, confirmAccount: target.action === 'link' ? confirmed : false });
      setSelected(data); setMatching(false); setNotice(target.action === 'link' ? 'Receipt linked to the existing payment. The original received-money total is unchanged.' : 'Payment created from this receipt. The original received-money total is unchanged.'); void toast.success(target.action === 'link' ? 'Receipt linked.' : 'Payment created.'); navigate(`${base}/${data._id}${location.search}`);
    });
  };
  const saveCorrection = (event: React.FormEvent) => {
    event.preventDefault(); if (!selected) return;
    void mutate(async () => {
      let data = selected;
      const moneyChanged = Boolean(data.amountCurrencyCorrection) || Number(amountDraft) !== Number(data.amount) || currencyDraft !== data.currency;
      const dateChanged = Boolean(data.dateCorrection) || dateDraft !== data.receivedDate;
      if (moneyChanged) {
        data = (await scratchpadApi.correctAmountCurrency(data._id, { revision: data.revision, amount: Number(amountDraft), currency: currencyDraft, reason: amountCurrencyReason })).data;
        setSelected(data);
      }
      if (dateChanged) {
        data = (await scratchpadApi.correctDate(data._id, { revision: data.revision, receivedDate: dateDraft, reason: amountCurrencyReason })).data;
        setSelected(data);
      }
      const message = moneyChanged && dateChanged ? 'Receipt corrections saved on the scratchpad and linked payment.' : moneyChanged ? 'Amount/currency corrected on the scratchpad, payment and receipt. Date, account and allocation are unchanged.' : 'Received date corrected on the scratchpad, payment and receipt. Amounts and allocations are unchanged.';
      setDirty(false); setSelected(data); setNotice(message);
      navigate(`${base}/${data._id}${location.search}`, { state: { scratchpadNotice: message } });
    });
  };
  const changeState = (status: string) => selected && void mutate(async () => {
    if (!window.confirm(status === 'excluded' ? 'Exclude this receipt? Its audit history will be retained. No payment will be deleted.' : 'Restore this receipt to unassigned?')) return;
    const { data } = await scratchpadApi.state(selected._id, { revision: selected.revision, status, reason: status === 'excluded' ? 'Excluded from scratchpad' : 'Restored from scratchpad' });
    setSelected(await scratchpadApi.detail(data._id).then(r => r.data)); setReason(''); setNotice(status === 'excluded' ? 'Receipt excluded with its history retained.' : 'Receipt restored to unassigned.'); void toast.success(status === 'excluded' ? 'Receipt excluded.' : 'Receipt restored.'); navigate(`${base}${location.search}`);
  });
  const reopenReceipt = () => selected && void mutate(async () => {
    if (!window.confirm('Reopen this receipt? It will return to Unassigned so it can be matched again. This does not delete or restore any payment.')) return;
    const { data } = await scratchpadApi.reopen(selected._id, { revision: selected.revision, reason });
    setSelected(data); setReason(''); setNotice('Receipt reopened and returned to Unassigned.'); void toast.success('Receipt reopened.'); navigate(`${base}${location.search}`);
  });

  useEffect(() => {
    setMatching(false); setDirty(false);
    if (isNew) { setSelected(null); setEditing(false); setForm(blankForm()); }
    else if (recordId) void open(recordId);
    else { ++detailSequence.current; setSelected(null); setForm(null); setEditing(false); }
  }, [recordId, isNew]);
  useEffect(() => {
    if (selected && !isIndex && !isNew) {
      setEditing(isEdit);
      if (preserveFinancialDrafts.current) { preserveFinancialDrafts.current=false; return; }
      setDateDraft(selected.dateCorrection?.receivedDate || selected.receivedDate);
      setAmountDraft(selected.amountCurrencyCorrection?.amountMinor != null ? (selected.amountCurrencyCorrection.amountMinor / 100).toFixed(2) : selected.amount);
      setCurrencyDraft(selected.amountCurrencyCorrection?.currency || selected.currency);
      if (!dirty || selected.amountCurrencyCorrection || selected.dateCorrection) setAmountCurrencyReason(selected.amountCurrencyCorrection?.reason || selected.dateCorrection?.reason || '');
      setForm(isEdit && ['unassigned','excluded'].includes(selected.status) && !selected.reconciliationPending ? {...blankForm(), ...selected, matchingDetails:{clientId:selected.matchedClientId||'',paymentRequestId:selected.matchedPaymentRequestId||''}} : null);
    }
  }, [selected, isEdit, isIndex, isNew]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    let canceled = false;
    if (!recordId || isNew) return;
    setNeighbors({total:0});
    void (async () => {
      try {
        let currentPage = 1, prior: string | undefined;
        while (!canceled) {
          const {data} = await scratchpadApi.list({...filters, page:currentPage});
          const index = data.items.findIndex(r=>r._id===recordId);
          if (index >= 0) {
            let next = data.items[index+1]?._id;
            if (!next && currentPage * data.limit < data.total) next = (await scratchpadApi.list({...filters,page:currentPage+1})).data.items[0]?._id;
            if (!canceled) setNeighbors({previous:data.items[index-1]?._id || prior,next,position:(currentPage-1)*data.limit+index+1,total:data.total});
            return;
          }
          if (currentPage * data.limit >= data.total) { if (!canceled) setNeighbors({total:data.total}); return; }
          prior = data.items.at(-1)?._id; currentPage++;
        }
      } catch { if (!canceled) setNeighbors({total:0}); }
    })();
    return () => { canceled=true; };
  }, [recordId, filterKey, selected?.revision]);

  useEffect(() => {
    if (!matching) return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !saving.current && !busy) setMatching(false); };
    document.addEventListener('keydown', escape); return () => document.removeEventListener('keydown', escape);
  }, [matching, busy]);
  useEffect(() => {
    if (!matching || !selected || selected.reconciliationPending) {
      setCandidateLoading(false); setCandidateError('');
      return;
    }
    let active = true;
    setCandidateLoading(true); setCandidateError('');
    void scratchpadApi.candidates(selected._id, linkMode ? { search: 'true', ...paymentSearch } : { clientId: target.clientId, paymentRequestId: target.paymentRequestId }).then(({ data }) => {
      if (active) setCandidates(data);
    }).catch(e => { if (active) setCandidateError(errorText(e)); }).finally(() => { if (active) setCandidateLoading(false); });
    return () => { active = false; };
  }, [matching, selected?._id, selected?.reconciliationPending, linkMode ? '' : target.clientId, linkMode ? '' : target.paymentRequestId, candidateAttempt, linkMode, paymentSearch]);
  const requestOptions = requests.filter(r => r.status !== 'cancelled' && (!target.clientId || resolveId(r.clientId) === target.clientId)).map(r => {
    const client = clients.find(c => c._id === resolveId(r.clientId));
    const clientName = client ? `${client.firstName || ''} ${client.lastName || ''}`.trim() : '';
    const rawAmount = r.requestedAmount ?? r.amountPaid;
    const requested = rawAmount !== undefined && rawAmount !== null && String(rawAmount).trim() !== '' && Number.isFinite(Number(rawAmount))
      ? `Requested: ${Number(rawAmount).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${r.currency}`
      : `Requested amount unavailable · ${r.currency}`;
    return { id: r._id, label: `#${r.display_id || r.invoiceNumber} · ${requested} · ${clientName || 'Client name unavailable'} · ${r.status}`, sublabel: [r.invoiceNumber, client?.display_id ? `Client #${client.display_id}` : ''].filter(Boolean).join(' · ') };
  });
  const bookingOptions = bookings.filter(b => linkMode || !target.clientId || resolveId(b.clientId) === target.clientId).map(b => ({ id: b._id, label: `Booking #${b.bookingNumber || b.display_id} · ${b.currency} · ${b.status}`, sublabel: b.retreatId?.retreatCode || b.retreatId?.name || '' }));
  const close = () => navigateTo(base);
  return <main ref={root} className={`mx-auto min-w-0 max-w-7xl space-y-6 p-4 sm:p-6 ${isIndex ? 'scratchpad-page' : ''}`} onClickCapture={event=>{ if (isIndex) rememberScroll(); if (dirty && (event.target as HTMLElement).closest('a') && !window.confirm('Discard unsaved receipt changes?')) {event.preventDefault();event.stopPropagation();} }}>{toastHolder}
    <header className="scratchpad-page-header flex flex-wrap items-start justify-between gap-4"><div><Link className="text-sm text-blue-700" to="/admin/payments">← Payments</Link><h1 className="scratchpad-heading mt-2 text-2xl font-semibold text-slate-900">Payment scratchpad</h1>{isIndex && <p className="scratchpad-description mt-1 max-w-2xl text-sm text-slate-600">1. Record the receipt. 2. Match the payment request and confirm once to record the payment. 3. Create or open the booking. If the payment already exists, link it instead of recording it again.</p>}</div>{isIndex ? <div className="flex flex-wrap items-center gap-2"><ScratchpadRefresh snapshot={snapshot} loading={loading} failed={Boolean(listError)} onRefresh={() => void load()} /><AppleButton disabled={busy || !canFinance('finance.capture')} onClick={() => navigateTo(`${base}/new`)}>New receipt</AppleButton></div> : <div className="flex flex-wrap items-center gap-3"><button className={buttonClass} onClick={close}>← Back to list</button>{!isNew && <div className="flex items-center gap-3"><span className="text-sm font-semibold text-slate-700">{neighbors.position ? `Receipt ${neighbors.position} of ${neighbors.total}` : 'Receipt outside the current filters'}</span><div className="flex items-center gap-1"><AppleButton variant="secondary" size="sm" aria-label="Previous receipt" disabled={!neighbors.previous || busy} onClick={()=>navigateTo(`${base}/${neighbors.previous}`)}><ChevronLeft className="h-4 w-4" /></AppleButton><AppleButton variant="secondary" size="sm" aria-label="Next receipt" disabled={!neighbors.next || busy} onClick={()=>navigateTo(`${base}/${neighbors.next}`)}><ChevronRight className="h-4 w-4" /></AppleButton></div></div>}</div>}</header>
    {!isIndex && !isNew && selected && <ol aria-label="Scratchpad progress" className="flex flex-wrap items-center gap-2 text-sm">{SCRATCHPAD_STEPS.map((step, index) => { const currentIndex = matching ? 1 : selected.status === 'converted' ? 2 : 0; const isActive = index === currentIndex; const isPast = index < currentIndex; return <li key={step.key} aria-current={isActive ? "step" : undefined} className="flex items-center gap-2">{index > 0 && <span aria-hidden="true" className="h-px w-8 bg-apple-gray-300" />}<span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${isActive ? 'bg-indigo-600 text-white' : isPast ? 'bg-indigo-100 text-indigo-700' : 'border border-apple-gray-300 text-apple-gray-400'}`}>{index + 1}</span><span className={isActive ? 'font-semibold text-indigo-700' : 'text-apple-gray-500'}>{step.label}</span></li>; })}</ol>}
    {createPortal(
    <ReceiptDeleteModal open={Boolean(deleteRow)} title="Delete scratchpad receipt?" onClose={()=>{if(!deleteBusy)setDeleteRow(null)}}>
      {deleteRow&&<form onSubmit={async e=>{e.preventDefault();if(deleteBusy)return;setDeleteBusy(true);setDeleteError('');try{await scratchpadApi.delete(deleteRow._id,{revision:deleteRow.revision,reason:deleteReason});setDeleteRow(null);setNotice('Receipt deleted from scratchpad. Recorded payments and balances are unchanged.');await load();}catch(error){setDeleteError(errorText(error));}finally{setDeleteBusy(false)}}}>
        <p className="my-3 break-words">Remove {scratchpadLabel(deleteRow)} · {deleteRow.payer||'Unnamed payer'} · {deleteRow.amount} {deleteRow.currency} from the scratchpad list and totals? Audit history and transaction identity remain stored. Any linked payment, request and booking balance will stay unchanged.</p>
        <label className="block my-3">Reason for deletion<input className={fieldClass} required maxLength={500} disabled={deleteBusy} value={deleteReason} onChange={e=>setDeleteReason(e.target.value)}/></label>
        {deleteError&&<p role="alert" className="my-3 text-red-700">{deleteError}</p>}
        <div className="flex flex-wrap gap-2"><AppleButton type="submit" variant="danger" disabled={deleteBusy||!deleteReason.trim()||!canFinance('finance.delete')}>{deleteBusy?'Deleting…':'Delete from scratchpad'}</AppleButton><AppleButton variant="secondary" disabled={deleteBusy} onClick={()=>setDeleteRow(null)}>Cancel</AppleButton></div>
      </form>}
    </ReceiptDeleteModal>
    ,document.body)}
    {detailLoading && !isIndex && <p role="status">Loading receipt…</p>}
    {isEdit && selected && !form && selected.status !== 'converted' && <p role="status">This receipt is locked. Finish pending reconciliation before editing this receipt.</p>}
    {notice && <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900">{notice}</div>}
    {error && <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-900">{error} {selected && <button className={buttonClass} disabled={busy} onClick={() => void open(selected._id)}>Reload receipt</button>}</div>}

    {!isIndex && !isEdit && selected?.status === 'converted' && Number(selected.amount)>=0 && <ScratchpadBookingNextStep key={selected._id} receipt={selected} />}

    {isEdit && selected?.status === 'converted' && Number(selected.amount)<0 && <p className="text-sm text-slate-600">Refund entry. Edit transaction details below; use the original payment’s refund workflow for financial corrections.</p>}
    {isEdit && selected?.status === 'converted' && !selected.paymentMissing && <ScratchpadReceiptDetailsForm key={`${selected._id}-${selected.revision}`} receipt={selected} disabled={busy || !canFinance('finance.capture') || Boolean(selected.dateCorrection || selected.amountCurrencyCorrection)} onDirty={()=>setDirty(true)} onSaved={row=>{preserveFinancialDrafts.current=true;setSelected(row);setDirty(Number(amountDraft)!==Number(row.amount)||currencyDraft!==row.currency||dateDraft!==row.receivedDate);setNotice('Receipt details saved on the scratchpad, payment and issued receipt. No money or email was created.');}} />}

    {isEdit && selected?.status === 'converted' && Number(selected.amount)>=0 && !selected.paymentMissing && <section className="space-y-4" aria-label="Correct this receipt">
      <h2 className="text-lg font-semibold">Correct this receipt</h2>
      <p className="text-sm text-slate-600">Correct the date, amount or currency with one reason. Money is saved first, then the date. If either step fails, completed changes remain saved; retry finishes the remaining correction. Allocation stays unchanged. Use Edit receipt details above for payer, provider, account and transaction information.</p>
      {selected.dateCorrectionError && <p role="alert">{selected.dateCorrectionError}</p>}
      {selected.amountCurrencyCorrectionError && <p role="alert">{selected.amountCurrencyCorrectionError}</p>}
      <form onSubmit={saveCorrection} onChange={()=>setDirty(true)} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
        <h3 className="font-semibold">Correct received date</h3>
        <label className="block">Correct received date<input className={fieldClass} type="date" required min="1900-01-01" max="2100-12-31" value={dateDraft} disabled={busy || Boolean(selected.dateCorrection || selected.detailsCorrection)} onChange={event=>setDateDraft(event.target.value)} /></label>
        <label className="block">Correct amount<input className={fieldClass} inputMode="decimal" pattern="[0-9]+(\.[0-9]{1,2})?" required value={amountDraft} disabled={busy || Boolean(selected.amountCurrencyCorrection || selected.detailsCorrection)} onChange={event=>setAmountDraft(event.target.value)} /></label>
        <label className="block">Correct currency<select className={fieldClass} required value={currencyDraft} disabled={busy || Boolean(selected.amountCurrencyCorrection || selected.detailsCorrection)} onChange={event=>setCurrencyDraft(event.target.value)}>{currencies.map(c => <option key={c}>{c}</option>)}</select></label>
        <label className="block">Reason for correction<input className={fieldClass} required maxLength={500} value={amountCurrencyReason} disabled={busy || Boolean(selected.amountCurrencyCorrection || selected.dateCorrection || selected.detailsCorrection)} onChange={event=>setAmountCurrencyReason(event.target.value)} /></label>
        <button className={primaryClass} type="submit" disabled={busy || !canFinance('finance.capture') || Boolean(selected.detailsCorrection) || !dateDraft || !amountDraft || !currencyDraft || !amountCurrencyReason.trim()}>{busy ? 'Saving…' : selected.amountCurrencyCorrection || selected.dateCorrection ? 'Retry receipt correction' : 'Save receipt correction'}</button>
      </form>
    </section>}

    {form && <section className="rounded-xl border border-slate-200 bg-white p-5"><h2 className="mb-4 text-lg font-semibold">{editing ? 'Edit receipt' : 'Record a receipt'}</h2><p className="mb-3 text-sm text-slate-600">Use a negative amount for money refunded to the client, for example -800.00. Recording alone does not change balances.</p><form onSubmit={saveCapture} onChange={()=>setDirty(true)}><fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <label>Received date<input className={fieldClass} type="date" required min="1900-01-01" max="2100-12-31" value={form.receivedDate} onChange={e => setForm({ ...form, receivedDate: e.target.value })} /></label>
      <label>Amount received<input className={fieldClass} inputMode="decimal" pattern="-?[0-9]+(\.[0-9]{1,2})?" required value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} placeholder="5100.00" /></label>
      <label>Currency<select className={fieldClass} value={form.currency} onChange={e => setForm({ ...form, currency: e.target.value, matchingDetails:{...form.matchingDetails,paymentRequestId:''} })}>{currencies.map(c => <option key={c}>{c}</option>)}</select></label>
      <label>Provider<select className={fieldClass} value={form.provider} onChange={e => setForm({ ...form, provider: e.target.value })}>{Object.entries(providers).map(([key, name]) => <option value={key} key={key}>{name}</option>)}</select></label>
      <label>Receiving account (optional)<input className={fieldClass} maxLength={150} value={form.account} onChange={e=>setForm({...form,account:e.target.value})}/></label><label>Reference (optional)<input className={fieldClass} maxLength={500} value={form.reference} onChange={e=>setForm({...form,reference:e.target.value})}/></label>
      {(['payer', 'externalId', 'phone', 'requestNumber'] as const).map((key, index) => <label key={key}>{['Payer name (optional)', 'Transaction ID (optional)', 'Phone number (optional)', 'Payment request number (optional)'][index]}<input className={fieldClass} type={key === 'phone' ? 'tel' : 'text'} maxLength={key === 'requestNumber' ? 100 : key === 'phone' ? 50 : 200} value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} /></label>)}
      <label className="sm:col-span-2">Notes (optional)<textarea className={fieldClass} maxLength={4000} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></label>
      {editing && selected?.status !== 'excluded' && <ScratchpadEditMatching clients={clients} requests={requests} currency={form.currency} value={form.matchingDetails} onChange={matchingDetails=>{setForm({...form,matchingDetails});setDirty(true);}} />}
      <p className="text-sm text-slate-600 sm:col-span-2 lg:col-span-3">An exact request number prefills its relationships for review. Nothing is linked or converted until you approve.</p>
      <div className="flex gap-3 sm:col-span-2 lg:col-span-3"><button className={primaryClass} type="submit" disabled={!canFinance('finance.capture')}>{busy ? 'Saving…' : 'Save receipt'}</button><button className={buttonClass} type="button" onClick={() => navigateTo(selected ? `${base}/${selected._id}` : base)}>Cancel</button></div>
    </fieldset></form></section>}

    {!isIndex && selected && !form && selected.matchedClientId && <section aria-label="Saved matching details" className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm">Saved client: <Link className="text-blue-700 underline" to={`/admin/clients/${selected.matchedClientId}`}>{[selected.matchedClient?.firstName,selected.matchedClient?.lastName].filter(Boolean).join(' ') || 'View client'}{selected.matchedClient?.display_id ? ` #${selected.matchedClient.display_id}` : ''}</Link>{selected.matchedPaymentRequestId && <> · Saved PR: <Link className="text-blue-700 underline" to={`/admin/payment-requests/${selected.matchedPaymentRequestId}`}>#{selected.matchedRequest?.display_id || selected.matchedRequest?.invoiceNumber || 'View request'}</Link></>}</section>}
    {!isIndex && selected && !form && <section aria-label="Receipt details"><Card>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-apple-gray-100 pb-4">
        <div>
          <div className="flex items-center gap-2"><Badge colorClassName="bg-apple-gray-100 text-apple-gray-700">{scratchpadLabel(selected)}</Badge><span className="text-sm text-apple-gray-500">Received {selected.receivedDate}</span></div>
          <p className="mt-3 text-3xl font-bold text-apple-gray-900">{selected.amount} <span className="text-lg font-medium text-apple-gray-500">{selected.currency}</span></p>
          <p className="text-base font-semibold text-apple-gray-900">{selected.payer || 'Payer unknown'}</p>
        </div>
        <div className="flex items-center gap-2">
          {!selected.reconciliationPending && ['unassigned','excluded'].includes(selected.status) && <AppleButton variant="secondary" size="sm" aria-label="Edit receipt" disabled={busy} onClick={() => navigateTo(`${base}/${selected._id}/edit`)}><Pencil className="mr-1.5 h-4 w-4" />Edit</AppleButton>}
          {!selected.reconciliationPending && selected.status !== 'converted' && <AppleButton variant="ghost" size="sm" aria-label={selected.status === "excluded" ? "Restore receipt" : "Exclude receipt"} className="text-red-700 hover:bg-red-50" disabled={busy} onClick={() => changeState(selected.status === 'excluded' ? 'unassigned' : 'excluded')}><Ban className="mr-1.5 h-4 w-4" />{selected.status === 'excluded' ? 'Restore' : 'Exclude'}</AppleButton>}
          <button aria-label="Close details" title="Close details" disabled={busy} className="rounded-apple p-2 text-apple-gray-400 hover:bg-apple-gray-100 disabled:opacity-50" onClick={close}><X className="h-4 w-4" /></button>
        </div>
      </div>

      <dl className="grid min-w-0 grid-cols-2 [overflow-wrap:anywhere] gap-x-6 gap-y-4 border-b border-apple-gray-100 py-4 sm:grid-cols-3">
        <div><dt className="text-xs font-medium uppercase tracking-wide text-apple-gray-400">Bank</dt><dd className="mt-1 text-sm font-semibold text-apple-gray-900">{providers[selected.provider] || '—'}{selected.account && <span className="block text-xs font-normal text-apple-gray-500">{selected.account}</span>}</dd></div>
        <div><dt className="text-xs font-medium uppercase tracking-wide text-apple-gray-400">Date</dt><dd className="mt-1 text-sm font-semibold text-apple-gray-900">{selected.receivedDate}</dd></div>
        <div><dt className="text-xs font-medium uppercase tracking-wide text-apple-gray-400">Phone</dt><dd className="mt-1 text-sm font-semibold text-apple-gray-900">{selected.phone || <span className="font-normal italic text-apple-gray-400">Not provided</span>}</dd></div>
        <div><dt className="text-xs font-medium uppercase tracking-wide text-apple-gray-400">Request hint</dt><dd className="mt-1">{selected.requestNumber ? <Badge colorClassName="bg-indigo-100 text-indigo-700">{selected.requestNumber}</Badge> : <span className="text-sm italic text-apple-gray-400">Not provided</span>}</dd></div>
        <div><dt className="text-xs font-medium uppercase tracking-wide text-apple-gray-400">Reference</dt><dd className="mt-1 text-sm font-semibold text-apple-gray-900">{selected.reference || <span className="font-normal italic text-apple-gray-400">Not provided</span>}</dd></div>
        <div><dt className="text-xs font-medium uppercase tracking-wide text-apple-gray-400">Transaction</dt><dd className="mt-1 text-sm font-semibold text-apple-gray-900">{selected.externalId || <span className="font-normal italic text-apple-gray-400">Not provided</span>}</dd></div>
      </dl>
      {selected.notes && <p className="whitespace-pre-wrap break-words border-b border-apple-gray-100 py-4 text-sm text-apple-gray-700">Notes: {selected.notes}</p>}
      {selected.reconciliationPending && <p role="status" className="my-4 rounded-lg bg-amber-50 p-3">Reconciliation is pending. Retry to resume the original confirmed target. Receipt editing is locked.</p>}
      {selected.reconciliationError && <p role="alert" className="my-4 text-red-800">{selected.reconciliationError}</p>}
      {selected.status === 'converted' ? <div className="py-4"><p>Reconciled receipt. Use correction tools to edit receipt details, amount, currency or date.</p>{!selected.paymentMissing && !isEdit && <AppleButton variant="secondary" size="sm" className="mt-2" disabled={busy} onClick={()=>navigateTo(`${base}/${selected._id}/edit`)}>Correct this receipt</AppleButton>}{selected.dateCorrectionError && <p role="alert">{selected.dateCorrectionError}</p>}{selected.amountCurrencyCorrectionError && <p role="alert">{selected.amountCurrencyCorrectionError}</p>}{selected.payment ? <><span className="inline-flex items-center gap-1.5"><Link className="text-blue-700 underline" to={`/admin/payments/${selected.paymentId}`}>View payment #{selected.payment.display_id || selected.paymentId}</Link><ScratchpadReceiptEmailStatus summary={selected.payment.receiptEmail} /></span><p>Current payment: {selected.payment.amount} {selected.payment.currency} · {selected.payment.status}</p>{selected.payment.bookingId && <Link className="mr-4 text-blue-700 underline" to={`/admin/bookings/${resolveId(selected.payment.bookingId)}`}>View booking #{selected.payment.booking?.bookingNumber || resolveId(selected.payment.bookingId)}</Link>}{selected.payment.paymentRequestId && <Link className="text-blue-700 underline" to={`/admin/payment-requests/${resolveId(selected.payment.paymentRequestId)}`}>View payment request</Link>}</> : <div className="space-y-3"><p role="alert">The linked payment was removed. Reopen this receipt to match it again -- reopening does not delete or restore any payment.</p><div className="flex flex-wrap items-end gap-3"><label className="min-w-0 flex-1">Reason for reopening<input className={fieldClass} value={reason} onChange={e => setReason(e.target.value)} maxLength={500} /></label><AppleButton variant="secondary" disabled={busy || !reason.trim()} onClick={reopenReceipt}>Reopen receipt</AppleButton></div></div>}</div> : selected.status === 'unassigned' && <div className="flex flex-wrap items-center justify-between gap-3 py-4"><p className="text-sm text-apple-gray-500">Payment already recorded? Link it instead of recording it again.</p><div className="flex flex-wrap gap-2"><AppleButton variant="secondary" onClick={()=>{setManualMatching(false);setLinkMode(false);setMatching(true);}}>Save client / PR</AppleButton><AppleButton onClick={()=>setMatching(true)}>{Number(selected.amount)<0?'Record refund from SP':'Record payment from SP'}<ArrowRight className="ml-1.5 h-4 w-4" /></AppleButton></div></div>}
      {(selected.matchedClientId || selected.matchedPaymentRequestId) && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm" aria-label="Saved scratchpad matching details"><strong>Saved client / PR</strong>{selected.matchedClientId && <p>Client: <Link className="underline" to={`/admin/clients/${selected.matchedClientId}`}>{clients.find(client=>client._id===selected.matchedClientId) ? `${clients.find(client=>client._id===selected.matchedClientId)?.firstName} ${clients.find(client=>client._id===selected.matchedClientId)?.lastName}` : selected.matchedClientId}</Link></p>}{selected.matchedPaymentRequestId && <p>PR: <Link className="underline" to={`/admin/payment-requests/${selected.matchedPaymentRequestId}`}>#{requests.find(request=>request._id===selected.matchedPaymentRequestId)?.display_id || selected.matchedPaymentRequestId}</Link></p>}<p className="mt-1 text-xs">Association only. Paid status changes only after an actual payment is recorded or linked.</p></div>}
      <details className="border-t border-apple-gray-100 pt-3"><summary className="flex cursor-pointer items-center gap-2 font-medium text-apple-gray-700"><History className="h-4 w-4" /><span>Receipt history</span><Badge tone="neutral">{selected.history?.length || 0}</Badge></summary><ol className="mt-3 space-y-3 text-sm">{selected.history?.map((h,i) => <li className="border-l-2 border-slate-200 pl-3" key={i}><p>{h.action.replace(/_/g, ' ')} · {h.actor} · {new Date(h.at).toLocaleString()}</p>{['before','after'].map(side => <div className="break-words text-xs text-slate-500" key={side}>{Object.entries((h as any)[side] || {}).filter(([key]) => historyFields[key]).map(([key,value]) => <p key={key}>{side === 'before' ? 'Previous' : 'Saved'} {key === 'amountMinor' ? 'amount' : historyFields[key]}: {key === 'amountMinor' ? (Number(value)/100).toFixed(2) : String(value || '—')}</p>)}</div>)}</li>)}</ol></details>
    </Card></section>}

    <Modal open={matching && Boolean(selected)} title={manualMatching ? linkMode ? 'Link to an existing payment' : 'Payment from SP' : 'Match scratchpad payment'} onCancel={()=>{if (!busy) setMatching(false);}} footer={null} width={760} styles={{ body: { maxHeight: '75dvh', overflowY: 'auto', overscrollBehavior: 'contain' } }} destroyOnHidden={false} maskClosable={!busy} closable={!busy} keyboard={!busy}>
      {selected && <><p className="mb-4 break-words">{selected.receivedDate} · {selected.amount} {selected.currency}{selected.account ? ` · ${selected.account}` : ''} · {selected.payer || 'Payer unknown'}</p>{error && <p role="alert" className="mb-3 text-red-800">{error}</p>}
        {Number(selected.amount)<0 && <ScratchpadRefundMatch key={selected._id} receipt={selected} onComplete={row=>{setSelected(row);setMatching(false);setNotice('Refund reconciled. Balances reflect the returned money.');void load();}} />}
        {Number(selected.amount)>=0 && !manualMatching && <ScratchpadGuidedMatch receipt={selected} initialMode={linkMode?'payment':undefined} onBusy={setBusy} onFallback={()=>setManualMatching(true)} onSaved={row=>{setSelected(row);setTarget(value=>({...value,clientId:row.matchedClientId||'',paymentRequestId:row.matchedPaymentRequestId||'',bookingId:row.matchedBookingId||''}));void load();}} onComplete={row=>{setSelected(row);setMatching(false);setNotice('Payment matched. Request settlement reflects actual received money.');void load();const q=new URLSearchParams(location.search);q.delete('match');q.delete('createdBookingId');navigate(`${base}/${row._id}?${q}`);}} />}
        {Number(selected.amount)>=0 && <button type="button" className="my-3 text-xs text-slate-600 underline" disabled={busy} onClick={()=>setManualMatching(value=>!value)}>{manualMatching?'Return to guided matching':'Advanced matching'}</button>}
        {Number(selected.amount)>=0 && manualMatching && <form onSubmit={finish} className="space-y-4 border-t border-slate-200 pt-4">
          {!linkMode && <p className="text-sm text-slate-600">This creates a payment for {selected.amount} {selected.currency} received {selected.receivedDate}, using the date and amount already on this receipt. Pick the client below -- everything else fills in once you have.</p>}
          {candidates.match && candidates.match.status !== 'none' && <div role={candidates.match.warning ? 'alert' : 'status'} className="rounded-lg bg-blue-50 p-3 text-sm">{candidates.match.status === 'exact_request' && <p>Exact request number found. {target.paymentRequestId === candidates.match.requestId ? 'Client, booking and request are prefilled from it.' : 'Review your selected request before approving.'}</p>}{candidates.match.warning && <p>{candidates.match.warning}</p>}</div>}
          {candidates.requests.length > 0 && <p className="text-sm">Exact request number matches: {candidates.requests.map(r => `#${r.display_id || r.invoiceNumber}`).join(', ')}. Review before approving.</p>}
          <fieldset disabled={busy || selected.reconciliationPending} className="space-y-4">
            <label>Client<SearchableClientSelect clients={clients} ariaLabel="Reconciliation client" value={linkMode ? paymentSearch.clientId : target.clientId} onChange={clientId => { if (linkMode) { changePaymentSearch({ clientId }); return; } setTarget(v => ({ ...v, clientId, bookingId: '', paymentRequestId: '', paymentId: '' })); setConfirmed(false); }} /></label>
            {!linkMode && <><label htmlFor="scratchpad-request">Payment request (optional)</label><SearchableSelect id="scratchpad-request" name="paymentRequestId" value={target.paymentRequestId} options={[{ id: '', label: 'No payment request' }, ...requestOptions]} placeholder="Search payment request number or client" onChange={setRequest} /></>}
            <label htmlFor="scratchpad-booking">Booking (optional)</label><SearchableSelect id="scratchpad-booking" name="bookingId" value={linkMode ? paymentSearch.bookingId : target.bookingId} options={[{ id: '', label: linkMode ? 'All bookings' : 'No booking' }, ...bookingOptions]} placeholder="Search booking number" onChange={bookingId => { if (linkMode) { changePaymentSearch({ bookingId }); return; } const b = bookings.find(item => item._id === bookingId); setTarget(v => ({ ...v, bookingId, clientId: b ? resolveId(b.clientId) : v.clientId, paymentRequestId: '', paymentId: '', confirmAccount: false })); setConfirmed(false); }} />
            {linkMode && <>
              <ExistingPaymentPicker filters={paymentSearch} onFilters={changePaymentSearch} data={candidates} loading={candidateLoading} error={candidateError} onRetry={()=>setCandidateAttempt(v=>v+1)} selectedId={target.paymentId} unavailable={p=>Boolean(p.sourceScratchpadId && p.sourceScratchpadId!==selected._id)} onSelect={p=>{if(p)setExisting(p._id);else{setTarget(v=>({...v,paymentId:'',confirmAccount:false}));setConfirmed(false);}}} help="Amount and dates start from the receipt. Clear any filter to search independently. Dates include the whole day (UTC). Select one payment below." />
            {target.paymentId && (() => {
              const payment = candidates.payments.find(item => item._id === target.paymentId);
              if (!payment) return null;
              const existingRequest = resolveId(payment.paymentRequestId);
              const options = requests.filter(request => request.status !== 'cancelled' && resolveId(request.clientId) === resolveId(payment.clientId) && request.currency === payment.currency
                && !request.participantBookings?.length && (request.context !== 'standalone_service' || (!resolveId(payment.bookingId) && !resolveId(payment.retreatId))) && (!resolveId(payment.retreatId) || !resolveId(request.retreatId) || resolveId(payment.retreatId) === resolveId(request.retreatId)) && (!resolveId(payment.bookingId) || !resolveId(request.bookingId) || resolveId(request.bookingId) === resolveId(payment.bookingId)))
                .map(request => ({ id: request._id, label: `Request #${request.display_id || request.invoiceNumber} · ${request.requestedAmount || 0} ${request.currency} · ${request.status}`, sublabel: request.bookingId ? `Booking #${bookings.find(booking => booking._id === resolveId(request.bookingId))?.bookingNumber || resolveId(request.bookingId)}` : 'No booking' }));
              return <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-3">
                {existingRequest ? <p className="text-sm">Payment request: <Link className="text-blue-700 underline" to={`/admin/payment-requests/${existingRequest}`}>View linked request</Link></p> : <><label htmlFor="scratchpad-link-request">Link selected payment to a payment request (optional)</label><SearchableSelect id="scratchpad-link-request" name="requestLinkId" value={requestLinkId} options={[{id:'',label:'Choose a payment request'},...options]} placeholder="Find payment request number" onChange={value => { setRequestLinkId(value); setConfirmed(false); }} /></>}
                {(!existingRequest || payment.requestLinkPending) && <button type="button" className={buttonClass} disabled={!existingRequest && !requestLinkId} onClick={linkSelectedRequest}>{payment.requestLinkPending ? 'Retry payment request link' : 'Link payment to request'}</button>}
                {!existingRequest && <p className="text-xs text-slate-600">This saves the request link and refreshes its paid total. If the payment has no booking, it uses the request’s booking. Then confirm the scratchpad link below.</p>}
              </div>;
            })()}
            </>}
          </fieldset>
          <button type="button" className="text-left text-sm text-blue-700 underline" onClick={() => { if (linkMode) { setTarget(v => ({ ...v, action: 'convert', paymentId: '', confirmAccount: false })); setConfirmed(false); } else { setTarget(v => ({ ...v, action: 'link' })); } setLinkMode(!linkMode); }}>{linkMode ? '← Use a new payment instead' : 'Have an existing payment for this already? Link it instead →'}</button>
          {linkMode && <p className="rounded-lg bg-blue-50 p-3 text-sm">Review: {selected.receivedDate} · {selected.amount} {selected.currency}{selected.account ? ` · ${selected.account}` : ''}. Linking does not create a payment or change balances. No email will be sent.</p>}
          {linkMode && target.paymentId && <div className="space-y-2 rounded-lg border border-slate-200 p-3">
            {(!selected.accountKey || !candidates.payments.find(item => item._id === target.paymentId)?.receivingAccountKey) && <p className="text-sm text-amber-900">Account details are missing. Check the original bank or provider transaction before confirming this match.</p>}
            <label className="flex items-start gap-2"><input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} disabled={busy} required />I checked the original transaction and confirm the selected payment, provider, amount and client match this receipt.</label>
          </div>}
          <button className={primaryClass} type="submit" disabled={busy || (linkMode && (candidateLoading || Boolean(candidateError))) || !target.clientId || (linkMode ? (!confirmed || !target.paymentId || Boolean(candidates.payments.find(item => item._id === target.paymentId)?.requestLinkPending)) : false)}>{busy ? 'Saving…' : selected.reconciliationPending ? 'Retry reconciliation' : linkMode ? 'Confirm link to existing payment' : 'Create payment'}</button>
        </form>}
      </>}
    </Modal>
    {isIndex && <>
    <ScratchpadOverview filters={filters} onChange={setFilters} onClear={() => setFilters(defaultFilters)} snapshot={snapshot} loading={loading} error={listError} />
    <section className="space-y-3" aria-label="Receipt list">
    {isBookingReview && <div className="rounded-lg border border-blue-200 bg-blue-50 p-4"><h2 className="font-semibold">Booking review</h2><p className="mt-1 text-sm">Reconciled receipts without a valid booking allocation. Review the client, request and any existing bookings before creating a booking. Client-only payments may be for another purpose; standalone services are excluded.</p></div>}
    {isDuplicateReview && <div className="rounded-lg border border-amber-200 bg-amber-50 p-4"><h2 className="font-semibold">Duplicate review</h2><p className="mt-1 text-sm">Reconciled receipts that now look wrong: either the linked payment was removed, or this receipt's own bank transaction ID also matches a different completed payment -- a sign the same money may have been recorded twice. This view is read-only; nothing here is changed automatically. Review each case and correct the payment records directly if a duplicate is confirmed.</p></div>}
    {snapshot && <div className={loading || listError ? 'opacity-60' : ''}>
      <div className="mb-4 flex flex-wrap gap-4 border-b border-slate-200 text-sm" role="group" aria-label="Receipt status">{([['unassigned','Unassigned'],['converted','Converted / linked'],['booking-review','Booking review'],['duplicate-review','Duplicate review'],['excluded','Excluded'],['all','All']] as const).map(([value,label]) => <button key={value} type="button" aria-pressed={filters.status === value} onClick={() => changeFilter('status', value)} className={`-mb-px border-b-2 px-1 pb-2 font-medium ${filters.status === value ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>{label}</button>)}</div>
      <div className="overflow-x-auto rounded-xl border border-slate-200"><table aria-label="Receipts" className="w-full min-w-[820px] text-left text-sm"><thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr>{['Scratchpad ID','Received date','Payer / reference','Provider','Amount','Request','Status','Payment ID','Booking ID',...(isBookingReview ? ['Booking review'] : []),'Actions'].map(label=><th className="px-4 py-3" key={label}>{label}</th>)}</tr></thead><tbody className="divide-y divide-slate-200">{snapshot.items.map(row=><tr key={row._id} className="hover:bg-slate-50"><td className="px-4 py-4"><Link className="text-blue-700 underline" to={`${base}/${row._id}${location.search}`}>{scratchpadLabel(row)}</Link></td><td className="whitespace-nowrap px-4 py-4">{row.receivedDate}</td><td className="max-w-[220px] break-words px-4 py-4"><Link className="font-medium text-slate-900 hover:underline" to={`${base}/${row._id}${location.search}`}>{row.payer || 'Payer unknown'}</Link><p className="text-xs text-slate-500">{row.reference || 'No reference'}</p>{row.matchedClientId && <p className="text-xs text-blue-700"><Link to={`/admin/clients/${row.matchedClientId}`}>{[row.matchedClient?.firstName,row.matchedClient?.lastName].filter(Boolean).join(' ') || 'Saved client'}</Link></p>}{row.externalId && <p className="text-xs text-slate-500">{row.externalId}</p>}</td><td className="max-w-[160px] break-words px-4 py-4">{providers[row.provider]}<p className="text-xs text-slate-500">{row.account}</p></td><td className="whitespace-nowrap px-4 py-4 font-semibold">{Number(row.amount)<0&&<span className="mr-1 text-red-700">Refund</span>}{row.amount} {row.currency}</td><td className="px-4 py-4">{isBookingReview ? (row.bookingReview?.request ? `#${row.bookingReview.request.invoiceNumber || row.bookingReview.request.display_id || row.bookingReview.request._id}` : 'No linked request') : row.matchedPaymentRequestId ? <Link className="text-blue-700 underline" to={`/admin/payment-requests/${row.matchedPaymentRequestId}`}>#{row.matchedRequest?.display_id || row.matchedRequest?.invoiceNumber || 'Saved PR'}</Link> : row.requestNumber || '—'}</td><td className="px-4 py-4"><span className="rounded-full bg-slate-100 px-2 py-1 text-xs">{row.reconciliationPending || row.dateCorrection || row.amountCurrencyCorrection || row.detailsCorrection ? 'Pending' : row.status === 'converted' ? 'Linked' : row.status}</span>{row.paymentMissing && <p className="text-xs text-red-800">Linked payment removed</p>}{!row.paymentMissing && row.duplicatePayments?.length ? <p className="text-xs text-amber-800">Possible duplicate: also recorded as <Link className="underline" to={`/admin/payments/${row.duplicatePayments[0]._id}`}>payment #{row.duplicatePayments[0].display_id || row.duplicatePayments[0]._id}</Link></p> : null}</td><td className="px-4 py-4">{row.payment ? <span className="inline-flex items-center gap-1.5"><Link className="text-blue-700 underline" to={`/admin/payments/${row.payment._id}`}>#{row.payment.display_id || row.payment._id}</Link><ScratchpadReceiptEmailStatus summary={row.payment.receiptEmail} /></span> : '—'}</td><td className="px-4 py-4">{row.payment?.booking ? <Link className="text-blue-700 underline" to={`/admin/bookings/${row.payment.booking._id}`}>#{row.payment.booking.bookingNumber || row.payment.booking._id}</Link> : row.payment?.bookingId ? <span className="text-amber-800">Booking unavailable</span> : row.payment ? <Link className="text-blue-700 underline" to={`/admin/payments/${row.payment._id}`}>Link booking</Link> : '—'}</td>{isBookingReview && <td className="min-w-[280px] max-w-[400px] px-4 py-4"><strong>{row.bookingReview?.label || 'Review booking'}</strong>{row.bookingReview?.client && <p className="text-sm">{[row.bookingReview.client.firstName,row.bookingReview.client.lastName].filter(Boolean).join(' ')}</p>}<p className="my-2 text-xs text-slate-600">{row.bookingReview?.message}</p><div className="flex flex-wrap gap-2 text-sm">{row.bookingReview?.request && <Link className="text-blue-700 underline" to={`/admin/payment-requests/${row.bookingReview.request._id}`}>Review request</Link>}{row.bookingReview?.client && <Link className="text-blue-700 underline" to={`/admin/clients/${row.bookingReview.client._id}`}>Review client</Link>}{row.bookingReview?.client && <Link className="text-blue-700 underline" to={clientBookingsPath(row.bookingReview.client._id)}>Client bookings</Link>}{row.bookingReview?.bookings.map(booking=><Link key={booking._id} className="text-blue-700 underline" to={`/admin/bookings/${booking._id}`}>Booking #{booking.bookingNumber || booking._id} · {booking.status}</Link>)}</div></td>}<td className="px-4 py-4"><div className="flex gap-2"><Link aria-label={`View receipt ${row.payer || row._id}`} title="View receipt" className="rounded-lg border p-2" to={`${base}/${row._id}${location.search}`}><Eye size={16}/></Link><button aria-label={`Edit receipt ${row.payer || row._id}`} title={row.paymentMissing ? 'Reopen this receipt before editing; its linked payment is missing' : row.reconciliationPending ? 'Finish pending reconciliation before editing' : !canFinance('finance.capture') ? 'Receipt editing permission required' : 'Edit receipt details and corrections'} className="rounded-lg border p-2 disabled:opacity-40" disabled={!canFinance('finance.capture') || row.reconciliationPending || row.paymentMissing} onClick={()=>navigateTo(`${base}/${row._id}/edit`)}><Pencil size={16}/></button><AppleButton variant="danger" size="sm" aria-label={`Delete receipt ${scratchpadLabel(row)}`} title={row.reconciliationPending || row.dateCorrection || row.amountCurrencyCorrection || row.detailsCorrection ? 'Finish pending reconciliation/correction before deleting' : !canFinance('finance.delete') ? 'Delete permission required' : 'Delete from scratchpad; keep recorded payment'} className="rounded-lg border p-2 text-red-700 disabled:opacity-40" disabled={busy || loading || !canFinance('finance.delete') || Boolean(row.reconciliationPending || row.dateCorrection || row.amountCurrencyCorrection || row.detailsCorrection)} onClick={()=>{setDeleteRow(row);setDeleteReason('');setDeleteError('');}}><Trash2 size={16}/></AppleButton><button aria-label={`Payment from SP for receipt ${row.payer || row._id}`} title="Payment from SP" className="rounded-lg border p-2 disabled:opacity-40" disabled={row.status !== 'unassigned' || busy || loading} onClick={async()=>{await open(row._id);setMatching(true);}}><Link2 size={16}/></button>{row.status === 'unassigned' && <button className="rounded-lg border px-3 py-2 text-blue-700 disabled:opacity-40" disabled={busy || loading} onClick={async()=>{await open(row._id);setLinkMode(true);setTarget(current=>({...current,action:'link'}));setConfirmed(false);setMatching(true);}}>Link payment</button>}</div></td></tr>)}</tbody></table></div>
      {!snapshot.items.length && !loading && !listError && <p className="py-6 text-center text-slate-600">{isBookingReview ? 'No reconciled receipts need booking review in these filters.' : 'No receipts match this view. Record received money or adjust the filters.'}</p>}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-500">{snapshot.total} matching receipts · Page {snapshot.page}</p><div className="flex gap-2"><button className={buttonClass} disabled={page <= 1 || loading || Boolean(listError)} onClick={() => setPage(v => v - 1)}>Previous page</button><button className={buttonClass} disabled={page * snapshot.limit >= snapshot.total || loading || Boolean(listError)} onClick={() => setPage(v => v + 1)}>Next page</button></div></div>
    </div>}
    </section></>}
  </main>;
}
