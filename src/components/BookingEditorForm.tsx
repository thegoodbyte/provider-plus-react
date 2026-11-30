import './BookingEditorForm.css';
import BookingEditorSection from './BookingEditorSection';
import BookingEditorChoices from './BookingEditorChoices';
import {bookingEditorPreview,bookingEditorMoney,bookingEditorDate,bookingEditorShortDate,bookingNights} from './bookingEditorPreview';
import {CalendarDays, CreditCard, ArrowRight, AlertTriangle} from 'lucide-react';
import useBookingHouse from './useBookingHouse';
import AccommodationSelect from './AccommodationSelect';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { authService } from '../services/authService';
import { referralsApi, bookingsApi, ceremoniesApi, clientsApi, paymentRequestsApi, retreatsApi } from '../services/api';
import { roomInventoryApi } from '../services/roomInventoryApi';
import { RetreatClient, Client, Retreat, PaymentRequest, Ceremony } from '../types';
import { BookingType, EventType, EVENT_CONFIGS } from '../constants/eventTypes';
import SearchableClientSelect from './SearchableClientSelect';
import SearchableRetreatSelect from './SearchableRetreatSelect';
import SearchablePaymentRequestSelect from './SearchablePaymentRequestSelect';
import AppleButton from './AppleButton';
import LoadingSpinner from './LoadingSpinner';
import { bookingPriceFromPaymentRequest, bookingPriceLinesForClient } from './bookingPaymentRequestPricing';
import { parseCalendarDate } from '../utils/dateFormat';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { useToast } from '../hooks/useToast';
import Toast from './Toast';

type BookingFormData = {
  paymentPlanEnabled?: boolean;
  referralAttribution: 'inherit' | 'self' | 'direct' | 'self_identified' | 'declined' | 'unknown' | 'influenced';
  referralPartnerId: string;
  referralEvidence: string;

  clientId: string;
  retreatId: string;
  paymentRequestId: string;
  totalAmount: number;
  amountPaid: number;
  currency: 'EUR' | 'USD' | 'CZK' | 'PLN' | 'GBP';
  status: 'pending' | 'confirmed' | 'conditional' | 'checked-in' | 'checked-out' | 'cancelled';
  bookingNumber: string;
  bookingType: BookingType;
  ceremonyId: string;
  ceremonyNumber: string;
  checkInDate: string;
  checkOutDate: string;
  contractGateOverride: 'inherit' | 'required' | 'disabled';
  accommodationKey?: string;
  roomType: 'shared' | 'private' | 'private_ensuite' | 'unspecified';
  roomNumber: string;
  roomAdjustmentType: 'none' | 'discount' | 'surcharge';
  roomAdjustmentAmount: number;
};

const bookingStatusValues = ['pending', 'confirmed', 'conditional', 'checked-in', 'checked-out', 'cancelled'] as const;
type BookingStatus = typeof bookingStatusValues[number];

const normalizeBookingStatus = (status?: string | null): BookingStatus => {
  const normalized = status === 'checked_in' ? 'checked-in' : status === 'checked_out' ? 'checked-out' : status;
  return bookingStatusValues.includes(normalized as BookingStatus) ? normalized as BookingStatus : 'pending';
};

const formatDate = (value?: string | Date | null) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString();
};

// PPVC-845: a booking's event-type options (full retreat, booster, Bwiti
// Learning Weekend, workshop) aren't interchangeable retreat records -- a
// Learning Weekend booking offering every 7-day retreat to choose from (and
// vice versa) is what the ticket flagged. Booster keeps every event type that
// actually has ceremonies to pick from, since a booster guest can attach to
// either a dedicated Booster event or a single ceremony inside a full retreat.
const EVENT_TYPES_FOR_BOOKING_TYPE: Record<BookingType, EventType[]> = {
  [BookingType.FULL_RETREAT]: [EventType.REGULAR],
  [BookingType.BOOSTER]: Object.values(EventType).filter((type) => EVENT_CONFIGS[type].hasCeremonies),
  [BookingType.LEARNING_WEEKEND]: [EventType.LEARNING_WEEKEND],
  [BookingType.WORKSHOP]: [EventType.WORKSHOP],
};

export const retreatsForBookingType = (retreats: Retreat[], bookingType: BookingType) => {
  const allowed = EVENT_TYPES_FOR_BOOKING_TYPE[bookingType] || [EventType.REGULAR];
  return retreats.filter((retreat) => allowed.includes(retreat.type || EventType.REGULAR));
};

interface BookingEditorFormProps {
  mode: 'create' | 'edit';
  bookingId?: string;
  initialBooking?: RetreatClient | null;
  initialRetreats?: Retreat[];
  initialBookingData?: Partial<BookingFormData>;
  lockedClientId?: string;
  deferPaymentLinking?: boolean;
  onCancel: () => void;
  onSaved: (booking?: any) => void;
  submitLabel?: string;
  showBackButton?: boolean;
  presentation?: 'compact'|'page';
  onSavingChange?: (saving:boolean)=>void;
}

const emptyForm = (): BookingFormData => ({
  referralAttribution: 'inherit', referralPartnerId: '', referralEvidence: '',

  clientId: '',
  retreatId: '',
  paymentRequestId: '',
  totalAmount: 0,
  amountPaid: 0,
  currency: 'EUR',
  status: 'pending',
  bookingNumber: '',
  bookingType: BookingType.FULL_RETREAT,
  ceremonyId: '',
  ceremonyNumber: '',
  checkInDate: '',
  checkOutDate: '',
  contractGateOverride: 'inherit',
  roomType: 'unspecified',
  roomNumber: '',
  roomAdjustmentType: 'none',
  roomAdjustmentAmount: 0,
});

const toDateTimeInput = (value?: string | Date | null) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
};

const retreatDatePart = (value?: string | Date) => {
  if (!value) return '';
  if (typeof value === 'string') {
    const match = value.match(/^(\d{4}-\d{2}-\d{2})/);
    if (match) return match[1];
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
};

// A booster guest arrives the evening before the ceremony they're attending
// and departs the day of the ceremony itself. Ceremony dates are stored as
// UTC-midnight calendar days, so parseCalendarDate() is used (rather than a
// raw `new Date(...)`) to avoid landing on the previous calendar day for a
// caller in a timezone behind UTC.
export const ceremonyBookingDateTimes = (ceremony?: Pick<Ceremony, 'date'>) => {
  const ceremonyDate = parseCalendarDate(ceremony?.date);
  if (!ceremonyDate) return {};
  const arrival = new Date(ceremonyDate);
  arrival.setDate(arrival.getDate() - 1);
  return {
    checkInDate: toDateTimeInput(arrival),
    checkOutDate: toDateTimeInput(ceremonyDate),
  };
};

export const retreatBookingDateTimes = (retreat?: Retreat) => {
  const startDate = retreatDatePart(retreat?.startDate || retreat?.dates?.startDate);
  const endDate = retreatDatePart(retreat?.endDate || retreat?.dates?.endDate);
  const startTime = retreat?.startTime || retreat?.dates?.startTime || '';
  const endTime = retreat?.endTime || retreat?.dates?.endTime || '';
  return {
    checkInDate: startDate ? `${startDate}T${startTime || '00:00'}` : '',
    checkOutDate: endDate ? `${endDate}T${endTime || '00:00'}` : '',
  };
};

const BookingEditorForm: React.FC<BookingEditorFormProps> = ({
  mode,
  bookingId,
  initialBooking,
  initialRetreats,
  initialBookingData,
  lockedClientId,
  deferPaymentLinking,
  onCancel,
  onSaved,
  submitLabel,
  showBackButton = false,
  presentation = 'compact',
  onSavingChange,
}) => {
  const { toast, showError, dismiss: dismissToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const savingInFlight = useRef(false);
  useEffect(()=>onSavingChange?.(saving),[saving,onSavingChange]);
  const [changeClient,setChangeClient]=useState(false),[changeRetreat,setChangeRetreat]=useState(false),[changeRequest,setChangeRequest]=useState(false),[changeDates,setChangeDates]=useState(false);
  const pageLayout=presentation==='page';
  const [referralPartners, setReferralPartners] = useState<import('../types').Referral[]>([]);
  useEffect(() => { if (authService.getUser()?.role === 'admin') referralsApi.getAll().then(response => setReferralPartners(response.data)).catch(() => showError('Unable to load referral partners.')); }, []);
  const [clients, setClients] = useState<Client[]>([]);
  const [retreats, setRetreats] = useState<Retreat[]>(initialRetreats || []);
  const [ceremonies, setCeremonies] = useState<Ceremony[]>([]);
  const [booking, setBooking] = useState<RetreatClient | null>(initialBooking || null);
  const [formData, setFormData] = useState<BookingFormData>(emptyForm());
  const initializedCreateSeed = useRef<string | null>(null);
  const [bookingNumberError, setBookingNumberError] = useState('');
  const [selectedRequest, setSelectedRequest] = useState<PaymentRequest | undefined>();
  const [cancellationReason, setCancellationReason] = useState('');
  const [depositTreatment, setDepositTreatment] = useState<'no_refund' | 'partial_refund' | 'full_refund' | 'credit_transfer'>('no_refund');
  const [cancellationNotes, setCancellationNotes] = useState('');
  useEffect(() => {
    if (mode !== 'create' || !formData.clientId) return;
    let active = true;
    roomInventoryApi.preference(formData.clientId).then(({data}) => {
      if (active && data?.option?.active && ['shared','private'].includes(data.option.occupancy)) setFormData(prev => prev.clientId === formData.clientId && !prev.accommodationKey && prev.roomType === 'unspecified' ? {...prev,accommodationKey:data.option.key,roomType:data.option.legacyRoomType as BookingFormData['roomType']} : prev);
    }).catch(() => { /* Required explicit choice remains available. */ });
    return () => { active = false; };
  }, [mode, formData.clientId]);
  const [roomAvailability, setRoomAvailability] = useState<{ availableToSell: number; freeBeds: number } | null>(null);

  useEffect(() => {
    let active = true;
    loadData(() => active);
    return () => { active = false; };
  }, [bookingId, initialBooking, initialBookingData, initialRetreats, mode]);

  // PPVC-712: the booking editor previously had no visibility into which
  // beds are actually free -- an admin picked shared/private/a bedroom
  // blind, disconnected from the real room-inventory data the Rooms tab
  // already tracks. Show a quick summary here instead of duplicating
  // that whole tab's UI.
  useEffect(() => {
    if (!formData.retreatId) { setRoomAvailability(null); return; }
    let live = true;
    roomInventoryApi.view(formData.retreatId)
      .then((response: any) => {
        if (!live) return;
        const data = response.data;
        setRoomAvailability({
          availableToSell: Number(data?.availableToSell || 0),
          freeBeds: (data?.rooms || []).reduce((sum: number, room: any) => sum + Number(room.freeBeds || 0), 0),
        });
      })
      .catch(() => { if (live) setRoomAvailability(null); });
    return () => { live = false; };
  }, [formData.retreatId]);

  const loadData = async (isActive: () => boolean) => {
    try {
      setLoading(true);
      const [clientsResponse, retreatsResponse, nextNumberResponse] = await Promise.all([
        clientsApi.getBookingOptions(),
        initialRetreats?.length ? Promise.resolve({ data: initialRetreats }) : retreatsApi.getAll(),
        mode === 'create'
          ? bookingsApi.getNextBookingNumber().catch((error) => {
              console.error('Error loading next booking number:', error);
              return { data: undefined };
            })
          : Promise.resolve({ data: undefined }),
      ]);
      // Route changes and StrictMode can overlap initialization requests. An
      // older response must not reset the current agreement or staff edits.
      if (!isActive()) return;
      setClients(clientsResponse.data || []);
      setRetreats(retreatsResponse.data || []);

      let currentBooking = initialBooking || null;
      if (mode === 'edit' && bookingId && !currentBooking) {
        const response = await bookingsApi.getOne(bookingId);
        currentBooking = response.data || null;
      }
      if (!isActive()) return;
      setBooking(currentBooking);
      setCancellationReason(currentBooking?.cancellationReason || '');
      setDepositTreatment(currentBooking?.cancellationDepositTreatment || 'no_refund');
      setCancellationNotes(currentBooking?.cancellationNotes || '');

      if (currentBooking) {
        initializedCreateSeed.current = null;
        setFormData({
          referralAttribution: (currentBooking.referralAttribution || 'inherit') as BookingFormData['referralAttribution'],
          referralPartnerId: currentBooking.referralPartnerId || '',
          referralEvidence: currentBooking.referralEvidence || '',
          clientId: typeof currentBooking.clientId === 'string' ? currentBooking.clientId : (currentBooking.clientId as any)?._id || '',
          retreatId: typeof currentBooking.retreatId === 'string' ? currentBooking.retreatId : (currentBooking.retreatId as any)?._id || '',
          paymentRequestId: typeof currentBooking.paymentRequestId === 'string' ? currentBooking.paymentRequestId : (currentBooking.paymentRequestId as any)?._id || '',
          totalAmount: Number(currentBooking.totalAmount || 0),
          amountPaid: Number(currentBooking.amountPaid || 0),
          currency: (currentBooking.currency || 'EUR') as BookingFormData['currency'],
          status: normalizeBookingStatus(currentBooking.status),
          bookingNumber: currentBooking.bookingNumber?.toString() || '',
          bookingType: currentBooking.bookingType || BookingType.FULL_RETREAT,
          ceremonyId: typeof currentBooking.ceremonyId === 'string' ? currentBooking.ceremonyId : currentBooking.ceremonyId?._id || '',
          ceremonyNumber: currentBooking.ceremonyNumber?.toString() || '',
          checkInDate: toDateTimeInput(currentBooking.checkInDate),
          checkOutDate: toDateTimeInput(currentBooking.checkOutDate),
          contractGateOverride: currentBooking.contractGateOverride === true
            ? 'required'
            : currentBooking.contractGateOverride === false ? 'disabled' : 'inherit',
          accommodationKey: currentBooking.accommodationKey ?? (currentBooking.roomType === 'unspecified' ? '' : currentBooking.roomType),
          roomType: currentBooking.roomType || 'unspecified',
          roomNumber: currentBooking.roomNumber || '',
          roomAdjustmentType: currentBooking.roomAdjustmentType || 'none',
          roomAdjustmentAmount: Number(currentBooking.roomAdjustmentAmount || 0),
        });
      } else {
        const initial = { ...emptyForm(), ...Object.fromEntries(Object.entries(initialBookingData || {}).filter(([,value]) => value !== undefined)) } as BookingFormData;
        const schedule = initial.bookingType === BookingType.BOOSTER
          ? {checkInDate:'',checkOutDate:''} : retreatBookingDateTimes((retreatsResponse.data || []).find((retreat: Retreat) => retreat._id === initial.retreatId));
        const seed = JSON.stringify(initial);
        const sameContext = initializedCreateSeed.current === seed;
        initializedCreateSeed.current = seed;
        // Equivalent prop references can refresh while a staff member edits.
        // Preserve their agreement; a real client/request/prefill change gets a new seed.
        setFormData(prev => sameContext ? {
          ...prev,
          checkInDate: prev.checkInDate || schedule.checkInDate || '',
          checkOutDate: prev.checkOutDate || schedule.checkOutDate || '',
        } : {
          ...initial,
          checkInDate: initial.checkInDate || schedule.checkInDate || '',
          checkOutDate: initial.checkOutDate || schedule.checkOutDate || '',
          bookingNumber: nextNumberResponse.data ? String(nextNumberResponse.data) : '',
        });
      }
    } catch (error) {
      if (!isActive()) return;
      console.error('Error loading booking editor data:', error);
      setClients([]);
      setRetreats([]);
    } finally {
      if (isActive()) setLoading(false);
    }
  };

  useEffect(() => {
    if (!formData.retreatId) {
      setCeremonies([]);
      return;
    }
    let active = true;
    const retreatId = formData.retreatId;
    ceremoniesApi.getByRetreat(retreatId)
      .then((response) => {
        if (!active) return;
        const rows = (response.data || []).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        setCeremonies(rows);
        if (mode === 'create') setFormData(prev => {
          if (prev.retreatId !== retreatId || prev.bookingType !== BookingType.BOOSTER) return prev;
          const ceremony = prev.ceremonyId ? rows.find(row => row._id === prev.ceremonyId) : rows[Number(prev.ceremonyNumber) - 1];
          const dates = ceremonyBookingDateTimes(ceremony);
          return { ...prev, ceremonyId: prev.ceremonyId || ceremony?._id || '', ceremonyNumber: prev.ceremonyNumber || (ceremony ? String(rows.indexOf(ceremony) + 1) : ''), checkInDate: prev.checkInDate || dates.checkInDate || '', checkOutDate: prev.checkOutDate || dates.checkOutDate || '' };
        });
      })
      .catch((error) => {
        if (!active) return;
        console.error('Error loading retreat ceremonies:', error);
        setCeremonies([]);
      });
    return () => { active = false; };
  }, [formData.retreatId, mode]);

  useEffect(() => {
    // Initialization can rerun with the same linked request. Wait until its
    // client/context is committed, then fill only its still-empty agreement.
    if (loading) return;
    if (!formData.paymentRequestId) {
      setSelectedRequest(undefined);
      return;
    }
    let active = true;
    const requestedId = formData.paymentRequestId;
    paymentRequestsApi.getOne(requestedId)
      .then(response => {
        if (!active) return;
        const request = response.data;
        setSelectedRequest(request);

      })
      .catch(() => { if (active) setSelectedRequest(undefined); });
    return () => { active = false; };
  }, [loading, formData.paymentRequestId, mode]);

  // Initialization can refresh dates after the request has already loaded.
  // Reconcile its agreement with the current empty form, rather than relying
  // on the request's fetch callback running again. Staff choices and sibling
  // clients remain authoritative.
  useEffect(() => {
    const request = selectedRequest;
    if (mode !== 'create' || !request || formData.accommodationKey || formData.roomType !== 'unspecified') return;
    const requestId = request._id;
    const requestClient = request.clientId as string | { _id?: string } | undefined;
    const clientId = typeof requestClient === 'object' ? requestClient?._id : requestClient;
    const roomType = request.roomType || request.accommodationKey;
    if (requestId !== formData.paymentRequestId || !clientId || clientId !== formData.clientId || !['shared', 'private', 'private_ensuite'].includes(roomType || '')) return;
    setFormData(prev => prev.paymentRequestId === requestId && prev.clientId === clientId && !prev.accommodationKey && prev.roomType === 'unspecified'
      ? { ...prev, accommodationKey: request.accommodationKey || roomType!, roomType: roomType as BookingFormData['roomType'] } : prev);
  }, [mode, selectedRequest, formData.paymentRequestId, formData.clientId, formData.accommodationKey, formData.roomType]);

  const resolveId = (value: any) => {
    if (!value) return '';
    if (typeof value === 'string') return value;
    return value._id || '';
  };

  const handlePaymentRequestSelect = (paymentRequestId: string, paymentRequest?: PaymentRequest) => {
    if (deferPaymentLinking) return;
    const paymentRetreatId = paymentRequest?.retreatId ? resolveId(paymentRequest.retreatId) : '';
    const retreatDefaults = retreatBookingDateTimes(retreats.find((retreat) => retreat._id === paymentRetreatId));
    setSelectedRequest(paymentRequest);
    setFormData((prev) => {
      if (mode === 'edit') return { ...prev, paymentRequestId };
      const selectedClientId = prev.clientId || (paymentRequest?.clientId ? resolveId(paymentRequest.clientId) : '');
      return {
        ...prev,
        paymentRequestId,
        clientId: selectedClientId,
        retreatId: paymentRetreatId || prev.retreatId,
        checkInDate: paymentRetreatId && paymentRetreatId !== prev.retreatId ? retreatDefaults.checkInDate : prev.checkInDate || retreatDefaults.checkInDate,
        checkOutDate: paymentRetreatId && paymentRetreatId !== prev.retreatId ? retreatDefaults.checkOutDate : prev.checkOutDate || retreatDefaults.checkOutDate,
        totalAmount: bookingPriceFromPaymentRequest(paymentRequest, selectedClientId) ?? prev.totalAmount,
        amountPaid: prev.amountPaid,
        currency: paymentRequest?.currency ? paymentRequest.currency : prev.currency,
        bookingType: paymentRequest?.bookingType || prev.bookingType,
        ceremonyId: paymentRequest?.bookingType === BookingType.BOOSTER
          ? resolveId(paymentRequest.ceremonyId)
          : prev.ceremonyId,
        ceremonyNumber: paymentRequest?.bookingType === BookingType.BOOSTER
          ? String(paymentRequest.ceremonyNumber || '')
          : prev.ceremonyNumber,
        accommodationKey: paymentRequest?.accommodationKey ?? (paymentRequest?.roomType && paymentRequest.roomType !== 'unspecified' ? paymentRequest.roomType : prev.accommodationKey),
        roomType: paymentRequest?.roomType || prev.roomType,
        roomAdjustmentType: paymentRequest?.roomAdjustmentType || prev.roomAdjustmentType,
        roomAdjustmentAmount: paymentRequest?.roomAdjustmentAmount ?? prev.roomAdjustmentAmount,
      };
    });
  };

  const handleClientSelect = (clientId: string) => {
    if (lockedClientId && clientId !== lockedClientId) return;
    setFormData((prev) => ({
      ...prev,
      clientId,
      paymentRequestId: clientId === prev.clientId ? prev.paymentRequestId : '',
    }));
  };

  const handleRetreatSelect = (retreatId: string) => {
    const selectedRetreat = retreats.find((retreat) => retreat._id === retreatId);
    const defaults = retreatBookingDateTimes(selectedRetreat);
    setFormData((prev) => ({
      ...prev,
      retreatId,
      checkInDate: retreatId === prev.retreatId ? prev.checkInDate : defaults.checkInDate,
      checkOutDate: retreatId === prev.retreatId ? prev.checkOutDate : defaults.checkOutDate,
    }));
  };

  const handleBookingTypeChange = (value: BookingFormData['bookingType']) => {
                  const nextBookingType = value as BookingFormData['bookingType'];
                  const retreatStillValid = mode !== 'create' || retreatsForBookingType(retreats, nextBookingType)
                    .some((retreat) => retreat._id === formData.retreatId);
                  setFormData((prev) => ({
                    ...prev,
                    bookingType: nextBookingType,
                    ceremonyId: nextBookingType === BookingType.BOOSTER ? prev.ceremonyId : '',
                    ceremonyNumber: nextBookingType === BookingType.BOOSTER ? prev.ceremonyNumber : '',
                    retreatId: retreatStillValid ? prev.retreatId : '',
                    checkInDate: retreatStillValid ? prev.checkInDate : '',
                    checkOutDate: retreatStillValid ? prev.checkOutDate : '',
                  }));
  };

  const validateBookingNumber = async (value: string) => {
    if (!value.trim()) {
      setBookingNumberError('');
      return true;
    }
    const numericBookingNumber = parseInt(value, 10);
    if (Number.isNaN(numericBookingNumber)) {
      setBookingNumberError('Booking number must be a valid number');
      return false;
    }
    try {
      const availability = await bookingsApi.isBookingNumberAvailable(numericBookingNumber, bookingId);
      if (!availability.data?.available) {
        setBookingNumberError(`Booking number ${numericBookingNumber} is already in use`);
        return false;
      }
      setBookingNumberError('');
      return true;
    } catch (error) {
      console.error('Error validating booking number:', error);
      setBookingNumberError('Unable to validate booking number');
      return false;
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bookingNumberError || savingInFlight.current) return;
    savingInFlight.current = true;
    try {
      setSaving(true);
      const bookingNumberValue = formData.bookingNumber.trim();
      const bookingNumber = bookingNumberValue ? Number(bookingNumberValue) : undefined;
      if (lockedClientId && formData.clientId !== lockedClientId) throw new Error('The booking client changed. Reopen the booking form.');
      if (mode === 'create' && formData.paymentRequestId && !(Number(formData.totalAmount) > 0)) { showError('Enter the full agreed booking price. A payment request may only cover a deposit.'); return; }
      const payload = {
        ...(formData.paymentPlanEnabled === false ? { paymentPlanEnabled: false } : {}),
        ...(authService.getUser()?.role === 'admin' ? { referralAttribution: formData.referralAttribution, referralPartnerId: ['direct', 'influenced'].includes(formData.referralAttribution) ? formData.referralPartnerId : null, referralEvidence: formData.referralEvidence } : {}),

        clientId: formData.clientId,
        retreatId: formData.retreatId,
        paymentRequestId: deferPaymentLinking ? undefined : formData.paymentRequestId || (mode === 'edit' ? null : undefined),
        totalAmount: Number(formData.totalAmount || 0),
        currency: formData.currency,
        status: formData.status,
        bookingNumber: Number.isFinite(bookingNumber) ? bookingNumber : undefined,
        bookingType: formData.bookingType,
        ceremonyId: formData.bookingType === BookingType.BOOSTER ? (formData.ceremonyId || undefined) : undefined,
        ceremonyNumber: formData.bookingType === BookingType.BOOSTER ? Number(formData.ceremonyNumber) : undefined,
        registrationDate: booking?.registrationDate || new Date().toISOString(),
        checkInDate: formData.checkInDate ? new Date(formData.checkInDate).toISOString() : undefined,
        checkOutDate: formData.checkOutDate ? new Date(formData.checkOutDate).toISOString() : undefined,
        roomAssignment: (booking as any)?.roomAssignment || '',
        specialRequests: (booking as any)?.specialRequests || '',
        notes: (booking as any)?.notes || '',
        contractGateOverride: formData.contractGateOverride === 'inherit'
          ? null
          : formData.contractGateOverride === 'required',
        accommodationKey: formData.accommodationKey,
        roomType: formData.roomType,
        roomNumber: formData.roomNumber,
        roomAdjustmentType: formData.roomAdjustmentType,
        roomAdjustmentAmount: Number(formData.roomAdjustmentAmount || 0),
      };

      if (payload.bookingNumber != null) {
        const valid = await validateBookingNumber(String(payload.bookingNumber));
        if (!valid) return;
      }
      if (formData.bookingType === BookingType.BOOSTER && !formData.ceremonyNumber) {
        showError('Please select the ceremony this booster guest will attend.');
        return;
      }
      if (formData.bookingType === BookingType.BOOSTER && formData.ceremonyNumber && !formData.ceremonyId) {
        showError(`Ceremony ${formData.ceremonyNumber} does not have a ceremony record yet for this retreat. Add it on the Ceremonies tab before booking a booster guest for it.`);
        return;
      }
      if (!['shared', 'private', 'private_ensuite'].includes(formData.roomType)) { showError('Choose a Shared or Private room type before saving.'); return; }
      if (formData.checkInDate && formData.checkOutDate && new Date(formData.checkOutDate) <= new Date(formData.checkInDate)) {
        showError('Check-out must be after check-in.');
        return;
      }

      if (mode === 'edit' && bookingId) {
        if (formData.status === 'cancelled' && booking?.status !== 'cancelled') {
          if (!cancellationReason.trim()) {
            showError('Please enter a cancellation reason.');
            return;
          }
          const { status: _status, ...bookingChanges } = payload;
          await bookingsApi.update(bookingId, bookingChanges as any);
          const depositTreatmentMap = {
            no_refund: 'retained',
            partial_refund: 'partially_refunded',
            full_refund: 'refund_pending',
            credit_transfer: 'credited',
          } as const;
          await bookingsApi.cancelBooking(bookingId, {
            cancellationDate: new Date().toISOString(),
            cancellationReason: cancellationReason.trim(),
            cancellationDepositTreatment: depositTreatmentMap[depositTreatment],
            cancellationNotes: cancellationNotes.trim() || undefined,
          });
        } else {
          await bookingsApi.update(bookingId, payload as any);
        }
      } else {
        const created = await bookingsApi.create(payload as any);
        onSaved(created.data);
        return;
      }

      onSaved();
    } catch (error) {
      console.error('Error saving booking:', error);
      showError(apiErrorMessage(error, `Error ${mode === 'edit' ? 'updating' : 'creating'} booking.`));
    } finally {
      savingInFlight.current = false;
      setSaving(false);
    }
  };

  const selectedPaymentRequest = useMemo(() => formData.paymentRequestId, [formData.paymentRequestId]);
  const selectedPriceLines = useMemo(
    () => bookingPriceLinesForClient(selectedRequest, formData.clientId),
    [selectedRequest, formData.clientId],
  );
  const selectedRetreat = retreats.find((retreat) => retreat._id === formData.retreatId);
  const retreatOptionsForBookingType = useMemo(
    () => retreatsForBookingType(retreats, formData.bookingType),
    [retreats, formData.bookingType],
  );
  const retreatFieldLabel = formData.bookingType === BookingType.LEARNING_WEEKEND
    ? EVENT_CONFIGS[EventType.LEARNING_WEEKEND].label
    : formData.bookingType === BookingType.WORKSHOP
      ? EVENT_CONFIGS[EventType.WORKSHOP].label
      : 'Retreat';
  const { house: selectedHouse, loading: bedroomsLoading, error: bedroomsError, retry: retryBedrooms } = useBookingHouse(selectedRetreat);
  const houseBedrooms = (selectedHouse && Array.isArray(selectedHouse.bedrooms) ? selectedHouse.bedrooms : []).filter(room => room.active !== false && room.name?.trim());
  const roomContext = useRef({ bookingId, retreatId: '' });
  useEffect(() => {
    const previous = roomContext.current;
    if (previous.bookingId === bookingId && previous.retreatId && previous.retreatId !== formData.retreatId) {
      setFormData(current => ({ ...current, roomNumber: '' }));
    }
    roomContext.current = { bookingId, retreatId: formData.retreatId };
  }, [bookingId, formData.retreatId]);
  const unavailableRoom = Boolean(formData.roomNumber && selectedHouse && !houseBedrooms.some(room => room.name === formData.roomNumber));
  const sharedRoomWarning = formData.roomType === 'shared' && selectedHouse?.allowsRoomSharing === false;

  const selectedClient=clients.find(client=>client._id===formData.clientId) || (typeof booking?.clientId==='object' ? booking.clientId as Client : undefined);
  const clientName=selectedClient?[selectedClient.firstName,selectedClient.lastName].filter(Boolean).join(' '):'';
  const clientInitials=selectedClient?[selectedClient.firstName,selectedClient.lastName].filter(Boolean).map(part=>part!.charAt(0)).join('').slice(0,2):'';
  const retreatName=selectedRetreat?[selectedRetreat.retreatCode || selectedRetreat.code || selectedRetreat.name,selectedRetreat.location].filter(Boolean).join(' · '):'Select retreat';
  const retreatDateLabel=selectedRetreat?[bookingEditorShortDate(retreatDatePart(selectedRetreat.startDate || selectedRetreat.dates?.startDate)),bookingEditorShortDate(retreatDatePart(selectedRetreat.endDate || selectedRetreat.dates?.endDate))].join(' – '):'';
  const preview=bookingEditorPreview(mode,booking,formData.totalAmount,formData.currency);
  const nights=bookingNights(formData.checkInDate,formData.checkOutDate);
  const balanceLabel=preview.overpayment && preview.overpayment>0?'Overpaid':'Balance due';
  const balanceText=preview.known?bookingEditorMoney(preview.overpayment || preview.balance || 0,formData.currency):'Recalculate on save';
  const typeLabel=({[BookingType.FULL_RETREAT]:'Full 7-day retreat',[BookingType.BOOSTER]:'Booster',[BookingType.LEARNING_WEEKEND]:'Bwiti Learning Weekend',[BookingType.WORKSHOP]:'Workshop'})[formData.bookingType];
  const roomLabel=formData.roomType==='unspecified'?'Choose accommodation':formData.roomType==='shared'?'Shared room':formData.roomType==='private_ensuite'?'Private ensuite':'Private room';

  const referralFields = <>
{authService.getUser()?.role === 'admin' && <fieldset className="rounded-xl border border-gray-200 p-4 space-y-3">
          <legend className="font-semibold">Booking referral and influence</legend>
          <p className="text-sm text-gray-600">Automatic: inherit the client referral only for their first non-cancelled booking. Repeat bookings default to self-referred. Explicit credit applies only to this booking; the partner's repeat-booking rule still applies.</p>
          <label className="block">Attribution<select className="block w-full rounded border p-2" value={formData.referralAttribution} onChange={e => setFormData(prev => ({ ...prev, referralAttribution: e.target.value as BookingFormData['referralAttribution'], referralPartnerId: '' }))}>
            <option value="inherit">Automatic — first booking inherits client referral</option><option value="self">Self-referred — no partner credit</option><option value="direct">L1 — direct referral</option><option value="influenced">L2 — influenced by a partner</option>
          </select></label>
          {['direct', 'influenced'].includes(formData.referralAttribution) && <>
            <label className="block">Credited partner<select required className="block w-full rounded border p-2" value={formData.referralPartnerId} onChange={e => setFormData(prev => ({ ...prev, referralPartnerId: e.target.value }))}><option value="">Select partner</option>{referralPartners.map(partner => <option key={partner._id} value={partner._id}>{partner.name}</option>)}</select></label>
            <label className="block">Confirmation / evidence<textarea required className="block w-full rounded border p-2" value={formData.referralEvidence} onChange={e => setFormData(prev => ({ ...prev, referralEvidence: e.target.value }))} placeholder="Client confirmed watching AD videos; confirmed on date…" /></label>
          </>}
          {(booking?.referralAttributionHistory || []).length > 0 && <details><summary>Attribution history</summary>{booking!.referralAttributionHistory!.map((entry, i) => <p className="text-sm" key={i}>{new Date(entry.at).toLocaleString()} · {entry.actor} · {entry.from.type} → {entry.to.type} · {entry.evidence}</p>)}</details>}
        </fieldset>}
</>;
  const numbersFields = <>
<div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Booking number</label>
            <input
              aria-label="Booking number" type="number"
              min={1001}
              step={1}
              value={formData.bookingNumber}
              onChange={(e) => {
                const value = e.target.value;
                setFormData({ ...formData, bookingNumber: value });
                void validateBookingNumber(value);
              }}
              className={`w-full rounded-md border px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 ${bookingNumberError ? 'border-red-500' : 'border-gray-300'}`}
              placeholder="Optional"
            />
            {bookingNumberError && <p className="mt-1 text-sm text-red-600">{bookingNumberError}</p>}
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Booking dates</label>
            <div className="rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600 max-sm:rounded-none max-sm:border-x-0 max-sm:px-0 max-sm:py-2">
              <div>Registration: {formatDate(booking?.registrationDate)}</div>
              <div>Check-in: {formatDate(booking?.checkInDate)}</div>
              <div>Check-out: {formatDate(booking?.checkOutDate)}</div>
            </div>
          </div>
        </div>
</>;
  const typeFields = <>
<div className="rounded-lg border border-blue-100 bg-blue-50 p-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              {!pageLayout&&<label className="mb-1 block text-sm font-medium text-gray-700">Booking type</label>}
{pageLayout ? <BookingEditorChoices collapseAfter={2} label="Booking type" value={formData.bookingType} options={[
 {value:BookingType.FULL_RETREAT,label:'Full 7-day retreat',description:'Whole stay, all ceremonies'},
 {value:BookingType.BOOSTER,label:'Booster',description:'Joins only the ceremony they pick'},
 {value:BookingType.LEARNING_WEEKEND,label:'Bwiti Learning Weekend'},
 {value:BookingType.WORKSHOP,label:'Workshop'}]} onChange={value=>handleBookingTypeChange(value as BookingFormData['bookingType'])}/> : (              <select
                value={formData.bookingType}
                onChange={e=>handleBookingTypeChange(e.target.value as BookingFormData['bookingType'])}
                className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value={BookingType.FULL_RETREAT}>Full 7-day retreat</option>
                <option value={BookingType.BOOSTER}>Booster within this retreat</option>
                <option value={BookingType.LEARNING_WEEKEND}>Bwiti Learning Weekend</option>
                <option value={BookingType.WORKSHOP}>Workshop</option>
              </select>)}
            </div>
            {formData.bookingType === BookingType.BOOSTER && (
              <div>
                <label className="mb-1 block text-sm font-medium text-gray-700">Ceremony attending *</label>
                <select
                  aria-label="Ceremony attending"
                  value={formData.ceremonyNumber}
                  onChange={(e) => {
                    const position = Number(e.target.value);
                    const selectedCeremony = ceremonies[position - 1];
                    setFormData((prev) => ({
                      ...prev,
                      ceremonyNumber: e.target.value,
                      ceremonyId: selectedCeremony?._id || '',
                      ...ceremonyBookingDateTimes(selectedCeremony),
                    }));
                  }}
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                >
                  <option value="">Select ceremony...</option>
                  {Array.from({ length: retreats.find((item) => item._id === formData.retreatId)?.ceremonyCount || 2 }, (_, index) => (
                    <option key={index + 1} value={index + 1}>
                      Ceremony {index + 1}{ceremonies[index]?.date ? ` — ${new Date(ceremonies[index].date).toLocaleDateString()}` : ''}
                    </option>
                  ))}
                </select>
                {!ceremonies.length && formData.retreatId && (
                  <p className="mt-1 text-xs text-amber-700">Add ceremonies to this retreat before making a booster booking.</p>
                )}
                {Boolean(ceremonies.length) && formData.ceremonyNumber && !formData.ceremonyId && (
                  <p className="mt-1 text-xs text-amber-700">Ceremony {formData.ceremonyNumber} doesn't have a ceremony record for this retreat yet — add it on the Ceremonies tab first.</p>
                )}
              </div>
            )}
          </div>
          {(!pageLayout || formData.bookingType===BookingType.BOOSTER)&&<p className="mt-2 text-xs text-blue-700">
            Booster guests remain part of this retreat, but appear only in their selected ceremony.
          </p>}
        </div>
</>;
  const contractFields = <>
<div className="rounded-lg border border-indigo-100 bg-indigo-50 p-4">
          <label className="mb-1 block text-sm font-semibold text-gray-800">IbogaReady contract access</label>
          <select
            value={formData.contractGateOverride}
            onChange={(event) => setFormData((previous) => ({
              ...previous,
              contractGateOverride: event.target.value as BookingFormData['contractGateOverride'],
            }))}
            className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 md:max-w-md"
          >
            <option value="inherit">Use global setting</option>
            <option value="required">Require signed contract</option>
            <option value="disabled">Allow access without signed contract</option>
          </select>
          <p className="mt-2 text-xs text-indigo-800">
            This booking-level choice overrides the global setting in Communications → Settings.
          </p>
        </div>
</>;
  const roomsFields = <>
<section className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <h3 className="font-semibold text-slate-900">Room and accommodation</h3>
          <p className="mt-1 text-xs text-slate-600">Choose the accommodation agreed for this booking. Shared or Private is required. A known payment request or screening choice is copied when available; no room is reserved by this choice.</p>
          {roomAvailability && <p className={pageLayout && roomAvailability.availableToSell<=0 && selectedRetreat?.houseId ? "booking-capacity" : "mt-1 text-xs font-medium text-slate-700"}>{pageLayout && roomAvailability.availableToSell<=0 && selectedRetreat?.houseId && <><AlertTriangle aria-hidden="true"/>This retreat is full: </>}{roomAvailability.availableToSell} place{roomAvailability.availableToSell === 1 ? '' : 's'} available to sell · {roomAvailability.freeBeds} free bed{roomAvailability.freeBeds === 1 ? '' : 's'} in this retreat's house. {pageLayout && selectedRetreat && <a href={`${['admin','medical','staff','user'].includes(window.location.pathname.split('/')[1]) ? '/'+window.location.pathname.split('/')[1] : ''}/retreats/${selectedRetreat._id}/rooms`}>See rooms</a>}</p>}
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <AccommodationSelect cards={pageLayout} required clientId={formData.clientId} value={pageLayout ? formData.accommodationKey || '' : formData.accommodationKey} onChange={(key, legacy) => setFormData(prev => ({ ...prev, accommodationKey: key, roomType: legacy as BookingFormData['roomType'] }))} />
            <label className="text-sm font-medium text-gray-700">Bedroom
              <select disabled={!formData.retreatId || bedroomsLoading || Boolean(bedroomsError) || (!houseBedrooms.length && !formData.roomNumber)} value={formData.roomNumber} onChange={(event) => setFormData(prev => ({ ...prev, roomNumber: event.target.value }))} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2">
                <option value="">{pageLayout ? 'Assign later' : 'Not assigned'}</option>{formData.roomNumber && !houseBedrooms.some(room => room.name === formData.roomNumber) && <option value={formData.roomNumber}>{formData.roomNumber} · saved room unavailable</option>}{houseBedrooms.map((bedroom) => <option value={bedroom.name} key={bedroom.name}>{bedroom.name}{bedroom.hasBathroom ? ' · private bathroom' : ''}</option>)}
              </select>
            </label>
{pageLayout ? <details className="booking-room-adjustment" open={formData.roomAdjustmentType!=='none'||formData.roomAdjustmentAmount>0||undefined}><summary>Price adjustment · optional</summary><div className="grid gap-4 md:grid-cols-2">            <label className="text-sm font-medium text-gray-700">Price adjustment
              <select value={formData.roomAdjustmentType} onChange={(event) => setFormData(prev => ({ ...prev, roomAdjustmentType: event.target.value as BookingFormData['roomAdjustmentType'] }))} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2"><option value="none">No adjustment</option><option value="discount">Discount</option><option value="surcharge">Surcharge</option></select>
            </label>
            <label className="text-sm font-medium text-gray-700">Adjustment amount
              <input type="number" min="0" step="0.01" value={formData.roomAdjustmentAmount} onChange={(event) => setFormData(prev => ({ ...prev, roomAdjustmentAmount: Number(event.target.value) }))} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" />
            </label></div></details> : <>            <label className="text-sm font-medium text-gray-700">Price adjustment
              <select value={formData.roomAdjustmentType} onChange={(event) => setFormData(prev => ({ ...prev, roomAdjustmentType: event.target.value as BookingFormData['roomAdjustmentType'] }))} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2"><option value="none">No adjustment</option><option value="discount">Discount</option><option value="surcharge">Surcharge</option></select>
            </label>
            <label className="text-sm font-medium text-gray-700">Adjustment amount
              <input type="number" min="0" step="0.01" value={formData.roomAdjustmentAmount} onChange={(event) => setFormData(prev => ({ ...prev, roomAdjustmentAmount: Number(event.target.value) }))} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2" />
            </label></>}
          </div>
          {bedroomsLoading && <p role="status" className="mt-3 text-sm">Loading bedrooms…</p>}
          {bedroomsError && <p role="alert" className="mt-3 text-sm text-red-800">{bedroomsError} <button type="button" className="underline" onClick={retryBedrooms}>Retry bedrooms</button></p>}
          {formData.retreatId && !selectedRetreat?.houseId && <p className="mt-3 text-sm text-slate-600">This retreat has no house assigned.</p>}
          {selectedHouse && !bedroomsLoading && !houseBedrooms.length && <p className="mt-3 text-sm text-slate-600">No active named bedrooms are configured for this house. Add bedrooms in Houses to assign a room.</p>}
          {unavailableRoom && <p role="alert" className="mt-3 text-sm text-amber-800">The saved bedroom is no longer available in this house. Choose another room or leave it unassigned.</p>}
          {sharedRoomWarning && <p role="alert" className="mt-3 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">This house does not allow shared rooms. Choose a private room or update the house configuration first.</p>}
        </section>
</>;
  const identityFields = <>
<div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Client</label>
            {pageLayout && selectedClient && !changeClient ? <div className="booking-selection"><span className="booking-avatar" aria-hidden="true">{clientInitials}</span><div><strong>{clientName}</strong><small>Client #{selectedClient.display_id || '—'}</small></div>{!lockedClientId&&<AppleButton variant="ghost" aria-label="Change client" onClick={()=>setChangeClient(true)}>Change</AppleButton>}</div> : (<>{lockedClientId ? <p className="rounded border bg-gray-50 px-3 py-2" aria-label="Booking client">{(() => { const client = clients.find(item => item._id === lockedClientId); return client ? `${client.firstName} ${client.lastName || ''}`.trim() : lockedClientId; })()}</p> : <SearchableClientSelect
              clients={clients}
              selectedClientId={formData.clientId}
              onClientSelect={id=>{handleClientSelect(id);setChangeClient(false);}}
              placeholder="Search and select a client..."
            />}</>)}
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">{retreatFieldLabel}</label>
            {pageLayout && selectedRetreat && !changeRetreat ? <><div className="booking-selection"><span className="booking-avatar" aria-hidden="true"><CalendarDays/></span><div><strong>{retreatName}</strong><small>{retreatDateLabel}</small></div>{mode==='create'&&<AppleButton variant="ghost" aria-label="Change retreat" onClick={()=>setChangeRetreat(true)}>Change</AppleButton>}</div>{mode==='edit'&&<p className="text-sm text-amber-800">To move this booking, close Edit and use <strong>Reschedule booking</strong>. That also moves deadlines, documents, medical reviews, and payment planning.</p>}</> : (<>{mode === 'edit' ? <>
              <div className="rounded-md border border-gray-300 bg-gray-100 px-3 py-2 text-sm text-gray-800">{(() => { const selected = retreats.find((item) => item._id === formData.retreatId); return selected ? `${selected.name}${selected.location ? ` — ${selected.location}` : ''}` : 'Current retreat'; })()}</div>
              <p className="mt-1.5 text-xs font-medium text-amber-800">To move this booking, close Edit and use <strong>Reschedule booking</strong>. That also moves deadlines, documents, medical reviews, and payment planning.</p>
            </> : <SearchableRetreatSelect
                retreats={retreatOptionsForBookingType}
                selectedRetreatId={formData.retreatId}
                onRetreatSelect={id=>{handleRetreatSelect(id);setChangeRetreat(false);}}
                placeholder={`Search and select a ${retreatFieldLabel.toLowerCase()}...`}
                required
              />}</>)}
          </div>
        </div>
</>;
  const datesFields = <>
<div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Arrival</label>
            <input aria-label="Arrival" type="datetime-local" value={formData.checkInDate}
              onChange={(e) => setFormData((prev) => ({ ...prev, checkInDate: e.target.value }))}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Departure</label>
            <input aria-label="Departure" type="datetime-local" value={formData.checkOutDate}
              onChange={(e) => setFormData((prev) => ({ ...prev, checkOutDate: e.target.value }))}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500" />
          </div>
        </div>
</>;
  const requestFields = <>
{!deferPaymentLinking && <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Payment request</label>
{pageLayout && selectedRequest && !changeRequest ? <div className="booking-selection"><span className="booking-avatar booking-payment-icon" aria-hidden="true"><CreditCard/></span><div><strong>#{selectedRequest.display_id || selectedRequest.invoiceNumber || '—'} · {clientName || 'Payment request'}</strong><small>{selectedRequest.lineItems?.[0]?.description || 'Payment request'} · {bookingEditorMoney(Number(selectedRequest.requestedAmount || 0),selectedRequest.currency || formData.currency)}</small></div><AppleButton variant="secondary" aria-label="Change request" onClick={()=>setChangeRequest(true)}>Change</AppleButton></div> : (<>          <SearchablePaymentRequestSelect
            selectedPaymentRequestId={formData.paymentRequestId}
            onPaymentRequestSelect={(id,item)=>{handlePaymentRequestSelect(id,item);setChangeRequest(false);}}
            placeholder="Search invoice, client, or retreat"
          /></>)}
          <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
            <span>Optional primary collection request. Clearing this link preserves issued requests, payments and receipts. Existing booking prices and retreat dates are kept.</span>
            {selectedPaymentRequest && (
              <button
                type="button"
                onClick={() => { setSelectedRequest(undefined); setFormData((prev) => ({ ...prev, paymentRequestId: '' })); }}
                className="text-blue-600 hover:text-blue-700"
              >
                {pageLayout ? 'Unlink' : 'Clear selection'}
              </button>
            )}
          </div>
          {selectedRequest?.lineItems?.length ? (
            <div className="mt-3 rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="mb-2 flex items-center justify-between gap-3 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <span>Price itemization for this booking</span>
                {!selectedPriceLines.length && <span className="normal-case tracking-normal text-amber-700">Combined request—set this booking’s agreed price below.</span>}
              </div>
              {(selectedPriceLines.length ? selectedPriceLines : selectedRequest.lineItems).map((line, index) => (
                <div key={index} className="flex justify-between gap-4 border-t border-slate-200 py-2 text-sm first:border-t-0">
                  <span>{line.description}</span>
                  <strong className={Number(line.amount) < 0 ? 'text-emerald-700' : 'text-slate-900'}>{Number(line.amount).toFixed(2)} {selectedRequest.currency}</strong>
                </div>
              ))}
            </div>
          ) : null}
        </div>}
</>;
  const priceFields = <>
<div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Agreed price for this booking</label>
            <input
              aria-label="Agreed price for this booking" type="number"
              min={mode === 'create' && formData.paymentRequestId ? '0.01' : '0'}
              step="0.01"
              value={formData.totalAmount}
              onChange={(e) => setFormData({ ...formData, totalAmount: Number(e.target.value) })}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Paid from payment allocations</label>
            <input
              aria-label="Paid from payment allocations" type="number"
              value={pageLayout ? preview.paid : formData.amountPaid}
              readOnly
              className="w-full rounded-md border border-gray-200 bg-gray-50 px-3 py-2 text-gray-700"
            />
            <p className="mt-1 text-xs text-gray-500">Read-only ledger total. For a 6,840 PLN joint receipt split evenly, each saved booking must receive a 3,420 PLN allocation in Joint / Split Payment.</p>
          </div>
        </div>
</>;
  const statusFields = <>
<div className="grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Currency</label>
            <select
              aria-label="Currency" value={formData.currency}
              onChange={(e) => setFormData({ ...formData, currency: e.target.value as BookingFormData['currency'] })}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="EUR">EUR</option>
              <option value="USD">USD</option>
              <option value="CZK">CZK</option>
              <option value="PLN">PLN</option><option value="GBP">GBP</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">Status</label>
            <select
              aria-label="Status" value={formData.status}
              onChange={(e) => setFormData({ ...formData, status: e.target.value as BookingFormData['status'] })}
              className="w-full rounded-md border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="pending">Pending</option>
              <option value="confirmed">Confirmed</option>
              <option value="conditional">Conditional — spot available</option>
              <option value="checked-in">Checked In</option>
              <option value="checked-out">Checked Out</option>
              <option value="cancelled">Cancelled</option>
            </select>
            {['conditional', 'pending'].includes(formData.status) && (
              <p className="mt-2 text-sm text-gray-600">This status does not reserve a spot or room. Saving releases the room assignment and keeps the agreed accommodation and price. After confirming again, allocate a currently available room in the Rooms tab.</p>
            )}
          </div>
        </div>
</>;
  const cancellationFields = <>
{mode === 'edit' && formData.status === 'cancelled' && booking?.status !== 'cancelled' && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-4 space-y-4">
            <div><h3 className="font-semibold text-red-900">Cancel this booking</h3><p className="text-sm text-red-700">This records the cancellation on the booking. The client profile remains active.</p></div>
            <div><label className="mb-1 block text-sm font-medium text-gray-700">Cancellation reason *</label><textarea rows={3} value={cancellationReason} onChange={e => setCancellationReason(e.target.value)} className="w-full rounded-md border border-gray-300 px-3 py-2" placeholder="Why is this booking being cancelled?" required /></div>
            <div><label className="mb-1 block text-sm font-medium text-gray-700">Deposit treatment *</label><select value={depositTreatment} onChange={e => setDepositTreatment(e.target.value as any)} className="w-full rounded-md border border-gray-300 px-3 py-2"><option value="no_refund">No refund — deposit retained</option><option value="partial_refund">Partial refund</option><option value="full_refund">Full refund</option><option value="credit_transfer">Credit / transfer to another booking</option></select></div>
            <div><label className="mb-1 block text-sm font-medium text-gray-700">Cancellation notes</label><textarea rows={2} value={cancellationNotes} onChange={e => setCancellationNotes(e.target.value)} className="w-full rounded-md border border-gray-300 px-3 py-2" placeholder="Optional internal details" /></div>
          </div>
        )}
</>;
  const actionsFields = <>
<div className="flex flex-wrap items-center gap-3 pt-2">
          <div className="min-w-[220px] flex-1 text-xs text-gray-500">
            A booking can be created without a payment request. That is valid for cash or offline payment flows.
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <AppleButton type="button" onClick={onCancel} className="apple-button-secondary">
              Cancel
            </AppleButton>
            <AppleButton type="submit" className="apple-button-primary" disabled={saving}>
              {saving ? 'Saving...' : submitLabel || (mode === 'edit' ? 'Update Booking' : 'Add Booking')}
            </AppleButton>
          </div>
        </div>
</>;
  if (loading) {
    return <LoadingSpinner message={mode === 'edit' ? 'Loading booking...' : 'Loading form...'} />;
  }

  return (
    <div className="w-full">
      <Toast toast={toast} onDismiss={dismissToast} />
      <form onSubmit={handleSubmit} className={pageLayout ? "booking-editor-form" : "space-y-5"}>
{pageLayout ? <div className="booking-editor-layout"><div className="booking-editor-main">
 <BookingEditorSection number={1} title="Client & retreat">{identityFields}{typeFields}</BookingEditorSection>
 <BookingEditorSection number={2} title="Stay"><div className="booking-stay-summary"><div><small>Arrival</small><strong>{bookingEditorDate(formData.checkInDate)}</strong></div><ArrowRight aria-hidden="true"/><div><small>Departure</small><strong>{bookingEditorDate(formData.checkOutDate)}</strong></div>{nights!==null&&<span className="booking-nights">{nights} {nights===1?'night':'nights'}</span>}<AppleButton variant="secondary" aria-expanded={changeDates || !formData.checkInDate || !formData.checkOutDate} onClick={()=>setChangeDates(!changeDates)}>Change dates</AppleButton></div>
 <div hidden={!changeDates && Boolean(formData.checkInDate && formData.checkOutDate)}>{datesFields}</div>{roomsFields}</BookingEditorSection>
 <BookingEditorSection number={3} title="Price & payment">{requestFields}{priceFields}{statusFields}{!preview.known&&<p role="status">Paid amounts are in {preview.paidCurrency}. The balance will be recalculated from the payment ledger on save.</p>}{cancellationFields}<p>A booking can be created without a payment request for cash or offline payment flows.</p></BookingEditorSection>
 <BookingEditorSection number={4} title="Booking settings">{numbersFields}{contractFields}{referralFields}</BookingEditorSection>
 </div><aside className="booking-editor-summary" aria-label="Booking summary"><div className="booking-summary-details"><h2>Summary</h2><dl><div><dt>Client</dt><dd>{clientName || 'Select client'}</dd></div><div><dt>Retreat</dt><dd>{selectedRetreat?.retreatCode || selectedRetreat?.code || selectedRetreat?.name || 'Select retreat'}</dd></div><div><dt>Dates</dt><dd>{bookingEditorShortDate(formData.checkInDate)} → {bookingEditorShortDate(formData.checkOutDate)}{nights!==null&&` · ${nights} nights`}</dd></div><div><dt>Type</dt><dd>{typeLabel}</dd></div><div><dt>Room</dt><dd>{roomLabel} · {formData.roomNumber || 'assign later'}</dd></div><div><dt>Payment request</dt><dd>{selectedRequest?`#${selectedRequest.display_id || selectedRequest.invoiceNumber || '—'}`:'Not linked'}</dd></div></dl><div className="booking-summary-finance"><dl><div><dt>Agreed price</dt><dd>{bookingEditorMoney(formData.totalAmount,formData.currency)}</dd></div><div><dt>Paid so far</dt><dd>{bookingEditorMoney(preview.paid,preview.paidCurrency)}</dd></div><div className="booking-summary-balance"><dt>{balanceLabel}</dt><dd>{balanceText}</dd></div></dl></div><BookingEditorChoices label="Status" value={formData.status} options={[{value:'pending',label:'Pending'},{value:'confirmed',label:'Confirmed'}]} onChange={status=>setFormData(prev=>({...prev,status:status as BookingFormData['status']}))}/>{!['pending','confirmed'].includes(formData.status)&&<p>Current status: <strong>{String(formData.status || 'pending').replace(/-/g,' ')}</strong></p>}</div><AppleButton type="submit" disabled={saving} className="booking-editor-submit">{saving?'Saving…':submitLabel || (mode==='edit'?'Save changes':'Add booking')}</AppleButton></aside>
 <div className="booking-editor-bottom"><div><small>{balanceLabel}</small><strong>{balanceText}</strong></div><AppleButton type="submit" disabled={saving} className="booking-editor-submit">{saving?'Saving…':submitLabel || (mode==='edit'?'Save changes':'Add booking')}</AppleButton></div>
 </div> : <>{referralFields}{numbersFields}{typeFields}{contractFields}{roomsFields}{identityFields}{datesFields}{requestFields}{priceFields}{statusFields}{cancellationFields}{actionsFields}</> }
      </form>
    </div>
  );
};

export default BookingEditorForm;
