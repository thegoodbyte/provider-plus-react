import { canDefaultPaymentBooking } from './paymentBookingDefaults';
import { CalendarDays } from 'lucide-react';
import AppleButton from './AppleButton';
import { EditorDialog, EditorLayout, EditorPage } from './ui/editor/Editor';
import EditorSection from './ui/editor/EditorSection';
import './PaymentRequestForm.css';
import PaymentAccommodation from './PaymentAccommodation';
import React, { useEffect, useState } from 'react';
import { PaymentRequest, PaymentRequestLineItem, Client, Retreat, Ceremony } from '../types';
import { BookingType } from '../constants/eventTypes';
import SearchableClientSelect from './SearchableClientSelect';
import SearchableRetreatSelect from './SearchableRetreatSelect';
import SearchableBookingSelect from './SearchableBookingSelect';
import { bookingsApi, ceremoniesApi, clientsApi, paymentRequestsApi, paymentRequestTypesApi, PaymentRequestTypeSetting, paymentsApi, retreatsApi } from '../services/api';
import { isFinanceWorkspace } from '../finance/financeScope';
import { formatCalendarDate, parseCalendarDate, toDateInputValue, todayDateInputValue } from '../utils/dateFormat';
import { QRCodeSVG } from 'qrcode.react';
import RevolutPaymentLinkPicker from './RevolutPaymentLinkPicker';

export interface FinalPaymentRequestPreview {
  dueDate: string;
  requestedAmount: number;
  fullPrice: number;
  currency: string;
}

interface PaymentRequestFormProps {
  paymentRequest?: Partial<PaymentRequest>;
  onSave: (data: Omit<PaymentRequest, '_id'>) => Promise<void>;
  onCancel: () => void;
  isEdit?: boolean;
  isDuplicate?: boolean;
}

const defaultDate = () => todayDateInputValue();
const resolveId = (value: any) => (typeof value === 'object' && value?._id ? value._id : value || '');

export const calculateRoomAdjustedPrice = (basePrice: number, adjustmentType?: string, adjustmentAmount?: number) => {
  const base = Number(basePrice || 0);
  const adjustment = Math.max(0, Number(adjustmentAmount || 0));
  if (!Number.isFinite(base) || base < 0) return 0;
  if (adjustmentType === 'surcharge') return Math.round((base + adjustment) * 100) / 100;
  if (adjustmentType === 'discount') return Math.max(0, Math.round((base - adjustment) * 100) / 100);
  return Math.round(base * 100) / 100;
};

export const calculateBookingTotal = (basePrice: number, adjustmentType?: string, adjustmentAmount?: number, lineItems: PaymentRequestLineItem[] = []) => {
  const roomAdjusted = calculateRoomAdjustedPrice(basePrice, adjustmentType, adjustmentAmount);
  const bookingAdjustments = lineItems.filter(item => item.type !== 'info').reduce((sum, item) => sum + Number(item.amount || 0), 0);
  return Math.max(0, Math.round((roomAdjusted + bookingAdjustments) * 100) / 100);
};

export const initialBaseBookingPrice = (request?: Partial<PaymentRequest>) => {
  if (request?.requestType === 'balance') return request.fullPriceQuote ?? request.fullPrice;
  if (request?.baseBookingPrice !== undefined) return request.baseBookingPrice;
  const total = request?.fullPriceQuote ?? request?.fullPrice;
  if (total === undefined) return undefined;
  if (!['deposit', 'payment', 'full_payment'].includes(request?.requestType || '')) return total;
  // Older deposits store the complete total; older full payments store the
  // room-adjusted base separately from their additive line items.
  const adjustments = request?.requestType === 'deposit' ? (request.lineItems || []).reduce((sum, item) => sum + Number(item.amount || 0), 0) : 0;
  const room = Number(request?.roomAdjustmentAmount || 0) * (request?.roomAdjustmentType === 'discount' ? -1 : request?.roomAdjustmentType === 'surcharge' ? 1 : 0);
  return Math.max(0, Math.round((total - adjustments - room) * 100) / 100);
};

const PaymentRequestForm: React.FC<PaymentRequestFormProps> = ({
  paymentRequest,
  onSave,
  onCancel,
  isEdit = false,
  isDuplicate = false,
}) => {
  const [clients, setClients] = useState<Client[]>([]);
  const [retreats, setRetreats] = useState<Retreat[]>([]);
  const [requestTypes, setRequestTypes] = useState<PaymentRequestTypeSetting[]>([]);
  const [bookings, setBookings] = useState<any[]>([]);
  const [ceremonies, setCeremonies] = useState<Ceremony[]>([]);
  const [loading, setLoading] = useState(false);
  const [nextDisplayId, setNextDisplayId] = useState<number | null>(paymentRequest?.display_id || null);
  const invoiceInput = React.useRef<HTMLInputElement>(null);
  const [invoiceError, setInvoiceError] = useState('');
  useEffect(() => {
    if (!invoiceError) return;
    invoiceInput.current?.focus({ preventScroll: true });
    invoiceInput.current?.scrollIntoView?.({ block: 'center' });
  }, [invoiceError]);
  const [formError, setFormError] = useState('');
  const [existingBalance, setExistingBalance] = useState<PaymentRequest | null>(null);
  const [revolutLinkMismatch, setRevolutLinkMismatch] = useState(false);
  const [bookingDefaultsLoading, setBookingDefaultsLoading] = useState(false);
  const [bookingDefaultsMessage, setBookingDefaultsMessage] = useState('');
  const [planSettings, setPlanSettings] = useState({ depositPercentage: 40, balanceDueDaysBeforeRetreat: 30, automatic: true });
  const [depositOverridden, setDepositOverridden] = useState(isEdit || paymentRequest?.requestedAmount !== undefined);
  const [itemized, setItemized] = useState(Boolean(paymentRequest?.lineItems?.length));
  const [lineItems, setLineItems] = useState<PaymentRequestLineItem[]>(paymentRequest?.lineItems || []);
  const [usdPreview, setUsdPreview] = useState({
    amount: paymentRequest?.usd_amount?.toString() || paymentRequest?.fullPriceUsdAmount?.toString() || '',
    loading: false,
    error: '',
  });
  const [formData, setFormData] = useState({
    consentRequired: paymentRequest?.consentRequired ?? ((paymentRequest?.requestType || 'deposit') === 'deposit'),
    display_id: paymentRequest?.display_id || '',
    invoiceNumber: paymentRequest?.invoiceNumber || paymentRequest?.display_id?.toString() || '',
    clientId: resolveId(paymentRequest?.clientId),
    retreatId: resolveId(paymentRequest?.retreatId),
    bookingId: resolveId(paymentRequest?.bookingId),
    bookingType: paymentRequest?.bookingType || BookingType.FULL_RETREAT,
    accommodationKey: paymentRequest?.accommodationKey ?? (paymentRequest?.roomType && paymentRequest.roomType !== 'unspecified' ? paymentRequest.roomType : paymentRequest ? '' : undefined) as string | undefined,
    roomType: paymentRequest?.roomType || 'unspecified',
    roomAdjustmentType: paymentRequest?.roomAdjustmentType || 'none',
    roomAdjustmentAmount: paymentRequest?.roomAdjustmentAmount || 0,
    ceremonyId: resolveId(paymentRequest?.ceremonyId),
    ceremonyNumber: paymentRequest?.ceremonyNumber?.toString() || '',
    paymentDate: paymentRequest?.paymentDate ? toDateInputValue(paymentRequest.paymentDate) : defaultDate(),
    paymentType: paymentRequest?.paymentType || 'Other',
    requestType: paymentRequest?.requestType === 'additional'
      ? 'payment'
      : paymentRequest?.requestType || 'deposit',
    fullPriceQuote: initialBaseBookingPrice(paymentRequest)?.toString() || '',
    requestedAmount: (paymentRequest?.requestedAmount ?? paymentRequest?.amountPaid)?.toString() || '',
    currency: paymentRequest?.currency || 'EUR',
    note: paymentRequest?.note || paymentRequest?.notes || '',
    status: paymentRequest?.status || 'pending',
    cancellationReason: paymentRequest?.cancellationReason || (paymentRequest?.status === 'cancelled' ? 'Client did not pay' : ''),
    dueDate: paymentRequest?.dueDate ? toDateInputValue(paymentRequest.dueDate) : '',
    paidDate: paymentRequest?.paidDate ? toDateInputValue(paymentRequest.paidDate) : '',
    isUrgent: paymentRequest?.isUrgent || false,
    paymentInstructions: paymentRequest?.paymentInstructions || '',
    revolutPaymentLink: paymentRequest?.revolutPaymentLink || '',
    createdBy: paymentRequest?.createdBy || '',
  });

  const createsBalance = !isEdit && Boolean(formData.bookingId) && formData.requestType === 'balance';
  // Only user/route selections constrain lookups. An automatic suggestion
  // must not trigger a second lookup or override a later manual selection.
  const [bookingRetreatScope, setBookingRetreatScope] = useState<string | null>(
    resolveId(paymentRequest?.retreatId) || null,
  );
  const [initialBookingId, setInitialBookingId] = useState<string>(resolveId(paymentRequest?.bookingId));
  const findExistingBalance = (requests: PaymentRequest[]) => requests.find(request =>
    resolveId(request.bookingId) === formData.bookingId && request.requestType === 'balance' && ['pending', 'sent', 'overdue'].includes(request.status || ''),
  );
  const balanceConflict = createsBalance && existingBalance && resolveId(existingBalance.bookingId) === formData.bookingId ? existingBalance : null;

  useEffect(() => {
    let active = true;
    setExistingBalance(null);
    if (createsBalance) {
      paymentRequestsApi.getAllFresh().then(({ data }) => {
        if (active) setExistingBalance(findExistingBalance(data || []) || null);
      }).catch(() => { /* The fresh pre-save check and API remain authoritative. */ });
    }
    return () => { active = false; };
  }, [createsBalance, formData.bookingId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    paymentsApi.getPlanSettings().then(response => setPlanSettings({
      depositPercentage: response.data.depositPercentage ?? 40,
      balanceDueDaysBeforeRetreat: response.data.balanceDueDaysBeforeRetreat ?? 30,
      automatic: response.data.enabled !== false && response.data.automaticallyCreateBalanceRequest !== false,
    })).catch(() => {});
  }, []);

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const [clientsResponse, retreatsResponse, requestTypesResponse, nextIdResponse] = await Promise.all([
          clientsApi.getAll(),
          retreatsApi.getAll(),
          paymentRequestTypesApi.getAll().catch(() => ({ data: [] })),
          isEdit ? Promise.resolve(null) : paymentRequestsApi.getNextDisplayIdFresh().catch((error) => {
            console.error('Error fetching next payment request display ID:', error);
            return null;
          }),
        ]);
        setClients(clientsResponse.data || []);
        setRetreats(retreatsResponse.data || []);
        setRequestTypes(requestTypesResponse.data || []);
        if (!isEdit && nextIdResponse?.data) {
          setNextDisplayId(nextIdResponse.data);
          handleChange('display_id', nextIdResponse.data);
          handleChange('invoiceNumber', nextIdResponse.data.toString());
        }
      } catch (error) {
        console.error('Error fetching payment request options:', error);
      }
    };

    loadOptions();
  }, []);

  // Editing a payment request must be able to link it to any existing booking,
  // including a booking whose client/retreat was corrected after the request
  // was created. Keep this list independent of the client selector and let the
  // searchable picker narrow it down.
  useEffect(() => {
    if (!isEdit && !isDuplicate && formData.clientId) return;
    let active = true;
    bookingsApi.getAllFresh()
      .then((response) => {
        if (active) setBookings((response.data || []).filter((booking: any) =>
          !['cancelled', 'moved', 'declined'].includes(String(booking.status || '').toLowerCase()),
        ));
      })
      .catch(() => { if (active) setBookings([]); });
    return () => { active = false; };
  }, [isEdit, isDuplicate, formData.clientId]);

  useEffect(() => {
    if (isEdit || isDuplicate || !formData.clientId || bookingRetreatScope === '') {
      setBookingDefaultsLoading(false);
      return;
    }
    let active = true;
    setBookingDefaultsLoading(true);
    setBookingDefaultsMessage('');
    Promise.all([
      bookingsApi.getByClient(formData.clientId),
      paymentsApi.getByClient(formData.clientId).catch(() => ({ data: [] })),
    ]).then(([bookingsResponse, paymentsResponse]) => {
      if (!active) return;
      // A call started from a retreat must not silently jump to the client's
      // booking at another retreat. The usual client-first defaults remain.
      const activeBookings = (bookingsResponse.data || []).filter((booking) =>
        !['cancelled', 'moved', 'declined'].includes(String(booking.status || '').toLowerCase()) &&
        (!booking.clientId || resolveId(booking.clientId) === formData.clientId) &&
        (!bookingRetreatScope || resolveId(booking.retreatId) === bookingRetreatScope),
      );
      setBookings(activeBookings);
      const candidates = initialBookingId
        ? activeBookings.filter(candidate => candidate._id === initialBookingId)
        : activeBookings.filter(canDefaultPaymentBooking);
      if (!candidates.length && !initialBookingId) {
        setBookingDefaultsMessage('No active booking found for this client.');
        return;
      }
      const booking = candidates.sort((a, b) => new Date(b.checkInDate || 0).getTime() - new Date(a.checkInDate || 0).getTime())[0];
      if (!booking) {
        setBookingDefaultsMessage('The selected booking is unavailable. Review the booking before creating a request.');
        return;
      }
      const bookingId = booking._id || '';
      const bookingPayments = (paymentsResponse.data || []).filter((payment: any) => {
        const paymentBookingId = resolveId(payment.bookingId);
        return paymentBookingId === bookingId && payment.status === 'completed';
      });
      const lastPayment = [...bookingPayments].sort((a: any, b: any) =>
        new Date(b.paymentDate || b.processedDate || 0).getTime() - new Date(a.paymentDate || a.processedDate || 0).getTime(),
      )[0] as any;
      const fullPrice = Number(booking.totalAmount || 0);
      const remaining = Math.max(0, fullPrice - Number(booking.amountPaid || 0));
      const currency = lastPayment?.bookingCurrency || lastPayment?.currency || booking.currency || 'EUR';
      setFormData((prev) => ({
        ...prev,
        bookingId,
        retreatId: resolveId(booking.retreatId),
        accommodationKey: prev.accommodationKey ?? booking.accommodationKey ?? (booking.roomType !== 'unspecified' ? booking.roomType : undefined),
        requestType: paymentRequest?.requestType === 'additional' ? 'payment' : paymentRequest?.requestType || 'balance',
        fullPriceQuote: String(fullPrice),
        requestedAmount: paymentRequest?.requestType === 'deposit'
          ? prev.requestedAmount || String(Math.round(fullPrice * planSettings.depositPercentage) / 100)
          : String(remaining),
        currency,
      }));
      setBookingDefaultsMessage(`Active booking defaults loaded${lastPayment ? ` · currency from last payment (${currency})` : ''}.`);
    }).catch(() => {
      if (active) setBookingDefaultsMessage('Unable to load active booking defaults.');
    }).finally(() => {
      if (active) setBookingDefaultsLoading(false);
    });
    return () => { active = false; };
  }, [formData.clientId, isEdit, isDuplicate, initialBookingId, bookingRetreatScope]);

  // Detach synchronously: even a failed or delayed lookup must not leave
  // a previous client's booking or outstanding balance in a new request.
  const resetBooking = (changes: Partial<typeof formData> = {}) => {
    setBookingDefaultsMessage('');
    setFormError('');
    setFormData(prev => ({
      ...prev,
      bookingId: '',
      ...(prev.bookingId && !isDuplicate ? {
        requestType: prev.requestType === 'balance' ? 'deposit' as const : prev.requestType,
        consentRequired: prev.requestType === 'balance' || prev.consentRequired,
        fullPriceQuote: '',
        requestedAmount: '',
        currency: 'EUR' as const,
        accommodationKey: undefined,
        roomType: 'unspecified' as const,
        roomAdjustmentType: 'none' as const,
        roomAdjustmentAmount: 0,
      } : {}),
      ...changes,
    }));
    if (formData.bookingId && !isDuplicate) setDepositOverridden(false);
  };

  const changeSelection = (field: 'clientId' | 'retreatId', value: string) => {
    if (formData[field] === value) return;
    const changes = field === 'retreatId'
      ? { retreatId: value, ceremonyId: '', ceremonyNumber: '' }
      : {
          clientId: value,
          ...(!isEdit && !isDuplicate && formData.bookingId && bookingRetreatScope === null
            ? { retreatId: '', ceremonyId: '', ceremonyNumber: '' } : {}),
        };
    if (isEdit) {
      setFormData(prev => ({ ...prev, ...changes }));
      return;
    }
    setInitialBookingId('');
    if (field === 'retreatId') setBookingRetreatScope(value);
    if (!isDuplicate) setBookings([]);
    resetBooking(changes);
  };

  useEffect(() => {
    if (!formData.retreatId) {
      setCeremonies([]);
      return;
    }
    ceremoniesApi.getByRetreat(formData.retreatId)
      .then((response) => setCeremonies((response.data || []).sort(
        (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
      )))
      .catch(() => setCeremonies([]));
  }, [formData.retreatId]);

  useEffect(() => {
    const amount = Number(formData.requestedAmount);
    if (!amount || Number.isNaN(amount) || !formData.currency) {
      setUsdPreview({ amount: '', loading: false, error: '' });
      return;
    }

    let active = true;
    const timeout = window.setTimeout(async () => {
      try {
        setUsdPreview((current) => ({ ...current, loading: true, error: '' }));
        const response = await paymentsApi.convertToUsd(amount, formData.currency);
        if (active) {
          setUsdPreview({
            amount: String(response.data.usd_amount ?? ''),
            loading: false,
            error: '',
          });
        }
      } catch (error) {
        console.error('Error previewing USD payment request amount:', error);
        if (active) {
          setUsdPreview({ amount: '', loading: false, error: 'USD conversion unavailable' });
        }
      }
    }, 350);

    return () => {
      active = false;
      window.clearTimeout(timeout);
    };
  }, [formData.requestedAmount, formData.currency]);

  // Keep the stored discount on old invoices until the pricing inputs change.
  const priceInputs = JSON.stringify([
    formData.requestType, formData.fullPriceQuote, formData.roomAdjustmentType, formData.roomAdjustmentAmount,
    lineItems.filter(row => row.type !== 'info').map(row => row.type === 'charge'
      ? ['charge', row.amount] : [row.discountType, row.discountPercent]),
  ]);
  const previousPriceInputs = React.useRef(isEdit || isDuplicate ? priceInputs : null);

  useEffect(() => {
    if (!itemized) return;
    const reprice = previousPriceInputs.current !== priceInputs;
    previousPriceInputs.current = priceInputs;
    const charges = lineItems.filter(item => item.type === 'charge');
    const subtotal = ['deposit', 'payment', 'full_payment'].includes(formData.requestType)
      ? calculateBookingTotal(Number(formData.fullPriceQuote), formData.roomAdjustmentType, formData.roomAdjustmentAmount, charges)
      : calculateBookingTotal(0, 'none', 0, charges);
    const recalculated = lineItems.map(item => reprice && item.type === 'discount' && item.discountType === 'percentage'
      ? { ...item, amount: -(Math.round(Math.round(subtotal * 100) * Math.round(Number(item.discountPercent || 0) * 100) / 10000) / 100) }
      : item);
    const changed = recalculated.some((item, index) => item.amount !== lineItems[index].amount);
    const total = formData.requestType === 'deposit'
      ? calculateBookingTotal(Number(formData.fullPriceQuote || 0), formData.roomAdjustmentType, formData.roomAdjustmentAmount, recalculated) * planSettings.depositPercentage / 100
      : calculateBookingTotal(Number(formData.fullPriceQuote || 0), formData.roomAdjustmentType, formData.roomAdjustmentAmount, ['payment', 'full_payment'].includes(formData.requestType) ? recalculated : []);
    if (formData.requestType !== 'balance' && (formData.requestType !== 'deposit' || !depositOverridden)) setFormData(prev => ({ ...prev, requestedAmount: String(Math.round(total * 100) / 100) }));
    if (changed) setLineItems(recalculated);
  }, [priceInputs, itemized, lineItems, formData.requestType, formData.fullPriceQuote, formData.roomAdjustmentType, formData.roomAdjustmentAmount, depositOverridden, planSettings.depositPercentage]);

  useEffect(() => {
    const fullPrice = calculateBookingTotal(Number(formData.fullPriceQuote), formData.roomAdjustmentType, formData.roomAdjustmentAmount, itemized && ['deposit', 'payment', 'full_payment'].includes(formData.requestType) ? lineItems : []);
    if (itemized) return;
    if (!Number.isFinite(fullPrice) || fullPrice <= 0) return;

    if (formData.requestType === 'deposit' && !depositOverridden) {
      const depositAmount = String(Math.round(fullPrice * planSettings.depositPercentage) / 100);
      if (formData.requestedAmount !== depositAmount) {
        setFormData(prev => ({ ...prev, requestedAmount: depositAmount }));
      }
    } else if (['payment', 'full_payment'].includes(formData.requestType) && formData.requestedAmount !== String(fullPrice)) {
      setFormData(prev => ({ ...prev, requestedAmount: String(fullPrice) }));
    }
  }, [formData.fullPriceQuote, formData.requestedAmount, formData.requestType, formData.roomAdjustmentType, formData.roomAdjustmentAmount, itemized, lineItems, depositOverridden, planSettings.depositPercentage]);

  const handleChange = (field: string, value: any) => {
    if (field === 'requestType') {
      setFormError('');
      if (value === 'deposit') setDepositOverridden(false);
      setFormData(prev => ({ ...prev, requestType: value, consentRequired: value === 'deposit' }));
      return;
    }
    if (field === 'requestedAmount' && formData.requestType === 'deposit') setDepositOverridden(true);
    if (field === 'status' && value === 'cancelled' && !formData.cancellationReason) {
      setFormData(prev => ({ ...prev, status: value, cancellationReason: 'Client did not pay' }));
      return;
    }
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const showFinalPaymentRequestOption = !isEdit && formData.requestType === 'deposit';

  // Planning preview only: no second request exists until the deposit is paid
  // and bound to the exact booking. The server owns creation and its due date.
  const finalPaymentRequestPreview = (() => {
    if (!showFinalPaymentRequestOption) return null;
    const selectedRetreat = retreats.find((retreat) => retreat._id === formData.retreatId);
    const startDate = parseCalendarDate(selectedRetreat?.startDate);
    const booking = bookings.find(value => value._id === formData.bookingId);
    const fullPrice = booking ? Number(booking.totalAmount) : calculateBookingTotal(parseFloat(formData.fullPriceQuote), formData.roomAdjustmentType, formData.roomAdjustmentAmount, itemized && ['deposit', 'payment', 'full_payment'].includes(formData.requestType) ? lineItems : []);
    const depositAmount = parseFloat(formData.requestedAmount);
    if (!startDate || !Number.isFinite(fullPrice) || !Number.isFinite(depositAmount)) return null;
    const dueDate = new Date(startDate);
    dueDate.setDate(dueDate.getDate() - planSettings.balanceDueDaysBeforeRetreat);
    return {
      dueDate: toDateInputValue(dueDate),
      requestedAmount: Math.max(0, Math.round((fullPrice - Number(booking?.amountPaid || 0) - depositAmount) * 100) / 100),
      fullPrice,
      currency: formData.currency,
    };
  })();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setFormError('');
    setInvoiceError('');

    if (!isEdit && !isDuplicate && formData.bookingId && !bookings.some(item =>
      item._id === formData.bookingId &&
      (!item.clientId || resolveId(item.clientId) === formData.clientId) &&
      resolveId(item.retreatId) === formData.retreatId
    )) {
      setFormError('Verify the linked booking or clear it before creating a new request.');
      return;
    }
    const invoiceNumber = String(formData.invoiceNumber || '').trim();
    if (!invoiceNumber || !formData.clientId || !formData.retreatId || !formData.paymentDate || !formData.requestedAmount || (['deposit', 'payment', 'full_payment'].includes(formData.requestType) && !formData.fullPriceQuote)) {
      setFormError('Please fill in all required fields.');
      return;
    }
    if (formData.bookingType === BookingType.BOOSTER && !formData.ceremonyNumber) {
      setFormError('Please select the ceremony for this booster.');
      return;
    }
    // Historical balance requests can predate a booking. Correcting their
    // client/details is an edit, not creation of a new final balance.
    const editsUnbookedBalance = isEdit && !isDuplicate && Boolean(paymentRequest?._id)
      && paymentRequest?.requestType === 'balance' && !resolveId(paymentRequest?.bookingId);
    if (formData.requestType === 'balance' && !formData.bookingId && !editsUnbookedBalance) {
      setFormError('Select a booking for the final balance request. It is created after the deposit is paid.');
      return;
    }
    if (revolutLinkMismatch) {
      setFormError('The selected Revolut catalog link is for a different amount/currency than this request. Choose a matching link or paste a custom one before saving.');
      return;
    }

    setLoading(true);
    try {
      const existingRequests = await paymentRequestsApi.getAllFresh();
      if (createsBalance) {
        const activeBalance = findExistingBalance(existingRequests.data || []);
        if (activeBalance) {
          setExistingBalance(activeBalance);
          return;
        }
      }
      const normalizedInvoice = invoiceNumber.toLowerCase();
      const duplicate = (existingRequests.data || []).find((request: PaymentRequest) => {
        const requestId = request._id || '';
        const currentId = paymentRequest?._id || '';
        return requestId !== currentId && String(request.invoiceNumber || '').trim().toLowerCase() === normalizedInvoice;
      });
      if (duplicate) {
        setInvoiceError(`Invoice number ${invoiceNumber} already exists. Save cancelled.`);
        return;
      }

      if (itemized && ['deposit', 'payment', 'full_payment'].includes(formData.requestType) && bookingTotal <= 0) {
        setFormError('Total booking price must be greater than zero.');
        return;
      }
      const selectedBooking = bookings.find((booking) => booking._id === formData.bookingId);
      const fullPriceQuote = (formData.requestType === 'balance' ? Number(formData.fullPriceQuote) : calculateBookingTotal(parseFloat(formData.fullPriceQuote), formData.roomAdjustmentType, formData.roomAdjustmentAmount, itemized && ['deposit', 'payment', 'full_payment'].includes(formData.requestType) ? lineItems : []))
        || Number(selectedBooking?.totalAmount)
        || parseFloat(formData.requestedAmount);
      const requestedAmount = parseFloat(formData.requestedAmount);
      if (formData.requestType === 'deposit' && (!Number.isFinite(requestedAmount) || requestedAmount <= 0 || requestedAmount > fullPriceQuote)) {
        setFormError('Deposit must be greater than zero and cannot exceed the total booking price.');
        return;
      }
      if (itemized && (!lineItems.length || lineItems.some(item => !item.description.trim() || (item.type !== 'info' && !Number(item.amount))))) {
        setFormError('Every itemized row needs a description and amount. Informational items only need a description.');
        return;
      }
      const subtotal = lineItems.filter(item => item.amount > 0).reduce((sum, item) => sum + Number(item.amount), 0);
      const discountTotal = -lineItems.filter(item => item.amount < 0).reduce((sum, item) => sum + Number(item.amount), 0);
      await onSave({
        display_id: Number.isFinite(Number(formData.display_id)) ? Number(formData.display_id) : undefined,
        invoiceNumber,
        clientId: formData.clientId,
        retreatId: formData.retreatId,
        bookingId: formData.bookingId || undefined,
        bookingType: formData.bookingType as PaymentRequest['bookingType'],
        accommodationKey: formData.accommodationKey,
        roomType: formData.roomType as PaymentRequest['roomType'],
        roomAdjustmentType: formData.roomAdjustmentType as PaymentRequest['roomAdjustmentType'],
        roomAdjustmentAmount: Number(formData.roomAdjustmentAmount || 0),
        ceremonyId: formData.bookingType === BookingType.BOOSTER ? formData.ceremonyId : undefined,
        ceremonyNumber: formData.bookingType === BookingType.BOOSTER ? Number(formData.ceremonyNumber) : undefined,
        paymentDate: formData.paymentDate,
        paymentType: formData.paymentType as PaymentRequest['paymentType'],
        requestType: formData.requestType as PaymentRequest['requestType'],
        consentRequired: formData.requestType === 'deposit' && formData.consentRequired,
        requestedAmount,
        baseBookingPrice: ['deposit', 'payment', 'full_payment'].includes(formData.requestType) ? Number(formData.fullPriceQuote) : undefined,
        lineItems: itemized ? lineItems : [],
        subtotal: itemized ? subtotal : undefined,
        discountTotal: itemized ? discountTotal : undefined,
        fullPrice: fullPriceQuote,
        fullPriceQuote,
        amountPaid: requestedAmount,
        currency: formData.currency as PaymentRequest['currency'],
        note: formData.note || '',
        notes: formData.note || '',
        status: formData.status as PaymentRequest['status'],
        dueDate: formData.dueDate || undefined,
        paidDate: formData.paidDate || undefined,
        isUrgent: formData.isUrgent,
        paymentInstructions: formData.paymentInstructions || undefined,
        revolutPaymentLink: formData.revolutPaymentLink.trim() || undefined,
        createdBy: isFinanceWorkspace() ? undefined : formData.createdBy || undefined,
      });
    } catch (error) {
      console.error('Error saving payment request:', error);
      const apiMessage = (error as any)?.response?.data?.message;
      // A concurrent save may claim the invoice after the preflight lookup.
      const message = apiMessage || (error as any)?.message || 'Error saving payment request';
      if (/^Invoice number .+ already exists/i.test(message)) setInvoiceError(message);
      else setFormError(message);
    } finally {
      setLoading(false);
    }
  };

  const bookingTotal = formData.requestType === 'balance' ? Number(formData.fullPriceQuote || 0) : calculateBookingTotal(Number(formData.fullPriceQuote || 0), formData.roomAdjustmentType, formData.roomAdjustmentAmount, itemized && ['deposit', 'payment', 'full_payment'].includes(formData.requestType) ? lineItems : []);
  const remainingBalance = Math.max(0, bookingTotal - Number(formData.requestedAmount || 0));
  const roomLabel = formData.roomType === 'private_ensuite' ? 'Private room with private bathroom' : formData.roomType === 'private' ? 'Private room' : formData.roomType === 'shared' ? 'Shared room' : 'Room choice';
  const selectedRetreat = retreats.find((item) => item._id === formData.retreatId);
  const selectedCeremony = ceremonies[(Number(formData.ceremonyNumber) || 0) - 1];
  const retreatDateRange = selectedRetreat
    ? `${formatCalendarDate(selectedRetreat.startDate, 'en-US', { year: 'numeric', month: 'short', day: 'numeric' })} – ${formatCalendarDate(selectedRetreat.endDate, 'en-US', { year: 'numeric', month: 'short', day: 'numeric' })}`
    : '';
  const ceremonyDate = selectedCeremony?.date
    ? `${formatCalendarDate(selectedCeremony.date, 'en-US', { year: 'numeric', month: 'short', day: 'numeric' })}${selectedCeremony.startTime ? ` · ${selectedCeremony.startTime}` : ''}`
    : '';


  const [reviewOpen, setReviewOpen] = useState(false);
  const problem = React.useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (formError || balanceConflict) problem.current?.focus();
  }, [formError, balanceConflict]);

  const client = clients.find(item => item._id === formData.clientId);
  const booking = bookings.find(item => item._id === formData.bookingId);
  const clientName = client && [client.firstName, client.lastName].filter(Boolean).join(' ');
  const purpose = requestTypes.find(type => type.key === formData.requestType)?.label;
  const money = (value: string | number) => value === '' || !Number.isFinite(Number(value))
    ? '—' : `${Number(value).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${formData.currency}`;
  const requested = money(formData.requestedAmount);
  const summary = (
    <>
      <dl>
        <div><dt>Invoice</dt><dd>{formData.invoiceNumber || '—'}</dd></div>
        <div><dt>Client</dt><dd>{clientName || (formData.clientId ? 'Selected client' : 'Select client')}</dd></div>
        <div><dt>Retreat</dt><dd>{selectedRetreat?.code || selectedRetreat?.retreatCode || selectedRetreat?.name || (formData.retreatId ? 'Selected retreat' : 'Select retreat')}</dd></div>
        <div><dt>Booking</dt><dd>{booking?.bookingNumber ? `#${booking.bookingNumber}` : formData.bookingId ? 'Linked' : 'Not linked'}</dd></div>
        <div><dt>Purpose</dt><dd>{purpose || formData.requestType.replace(/_/g, ' ')}</dd></div>
        <div><dt>Due</dt><dd>{formData.dueDate ? formatCalendarDate(formData.dueDate, 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Not set'}</dd></div>
      </dl>
      <div className="booking-summary-finance">
        <dl>
          <div><dt>Booking total</dt><dd>{formData.fullPriceQuote ? money(bookingTotal) : '—'}</dd></div>
          <div className="booking-summary-balance"><dt>Requested</dt><dd>{requested}</dd></div>
        </dl>
      </div>
    </>
  );

  return (
    <EditorPage title={isEdit ? 'Edit Payment Request' : 'Add Payment Request'} busy={loading} onCancel={onCancel}>
      <form className="booking-editor-form payment-request-editor" onSubmit={handleSubmit}>
        <EditorLayout
          summaryLabel="Payment request summary"
          summary={summary}
          compactLabel="Requested"
          compactValue={
            <AppleButton variant="ghost" className="request-review" aria-label="Review request summary" aria-haspopup="dialog" onClick={() => setReviewOpen(true)}>
              {requested}
            </AppleButton>
          }
          disabled={loading || Boolean(balanceConflict)}
          submitLabel={loading ? 'Saving...' : isEdit ? 'Update Request' : 'Create Request'}
        >
          {isDuplicate && <p role="status" className="mb-4 rounded-xl bg-teal-50 p-4">New unpaid request copied from another request. Review the recipient, booking, items and new due date before saving. Nothing has been sent.</p>}
        {balanceConflict && <div ref={problem} tabIndex={-1} role="alert" className="mb-5 rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p>This booking already has final payment request <strong>#{balanceConflict.invoiceNumber || balanceConflict.display_id}</strong> for {Number(balanceConflict.requestedAmount || 0).toLocaleString()} {balanceConflict.currency}{balanceConflict.dueDate ? `, due ${toDateInputValue(balanceConflict.dueDate)}` : ''}. Open it to review or edit the balance. Cancel the existing request first if it needs replacing.</p>
          <a className="mt-2 inline-block font-semibold underline" href={`/admin/payment-requests/${balanceConflict._id}`}>Open existing final payment request</a>
        </div>}
        {formError && (
          <div ref={problem} tabIndex={-1} role="alert" className="mb-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {formError}
          </div>
        )}
          <EditorSection number={1} title="Client & booking">
            <div className="request-fields grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Client *</label>
              <div className={client ? 'request-selection' : undefined}>
              {client && <span className="booking-avatar" aria-hidden="true">{client.firstName?.[0]}{client.lastName?.[0]}</span>}
              <SearchableClientSelect ariaLabel="Client"
                clients={clients}
                selectedClientId={formData.clientId}
                onClientSelect={(clientId) => changeSelection('clientId', clientId)}
                placeholder="Search client by display number, name, or email"
                className="w-full"
              />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Retreat *</label>
              <div className={selectedRetreat ? 'request-selection' : undefined}>
              {selectedRetreat && <span className="booking-avatar" aria-hidden="true"><CalendarDays /></span>}
              <SearchableRetreatSelect ariaLabel="Retreat"
                retreats={retreats}
                selectedRetreatId={formData.retreatId}
                onRetreatSelect={(retreatId) => changeSelection('retreatId', retreatId)}
                placeholder="Search retreat by name or location"
                className="w-full"
              />
              </div>
            </div>
            {selectedRetreat && (
              <div className="md:col-span-2 rounded-md border border-transparent bg-[#f4f6f5] px-4 py-3 text-sm text-[#245548]">
                <span className="font-semibold">
                  {formData.bookingType === BookingType.BOOSTER
                    ? `Booster${formData.ceremonyNumber ? ` — Ceremony ${formData.ceremonyNumber}` : ' — ceremony not selected'}`
                    : 'Full retreat'}
                </span>
                {formData.bookingType === BookingType.BOOSTER && (
                  <span className="ml-2">{ceremonyDate ? `· Ceremony date: ${ceremonyDate}` : '· Ceremony date not set'}</span>
                )}
                <div className="mt-1 text-xs text-gray-600">
                  {selectedRetreat.name}{retreatDateRange ? ` · Retreat dates: ${retreatDateRange}` : ' · Retreat dates not set'}
                </div>
              </div>
            )}

            <div className="md:col-span-2">
              <label htmlFor="bookingId" className="block text-sm font-medium text-gray-700 mb-2">Link existing booking</label>
              <SearchableBookingSelect
                bookings={isEdit ? bookings : bookings.filter(item =>
                  (!formData.clientId || resolveId(item.clientId) === formData.clientId) &&
                  (!formData.retreatId || resolveId(item.retreatId) === formData.retreatId)
                )}
                clients={clients}
                retreats={retreats}
                selectedBookingId={formData.bookingId}
                onBookingSelect={(bookingId) => {
                  if (!isEdit && !bookingId) {
                    resetBooking();
                    return;
                  }
                  const booking = bookings.find((item) => resolveId(item._id) === bookingId);
                  setFormData((prev) => ({
                    ...prev,
                    bookingId,
                    // Editing a link must not silently rewrite accounting data.
                    // New requests may still inherit the booking's retreat/type.
                    ...(isEdit ? {} : {
                      retreatId: booking ? resolveId(booking.retreatId) : prev.retreatId,
                      accommodationKey: prev.accommodationKey ?? booking?.accommodationKey ?? (booking?.roomType !== 'unspecified' ? booking?.roomType : undefined),
                      bookingType: booking?.bookingType || prev.bookingType,
                      fullPriceQuote: booking?.totalAmount ? String(booking.totalAmount) : prev.fullPriceQuote,
                    }),
                  }));
                }}
                className="w-full"
              />
              <p className="mt-1 text-xs text-gray-500">For a new retreat, choose Deposit without linking a booking. Final balance requests require a booking after the deposit is paid. Attach the existing request or payment to connect them. Editing this link keeps recorded payments unchanged.</p>
            </div>
            {bookingDefaultsLoading && (
              <div className="md:col-span-2 rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-700">
                Loading active booking defaults…
              </div>
            )}
            {!bookingDefaultsLoading && bookingDefaultsMessage && (
              <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 rounded-md border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600">
                <span>{bookingDefaultsMessage}</span>
                {formData.bookingId && (
                  <button
                    type="button"
                    onClick={() => resetBooking({ requestType: 'deposit', consentRequired: true })}
                    className="text-left text-sm font-semibold text-blue-700 underline hover:text-blue-900"
                  >
                    Not a balance payment — making a new booking (e.g. a booster)? Clear this
                  </button>
                )}
              </div>
            )}
            </div>
          </EditorSection>
          <EditorSection number={2} title="Request details">
            <div className="request-fields grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label htmlFor="invoiceNumber" className="block text-sm font-medium text-gray-700 mb-2">Invoice Number</label>
              <input
                id="invoiceNumber"
                ref={invoiceInput}
                aria-invalid={Boolean(invoiceError)}
                aria-describedby="invoiceNumber-description"
                type="text"
                value={formData.invoiceNumber}
                onChange={(e) => {
                  setInvoiceError('');
                  handleChange('invoiceNumber', e.target.value);
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder={nextDisplayId ? nextDisplayId.toString() : '1001'}
                required
              />
              {invoiceError ? (
                <p id="invoiceNumber-description" role="alert" className="mt-1 break-words text-sm text-red-700">{invoiceError}</p>
              ) : (
                <p id="invoiceNumber-description" className="mt-1 text-xs text-gray-500">
                  Must be unique. Save is cancelled if another request already uses it.
                </p>
              )}
            </div>
            <div>
              <label htmlFor="requestType" className="block text-sm font-medium text-gray-700 mb-2">Request Type</label>
              <select
                id="requestType"
                value={formData.requestType}
                onChange={(e) => handleChange('requestType', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              >
                {requestTypes.filter((type) => type.active || type.key === formData.requestType).map((type) => (
                  <option key={type.key} value={type.key} disabled={type.key === 'balance' && !formData.bookingId && formData.requestType !== 'balance'}>{type.label}</option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2 rounded-md border border-[#dbe3df] bg-[#f4f6f5] p-3">
              {formData.requestType==='deposit' ? <label className="flex items-start gap-2"><input type="checkbox" checked={formData.consentRequired} onChange={event=>{const consentRequired=event.currentTarget.checked;setFormData(prev=>({...prev,consentRequired}));}}/>Require consent before payment</label> : <p>Additional and non-deposit payments go directly to payment details; deposit consent is not required.</p>}
              <p className="mt-2 text-xs text-gray-600">For deposits, consent is required by default. Uncheck only when it is not needed for this request. This changes the client page; it does not record consent on the client’s behalf. Admin preview always opens without the consent form.</p>
            </div>
            <div>
              <label htmlFor="bookingType" className="block text-sm font-medium text-gray-700 mb-2">Booking type *</label>
              {formData.requestType === 'deposit' ? (
                <select
                  id="bookingType"
                  value={formData.bookingType}
                  onChange={(event) => setFormData((prev) => ({
                    ...prev,
                    bookingType: (event.target.value as BookingType) || BookingType.FULL_RETREAT,
                    ceremonyId: event.target.value === BookingType.BOOSTER ? prev.ceremonyId : '',
                    ceremonyNumber: event.target.value === BookingType.BOOSTER ? prev.ceremonyNumber : '',
                  }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value={BookingType.FULL_RETREAT}>Full retreat</option>
                  <option value={BookingType.BOOSTER}>Booster in this retreat</option>
                  <option value={BookingType.LEARNING_WEEKEND}>Bwiti Learning Weekend</option>
                  <option value={BookingType.WORKSHOP}>Workshop</option>
                </select>
              ) : (
                <div className="min-h-[42px] rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-gray-800">
                  {formData.bookingType === BookingType.BOOSTER ? 'Booster in this retreat' :
                   formData.bookingType === BookingType.LEARNING_WEEKEND ? 'Bwiti Learning Weekend' :
                   formData.bookingType === BookingType.WORKSHOP ? 'Workshop' : 'Full retreat'}
                </div>
              )}
            </div>

            {formData.bookingType === BookingType.BOOSTER && (
              <div>
                <label htmlFor="ceremonyNumber" className="block text-sm font-medium text-gray-700 mb-2">Ceremony *</label>
                <select
                  id="ceremonyNumber"
                  value={formData.ceremonyNumber}
                  onChange={(event) => {
                    const position = Number(event.target.value);
                    handleChange('ceremonyNumber', event.target.value);
                    handleChange('ceremonyId', ceremonies[position - 1]?._id || '');
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md bg-white text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                >
                  <option value="">Select ceremony</option>
                  {Array.from({ length: retreats.find((item) => item._id === formData.retreatId)?.ceremonyCount || 2 }, (_, index) => (
                    <option key={index + 1} value={index + 1}>
                      Ceremony {index + 1}{ceremonies[index]?.date ? ` — ${new Date(ceremonies[index].date).toLocaleDateString()}` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="md:col-span-2 rounded-lg border border-slate-200 bg-slate-50 p-4">
              <h3 className="font-semibold text-slate-900">Accommodation choice</h3>
              <p className="mt-1 text-xs text-slate-600">This choice is copied into the booking when you create it from this payment request.</p>
              <div className="mt-3 grid gap-4 md:grid-cols-3">
                <PaymentAccommodation retreatId={formData.retreatId} clientId={formData.clientId} value={formData.accommodationKey} onChange={(key, legacy) => setFormData(prev => ({ ...prev, accommodationKey: key, roomType: legacy as NonNullable<PaymentRequest['roomType']> }))} />
                <label className="text-sm font-medium text-gray-700">Adjustment<select value={formData.roomAdjustmentType} onChange={event => handleChange('roomAdjustmentType', event.target.value)} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2"><option value="none">No adjustment</option><option value="discount">Discount</option><option value="surcharge">Surcharge</option></select></label>
                <label className="text-sm font-medium text-gray-700">Adjustment amount<input type="number" min="0" step="0.01" value={formData.roomAdjustmentAmount} onChange={event => handleChange('roomAdjustmentAmount', Number(event.target.value))} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" /></label>
              </div>
            </div>
            </div>
          </EditorSection>
          <EditorSection number={3} title="Amount & currency">
            <div className="request-fields grid grid-cols-1 gap-5 md:grid-cols-2">
            {formData.requestType === 'deposit' || formData.requestType === 'payment' || formData.requestType === 'full_payment' || (formData.requestType === 'balance' && !formData.bookingId) ? (
              <div>
                <label htmlFor="fullPriceQuote" className="block text-sm font-medium text-gray-700 mb-2">Base Booking Price *</label>
                <input
                  id="fullPriceQuote"
                  type="number"
                  min="0"
                  step="0.01"
                  value={formData.fullPriceQuote}
                  onChange={(e) => handleChange('fullPriceQuote', e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                  placeholder="0.00"
                  required
                />
                <p className="mt-1 text-xs text-gray-500">The base retreat price. Room adjustments and itemized charges or discounts produce the total shown above.</p>
                {formData.roomAdjustmentType !== 'none' && <p className="mt-1 text-sm font-semibold text-slate-700">Adjusted full price after room {formData.roomAdjustmentType}: {calculateRoomAdjustedPrice(Number(formData.fullPriceQuote || 0), formData.roomAdjustmentType, formData.roomAdjustmentAmount).toFixed(2)} {formData.currency}</p>}
              </div>
            ) : formData.requestType === 'balance' ? (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Full Booking Price</label>
                <div className="min-h-[42px] rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-gray-800">
                  {formData.fullPriceQuote ? `${Number(formData.fullPriceQuote).toLocaleString()} ${formData.currency}` : 'Not set on booking'}
                </div>
                <p className="mt-1 text-xs text-gray-500">Shown from the booking; it is not changed by a balance request.</p>
              </div>
            ) : null}

            <div>
              <label htmlFor="requestedAmount" className="block text-sm font-medium text-gray-700 mb-2">Requested Amount *</label>
              <input
                id="requestedAmount"
                readOnly={['payment', 'full_payment'].includes(formData.requestType)}
                type="number"
                min="0"
                step="0.01"
                value={formData.requestedAmount}
                onChange={(e) => {
                  handleChange('requestedAmount', e.target.value);
                  if (formData.requestType === 'deposit') setDepositOverridden(true);
                }}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="0.00"
                required
              />
              {formData.requestType === 'deposit' && (
                depositOverridden ? (
                  <p className="mt-1 text-xs text-gray-500">
                    Overridden manually.{' '}
                    <button type="button" className="text-blue-600 underline" onClick={() => setDepositOverridden(false)}>
                      Reset to {planSettings.depositPercentage}% of the total price
                    </button>
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-gray-500">Auto-calculated as {planSettings.depositPercentage}% of the total price. Edit it to set a custom amount.</p>
                )
              )}
              {formData.requestType === 'payment' && itemized && (
                <p className="mt-1 text-xs text-gray-500">Calculated as full booking price plus charges and minus discounts.</p>
              )}
              {!!usdPreview.amount && (
                <p className="mt-1 text-xs font-medium text-blue-700">Approximately ${Number(usdPreview.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD for this requested amount.</p>
              )}
            </div>
            <div>
              <label htmlFor="currency" className="block text-sm font-medium text-gray-700 mb-2">Currency *</label>
              <select
                id="currency"
                value={formData.currency}
                onChange={(e) => handleChange('currency', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              >
                <option value="CZK">CZK</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="PLN">PLN</option><option value="GBP">GBP</option>
              </select>
            </div>

            <div>
              <label htmlFor="usdAmount" className="block text-sm font-medium text-gray-700 mb-2">USD Amount</label>
              <input
                id="usdAmount"
                type="text"
                value={
                  usdPreview.loading
                    ? 'Calculating...'
                    : usdPreview.amount
                      ? `$${Number(usdPreview.amount).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
                      : ''
                }
                readOnly
                className="w-full px-3 py-2 border border-gray-200 rounded-md bg-gray-50 text-gray-700"
                placeholder="Calculated on save"
              />
              {usdPreview.error && <p className="mt-1 text-xs text-red-600">{usdPreview.error}</p>}
            </div>
            <div className="md:col-span-2 rounded-md border border-slate-200 bg-slate-50 p-4">
              <h3 className="text-base font-semibold text-slate-900">Booking price breakdown</h3>
              <p className="mt-1 text-sm text-slate-600">This explains the complete booking price. The invoice amount below is the amount payable now.</p>
              <div className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-4"><span>Base booking price</span><span>{Number(formData.fullPriceQuote || 0).toFixed(2)} {formData.currency}</span></div>
                {itemized && lineItems.filter(item => item.type !== 'info').map((item, index) => <div key={`price-line-${index}`} className="flex justify-between gap-4"><span>{item.description || 'Unnamed adjustment'}</span><span className={Number(item.amount || 0) < 0 ? 'text-green-700' : ''}>{Number(item.amount || 0) >= 0 ? '+' : ''}{Number(item.amount || 0).toFixed(2)} {formData.currency}</span></div>)}
                {formData.roomAdjustmentType !== 'none' && <div className="flex justify-between gap-4"><span>{roomLabel}</span><span>{formData.roomAdjustmentType === 'discount' ? '-' : '+'}{Number(formData.roomAdjustmentAmount || 0).toFixed(2)} {formData.currency}</span></div>}
                <div className="flex justify-between gap-4 border-t border-slate-200 pt-2 font-semibold"><span>Total booking price</span><span>{bookingTotal.toFixed(2)} {formData.currency}</span></div>
                {formData.requestType === 'deposit' && <div className="flex justify-between gap-4 text-blue-800"><span>Deposit due on this invoice ({bookingTotal ? (Number(formData.requestedAmount || 0) / bookingTotal * 100).toFixed(2) : '0'}%)</span><span>{Number(formData.requestedAmount || 0).toFixed(2)} {formData.currency}</span></div>}
                {formData.requestType === 'deposit' && <div className="flex justify-between gap-4 text-slate-700"><span>Planned remaining balance</span><span>{remainingBalance.toFixed(2)} {formData.currency}</span></div>}
              </div>
            </div>

            {showFinalPaymentRequestOption && (
              <div className="md:col-span-2 rounded-lg border border-gray-200 p-4" aria-label="Final balance plan">
                <strong>Final balance — after the deposit is paid</strong>
                <p className="mt-1 text-sm text-gray-600">Only this deposit request is created now. After it is fully paid and linked to a booking, the final balance request is created automatically for that booking, due {planSettings.balanceDueDaysBeforeRetreat} days before the retreat. The booking payment plan must be enabled.</p>
                {!planSettings.automatic && <p className="mt-2 text-sm text-amber-700">Automatic balance requests are disabled in payment settings. Enable them or create the balance from the booking after the deposit is paid.</p>}
                {finalPaymentRequestPreview ? <p className="mt-2 text-sm">Planned balance: {finalPaymentRequestPreview.requestedAmount.toLocaleString()} {finalPaymentRequestPreview.currency} · due {finalPaymentRequestPreview.dueDate}. This is a preview, not an issued request. The final amount follows the booking price and payments recorded.</p> : <p className="mt-2 text-sm">Choose a retreat with a start date to preview the planned balance.</p>}
              </div>
            )}

            <div className="md:col-span-2 rounded-lg border border-gray-200 p-4">
              <label className="flex items-center gap-3 text-sm font-medium text-gray-800">
                <input
                  type="checkbox"
                  checked={itemized}
                  onChange={(event) => {
                    const enabled = event.target.checked;
                    setItemized(enabled);
                    if (enabled && !lineItems.length) {
                      setLineItems([{ type: 'charge', description: '', amount: 0 }]);
                    }
                  }}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                Itemize this payment request
              </label>
              <p className="mt-1 text-xs text-gray-500">Percentage discounts apply to the room-adjusted booking price plus extra charges. The invoice amount is shown separately above and is never confused with the total booking price.</p>

              {itemized && (
                <div className="mt-4 space-y-3">
                  {lineItems.map((item, index) => (
                    <div key={index} className="grid grid-cols-1 gap-3 rounded-md bg-gray-50 p-3 md:grid-cols-12">
                      <select
                        value={item.type}
                        onChange={(event) => setLineItems(current => current.map((row, rowIndex) => rowIndex === index
                          ? { ...row, type: event.target.value as 'charge' | 'discount' | 'info', amount: event.target.value === 'discount' ? -Math.abs(row.amount || 0) : event.target.value === 'info' ? 0 : Math.abs(row.amount || 0) }
                          : row))}
                        className="rounded-md border border-gray-300 px-2 py-2 text-sm md:col-span-2"
                      >
                        <option value="charge">Charge</option>
                        <option value="discount">Discount</option>
                        <option value="info">Information only</option>
                      </select>
                      <input
                        aria-label={`Item ${index + 1} description`}
                        value={item.description}
                        onChange={(event) => setLineItems(current => current.map((row, rowIndex) => rowIndex === index ? { ...row, description: event.target.value } : row))}
                        placeholder={item.type === 'charge' ? 'Robert — retreat stay' : item.type === 'info' ? 'Retreat dates or payment context' : 'Shared-room discount'}
                        className="rounded-md border border-gray-300 px-3 py-2 text-sm md:col-span-4"
                      />
                      {item.type === 'info' ? (
                        <div className="flex items-center text-sm text-gray-500 md:col-span-5">Shown on the request; does not change the amount.</div>
                      ) : item.type === 'charge' ? (
                        <>
                          <select
                            value={item.clientId || ''}
                            onChange={(event) => {
                              const client = clients.find(candidate => candidate._id === event.target.value);
                              setLineItems(current => current.map((row, rowIndex) => rowIndex === index ? {
                                ...row,
                                clientId: event.target.value || undefined,
                                clientName: client ? [client.firstName, client.lastName].filter(Boolean).join(' ') : undefined,
                              } : row));
                            }}
                            className="rounded-md border border-gray-300 px-2 py-2 text-sm md:col-span-3"
                          >
                            <option value="">No client link</option>
                            {clients.map(client => <option key={client._id} value={client._id}>{[client.firstName, client.lastName].filter(Boolean).join(' ')}</option>)}
                          </select>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={Math.abs(item.amount || 0)}
                            onChange={(event) => setLineItems(current => current.map((row, rowIndex) => rowIndex === index ? { ...row, amount: Number(event.target.value) } : row))}
                            placeholder="Charge"
                            className="rounded-md border border-gray-300 px-3 py-2 text-sm md:col-span-2"
                          />
                        </>
                      ) : (
                        <>
                          <select
                            value={item.discountType || 'fixed'}
                            onChange={(event) => setLineItems(current => current.map((row, rowIndex) => rowIndex === index ? { ...row, discountType: event.target.value as 'percentage' | 'fixed' } : row))}
                            className="rounded-md border border-gray-300 px-2 py-2 text-sm md:col-span-3"
                          >
                            <option value="fixed">Fixed amount</option>
                            <option value="percentage">Percentage</option>
                          </select>
                          <input
                            type="number"
                            min="0"
                            max={item.discountType === 'percentage' ? 100 : undefined}
                            step="0.01"
                            value={item.discountType === 'percentage' ? (item.discountPercent || '') : Math.abs(item.amount || 0)}
                            onChange={(event) => setLineItems(current => current.map((row, rowIndex) => rowIndex === index ? (row.discountType === 'percentage'
                              ? { ...row, discountPercent: Number(event.target.value) }
                              : { ...row, amount: -Math.abs(Number(event.target.value)) }) : row))}
                            placeholder={item.discountType === 'percentage' ? '%' : 'Discount'}
                            className="rounded-md border border-gray-300 px-3 py-2 text-sm md:col-span-2"
                          />
                        </>
                      )}
                      <button type="button" onClick={() => setLineItems(current => current.filter((_, rowIndex) => rowIndex !== index))} className="text-sm text-red-600 hover:text-red-800 md:col-span-1">Remove</button>
                      {item.type === 'charge' && (
                        <div className="md:col-span-12 flex items-center gap-2">
                          <label className="text-xs text-gray-600">Final receipt allocation (optional)</label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.allocationAmount ?? ''}
                            onChange={(event) => setLineItems(current => current.map((row, rowIndex) => rowIndex === index ? { ...row, allocationAmount: event.target.value === '' ? undefined : Number(event.target.value) } : row))}
                            placeholder="e.g. 8550"
                            className="w-36 rounded-md border border-gray-300 px-3 py-1.5 text-sm"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex gap-2">
                      <button type="button" onClick={() => setLineItems(current => [...current, { type: 'charge', description: '', amount: 0 }])} className="rounded-md border border-blue-300 px-3 py-2 text-sm text-blue-700">+ Charge</button>
                      <button type="button" onClick={() => setLineItems(current => [
                        ...(current.length === 1 && current[0].type === 'charge' && !current[0].description && !current[0].amount && !current[0].clientId ? [] : current),
                        { type: 'discount', description: '', amount: 0, discountType: 'percentage' },
                      ])} className="rounded-md border border-blue-300 px-3 py-2 text-sm text-blue-700">+ Discount</button>
                      <button type="button" onClick={() => setLineItems(current => [...current, { type: 'info', description: '', amount: 0 }])} className="rounded-md border border-blue-300 px-3 py-2 text-sm text-blue-700">+ Information</button>
                    </div>
                    <div className="text-right text-sm">
                      {['payment', 'full_payment'].includes(formData.requestType) && <div>Base booking price: {Number(formData.fullPriceQuote || 0).toFixed(2)} {formData.currency}</div>}
                      {formData.roomAdjustmentType !== 'none' && <div>Room {formData.roomAdjustmentType}: {Number(formData.roomAdjustmentAmount || 0).toFixed(2)} {formData.currency}</div>}
                      {formData.roomAdjustmentType !== 'none' && <div className="font-semibold">Adjusted booking price: {calculateRoomAdjustedPrice(Number(formData.fullPriceQuote || 0), formData.roomAdjustmentType, formData.roomAdjustmentAmount).toFixed(2)} {formData.currency}</div>}
                      <div>Additional charges: {lineItems.filter(item => item.amount > 0).reduce((sum, item) => sum + Number(item.amount), 0).toFixed(2)} {formData.currency}</div>
                      <div>Discount: {(-lineItems.filter(item => item.amount < 0).reduce((sum, item) => sum + Number(item.amount), 0)).toFixed(2)} {formData.currency}</div>
                      <div className="font-semibold">Payable now: {Number(formData.requestedAmount || 0).toFixed(2)} {formData.currency}</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
            </div>
          </EditorSection>
          <EditorSection number={4} title="Schedule & status">
            <div className="request-fields grid grid-cols-1 gap-5 md:grid-cols-2">
            <div>
              <label htmlFor="paymentDate" className="block text-sm font-medium text-gray-700 mb-2">Request Date *</label>
              <input
                id="paymentDate"
                type="date"
                value={formData.paymentDate}
                onChange={(e) => handleChange('paymentDate', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>
            <div>
              <label htmlFor="dueDate" className="block text-sm font-medium text-gray-700 mb-2">Due Date</label>
              <input
                id="dueDate"
                type="date"
                value={formData.dueDate}
                onChange={(e) => handleChange('dueDate', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label htmlFor="paidDate" className="block text-sm font-medium text-gray-700 mb-2">Paid Date</label>
              <input
                id="paidDate"
                type="date"
                value={formData.paidDate}
                onChange={(e) => handleChange('paidDate', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="mt-1 text-xs text-gray-500">Actual date paid; leave empty until payment is applied.</p>
            </div>

            <div>
              <label htmlFor="status" className="block text-sm font-medium text-gray-700 mb-2">Status</label>
              <select
                id="status"
                value={formData.status}
                onChange={(e) => handleChange('status', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="pending">Pending</option>
                <option value="sent">Sent</option>
                <option value="paid">Paid</option>
                <option value="overdue">Overdue</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>

            {formData.status === 'cancelled' && (
              <div className="md:col-span-2 rounded-md border border-red-200 bg-red-50 p-4">
                <label htmlFor="cancellationReason" className="block text-sm font-medium text-red-900 mb-2">
                  Cancellation Reason (Storno) *
                </label>
                <div className="grid gap-2 sm:grid-cols-2 mb-2">
                  {['Client did not pay', 'Booking cancelled', 'Duplicate invoice', 'Changed terms / reissued'].map((reason) => (
                    <button
                      key={reason}
                      type="button"
                      onClick={() => handleChange('cancellationReason', reason)}
                      className={`text-left text-xs px-3 py-1.5 rounded border transition-colors ${formData.cancellationReason === reason ? 'border-red-600 bg-red-100 font-semibold text-red-900' : 'border-red-200 bg-white text-red-700 hover:bg-red-50'}`}
                    >
                      {reason}
                    </button>
                  ))}
                </div>
                <input
                  id="cancellationReason"
                  type="text"
                  value={formData.cancellationReason || ''}
                  onChange={(e) => handleChange('cancellationReason', e.target.value)}
                  placeholder="e.g. Client did not pay"
                  className="w-full px-3 py-2 border border-red-300 rounded-md focus:outline-none focus:ring-2 focus:ring-red-500 bg-white text-sm"
                  required
                />
              </div>
            )}

            <div className="flex items-center pt-7">
              <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                <input
                  type="checkbox"
                  checked={formData.isUrgent}
                  onChange={(e) => handleChange('isUrgent', e.target.checked)}
                  className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                Mark as urgent
              </label>
            </div>
            </div>
          </EditorSection>
          <EditorSection number={5} title="Payment instructions">
            <div className="request-fields grid grid-cols-1 gap-5 md:grid-cols-2">
            <div className="md:col-span-2">
              <label htmlFor="note" className="block text-sm font-medium text-gray-700 mb-2">Payment Note</label>
              <textarea
                id="note"
                value={formData.note}
                onChange={(e) => handleChange('note', e.target.value)}
                rows={4}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Additional notes or context"
              />
            </div>

            <div className="md:col-span-2">
              <RevolutPaymentLinkPicker value={formData.revolutPaymentLink} amount={formData.requestedAmount} currency={formData.currency} onChange={value => handleChange('revolutPaymentLink', value)} onMismatchChange={setRevolutLinkMismatch} />
              {formData.revolutPaymentLink && /^https:\/\//i.test(formData.revolutPaymentLink) && <div className="mt-4 flex flex-col items-start gap-3 rounded-lg border border-blue-100 bg-blue-50 p-4 sm:flex-row sm:items-center"><div className="rounded-lg bg-white p-3"><QRCodeSVG value={formData.revolutPaymentLink} size={150} level="M" title="Revolut payment QR code" /></div><div><div className="font-semibold text-gray-900">Revolut QR preview</div><div className="text-sm text-gray-700">{formData.requestedAmount || '0'} {formData.currency}</div><div className="mt-1 text-xs text-gray-500">The QR contains the saved Revolut checkout link.</div></div></div>}
            </div>

            <div className="md:col-span-2">
              <label htmlFor="paymentInstructions" className="block text-sm font-medium text-gray-700 mb-2">Payment Instructions</label>
              <textarea
                id="paymentInstructions"
                value={formData.paymentInstructions}
                onChange={(e) => handleChange('paymentInstructions', e.target.value)}
                rows={3}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Bank details, reference text, or other instructions"
              />
            </div>
            </div>
          </EditorSection>
        </EditorLayout>
      </form>
      <EditorDialog title="Payment request summary" open={reviewOpen} onClose={() => setReviewOpen(false)}>
        <div className="payment-request-editor">
          <div className="booking-editor-summary request-review-details">{summary}</div>
        </div>
      </EditorDialog>
    </EditorPage>
  );
};

export default PaymentRequestForm;
