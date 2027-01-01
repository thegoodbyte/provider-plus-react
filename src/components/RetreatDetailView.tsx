import { retreatEmailLanguage } from '../utils/retreatEmailLanguage';
import BalanceReminderButton from './BalanceReminderButton';
import AppleButton from './AppleButton';
import { Badge, Card, CardHeader } from './ui';
import RoomTypeBadge from './RoomTypeBadge';
import PreparationContextLink from './PreparationContextLink';
import MedicalPayoutPanel from './MedicalPayoutPanel';
import { CheckCircle2, ChevronLeft, ChevronRight, ClipboardCheck, CreditCard, Edit2, Eye, FlaskConical, Flower2, ListChecks, Mail, PiggyBank, Plus, Printer, RefreshCw, Sparkles, Trash2, TrendingUp, UserPlus, Users, UtensilsCrossed, X } from 'lucide-react';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import RetreatCloseout from './RetreatCloseout';
import { quoteBookingUsd, retreatExpectedUsd } from './retreatUsdTotals';
import RoomAllocationBoard from './RoomAllocationBoard';
import RouteContentBoundary from './RouteContentBoundary';
import { authService } from '../services/authService';
import React, { lazy, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { retreatsApi, bookingsApi, retreatExpensesApi, paymentsApi, clientsApi, communicationsApi, bookingFlowApi } from '../services/api';
import { Retreat, ExpenseSummary, House, Payment, EmailAsset, EmailTemplate, ContactBookEntry, RetreatStaffAssignment, BookingFlowTemplate } from '../types';
import { BookingType, EventType } from '../constants/eventTypes';
import ExpensesTab from './ExpensesTab';
import PaymentsTab from './PaymentsTab';
import RetreatPaymentRequests from './RetreatPaymentRequests';
import ClientDetailView from './ClientDetailView';
import ClientAvatar from './ClientAvatar';
import CeremoniesGrid from './CeremoniesGrid';
import SearchableClientSelector from './SearchableClientSelector';
import RetreatTrackingGrid from './RetreatTrackingGrid';
import FoodMatrixGrid from './FoodMatrixGrid';
import RetreatAiSummaryTab from './RetreatAiSummaryTab';
import DrugScreeningTab from './DrugScreeningTab';
import BookingStepsMatrix from './BookingStepsMatrix';
import RetreatReserveListPanel from './RetreatReserveListPanel';
import { TasksWidget } from './Tasks/TasksWidget';
import { Modal, Form, Input, Select, Button, Checkbox, message } from 'antd';
import { Client } from '../types';
import './ClientsGrid.css';
import { getPaymentAmountInBookingCurrency } from './retreatPaymentUtils';
import { bookingFinancialSummary } from './bookingFinancialSummary';
import { filterRetreatEmailTemplates, normalizeTemplateLanguage, retreatEmailTemplateSearchText, RetreatEmailTemplateLanguage } from './retreatEmailTemplateFilters';
import CopyRetreatClients from './CopyRetreatClients';
import { activeRetreatClients, isCancelledBookingStatus } from './retreatClientVisibility';
import { formatDateForInput, getHouseIdValue, getHouseTown, getRetreatHouseBedrooms, getRetreatTown, staffRoleOptions } from './retreatDetailUtils';

// Simple wrapper to fix TypeScript icon issues
const Icon: React.FC<{ icon: any; className?: string }> = ({ icon: IconComponent, className }) => {
  return <IconComponent className={className} />;
};

const { Option } = Select;
const { TextArea } = Input;

interface RetreatDetailViewProps {
  retreatId: string;
  onBack: () => void;
  initialTab?: RetreatDetailTab;
  onTabChange?: (tab: RetreatDetailTab) => void;
}

const IntegrationCalendar = lazy(() => import('./IntegrationCalendar'));
const RetreatRoomsTab = lazy(() => import('./RetreatRoomsTab'));
const RetreatStayPlanner = lazy(() => import('./RetreatStayPlanner'));
const RetreatOccupancyTab = lazy(() => import('./RetreatOccupancyTab'));
const AnnouncementsPage = lazy(() => import('./AnnouncementsPage'));
const CeremonyAnalytics = lazy(() => import('./CeremonyAnalytics'));

// Single source of truth for every retreat detail tab -- both the type and
// the URL-routing allowlist in AppleLayout.tsx derive from this array, so a
// new tab can't be added to the UI while staying invisible to deep-linking
// (the bug that silently dropped 'reserveList' and 'foodMatrix' from URLs).
export const RETREAT_DETAIL_TABS = ['clients', 'reserveList', 'holisticView', 'tracking', 'foodMatrix', 'aiSummary', 'drugScreening', 'expenses', 'payments', 'ceremonies', 'analytics', 'tasks', 'announcements', 'rooms', 'occupancy', 'stayPlanner', 'integration', 'closeout'] as const;
export type RetreatDetailTab = typeof RETREAT_DETAIL_TABS[number];

export function isTabAvailableForRetreat(tab: RetreatDetailTab, retreat?: Retreat | null): boolean {
  if (!retreat) return true;
  if (Array.isArray(retreat.capabilities?.availableTabs) && retreat.capabilities.availableTabs.length > 0) {
    // The API advertises accommodation through rooms; occupancy is a legacy UI key.
    if (tab === 'stayPlanner') return ['rooms', 'occupancy'].some(key => retreat.capabilities!.availableTabs.includes(key));
    return retreat.capabilities.availableTabs.includes(tab);
  }
  const type = retreat.type || EventType.REGULAR;
  if (type === EventType.LEARNING_WEEKEND || type === EventType.WORKSHOP) {
    return !['ceremonies', 'drugScreening', 'holisticView'].includes(tab);
  }
  return true;
}

interface QuickBookingFormData {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  country: string;
  source: string;
  totalAmount: number;
  currency: string;
  notes: string;
}

interface RetreatClientData {
  _id: string;
  bookingNumber?: number | string;
  bookingHash?: string;
  bookingType?: BookingType;
  ceremonyNumber?: number;
  paymentRequestId?: string;
  clientId: string;
  clientDisplayId?: number;
  clientName: string;
  clientEmail?: string;
  clientLanguage?: string;
  clientPhone: string;
  clientProfilePictureUrl?: string;
  clientProfilePictureS3Key?: string;
  clientProfilePictureFileUploadId?: string;
  registrationDate: string;
  checkInDate?: string;
  checkOutDate?: string;
  status: string;
  totalAmount: number;
  totalAmountUSD: number | null;
  amountPaid: number;
  amountPaidUSD: number;
  cashPaidUSD: number;
  currency: string;
  roomAssignment?: string;
  roomType?: 'shared' | 'private' | 'private_ensuite' | 'unspecified';
  roomNumber?: string;
  roomAdjustmentType?: 'none' | 'discount' | 'surcharge';
  roomAdjustmentAmount?: number;
  specialRequests?: string;
  notes?: string;
  cancellationDate?: string;
  cancellationReason?: string;
  cancellationNotes?: string;
  cancellationDepositTreatment?: 'none' | 'retained' | 'refund_pending' | 'partially_refunded' | 'credited';
  cancellationRefundAmount?: number;
}

const USD_FALLBACK_RATES: Record<string, number> = {
  USD: 1,
  EUR: 1.08,
  CZK: 0.044,
  PLN: 0.26
};

const convertAmountToUSD = (amount: number, currency?: string) => {
  const rate = USD_FALLBACK_RATES[(currency || 'USD').toUpperCase()] || 1;
  return amount * rate;
};

const formatUSD = (amount: number) => {
  return amount.toLocaleString('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

// Rounded percent of `part` against `whole`, clamped to 0-100 and safe against a zero/negative whole.
export const percentOf = (part: number, whole: number) => {
  if (!Number.isFinite(part) || !Number.isFinite(whole) || whole <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((part / whole) * 100)));
};

const RetreatClientAvatar: React.FC<{ clientId: string; name: string; profilePictureUrl?: string; profilePictureS3Key?: string; profilePictureFileUploadId?: string }> = ({
  clientId,
  name,
  profilePictureUrl,
  profilePictureS3Key,
  profilePictureFileUploadId,
}) => (
  <ClientAvatar
    client={{ _id: clientId, profilePictureUrl, profilePictureS3Key, profilePictureFileUploadId }}
    name={name}
    size="md"
  />
);

const RetreatDetailView: React.FC<RetreatDetailViewProps> = ({ retreatId, onBack, initialTab = 'clients', onTabChange }) => {
  const location = useLocation();
  const [medicalExpenseRefresh, setMedicalExpenseRefresh] = useState(0);
  const navigate = useNavigate();
  const [retreat, setRetreat] = useState<Retreat | null>(null);
  const [scheduledRetreats, setScheduledRetreats] = useState<Retreat[]>([]);
  const [clients, setClients] = useState<RetreatClientData[]>([]);
  const [expensesSummary, setExpensesSummary] = useState<ExpenseSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<RetreatDetailTab>(initialTab);
  const sectionsRef = useRef<HTMLDivElement>(null);
  const [viewingClientId, setViewingClientId] = useState<string | null>(null);
  const [editingBookingId, setEditingBookingId] = useState<string | null>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showQuickBookingModal, setShowQuickBookingModal] = useState(false);
  const [showExistingClientModal, setShowExistingClientModal] = useState(false);
  const [cancellingBooking, setCancellingBooking] = useState<RetreatClientData | null>(null);
  const [cancellationSaving, setCancellationSaving] = useState(false);
  const [cancellationForm, setCancellationForm] = useState({
    cancellationDate: new Date().toISOString().slice(0, 10),
    cancellationReason: '',
    cancellationNotes: '',
    cancellationDepositTreatment: 'retained' as 'none' | 'retained' | 'refund_pending' | 'partially_refunded' | 'credited',
    cancellationRefundAmount: '',
  });
  const [showRetreatEmailModal, setShowRetreatEmailModal] = useState(false);
  const [retreatEmailTemplates, setRetreatEmailTemplates] = useState<EmailTemplate[]>([]);
  const [retreatEmailAssets, setRetreatEmailAssets] = useState<EmailAsset[]>([]);
  const [retreatEmailTemplateLanguage, setRetreatEmailTemplateLanguage] = useState<RetreatEmailTemplateLanguage>('all');
  const [retreatEmailStepTemplates, setRetreatEmailStepTemplates] = useState<BookingFlowTemplate[]>([]);
  const [retreatEmailLoading, setRetreatEmailLoading] = useState(false);
  const retreatEmailPreviewVersion = useRef(0);
  const retreatTranslationVersion = useRef(0);
  const [retreatTranslating, setRetreatTranslating] = useState(false);
  const [retreatTranslationError, setRetreatTranslationError] = useState('');
  const [retreatTranslations, setRetreatTranslations] = useState<{ sourceKey: string; variants: Record<string, { subject: string; bodyText: string; bodyHtml: string }> } | null>(null);
  const [excludedRetreatEmailClientIds, setExcludedRetreatEmailClientIds] = useState<string[]>([]);
  const [metricsCollapsed, setMetricsCollapsed] = useState(true);
  useEffect(() => {
    if (new URLSearchParams(location.search).get('panel') === 'helpers') navigate(`/${routePrefix}/retreats/${retreatId}/helpers`, { replace: true });
  }, [location.search]);
  const [showRetreatEditModal, setShowRetreatEditModal] = useState(false);
  const [houses] = useState<House[]>([]);
  const [staffDirectory] = useState<ContactBookEntry[]>([]);
  const [retreatFormData, setRetreatFormData] = useState<Partial<Retreat>>({});
  const [sortField, setSortField] = useState<'bookingNumber' | 'clientName' | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [editFormData, setEditFormData] = useState({
    checkInDate: '',
    checkOutDate: '',
    status: 'pending',
    totalAmount: 0,
    amountPaid: 0,
    currency: 'EUR',
    roomAssignment: '',
    specialRequests: '',
    notes: ''
  });
  const [quickBookingForm] = Form.useForm();
  const [retreatEmailForm] = Form.useForm();
  const retreatEmailBodyHtml = Form.useWatch('bodyHtml', retreatEmailForm);
  const retreatEmailTemplateId = Form.useWatch('templateId', retreatEmailForm);
  const retreatEmailSubject = Form.useWatch('subject', retreatEmailForm);
  const retreatEmailBodyText = Form.useWatch('bodyText', retreatEmailForm);
  const translateCustomRetreatEmail = Form.useWatch('translateWithAi', retreatEmailForm) === true && !retreatEmailTemplateId;
  const retreatTranslationKey = JSON.stringify([retreatEmailSubject || '', retreatEmailBodyText || '']);
  const retreatTranslationsReady = retreatTranslations?.sourceKey === retreatTranslationKey;
  const unknownRetreatRecipientLanguage = Form.useWatch('unknownRecipientLanguage', retreatEmailForm);
  const useRetreatRecipientLanguage = Form.useWatch('useRecipientLanguage', retreatEmailForm) !== false;
  const selectedRetreatEmailTemplate = retreatEmailTemplates.find((template) => template._id === retreatEmailTemplateId);
  const usesLocalizedRetreatTemplate = Boolean(retreatEmailTemplateId) && useRetreatRecipientLanguage;
  const selectedRetreatEmailAssets = retreatEmailAssets.filter((asset) => selectedRetreatEmailTemplate?.attachmentAssetIds?.includes(asset._id || ''));
  const filteredRetreatEmailTemplates = useMemo(
    () => filterRetreatEmailTemplates(retreatEmailTemplates, retreatEmailTemplateLanguage),
    [retreatEmailTemplateLanguage, retreatEmailTemplates],
  );
  const [quickBookingLoading, setQuickBookingLoading] = useState(false);
  const firstRouteSegment = location.pathname.split('/').filter(Boolean)[0];
  const routePrefix = ['admin', 'medical', 'staff', 'user', 'helper'].includes(firstRouteSegment) ? firstRouteSegment : 'admin';

  const formatDateUTC = (date: Date) => {
    const year = date.getUTCFullYear();
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const day = String(date.getUTCDate()).padStart(2, '0');
    return `${month}/${day}/${year}`;
  };

  const formatAmount = (amount: number, currency: string) => {
    if (amount === null || amount === undefined) return '';
    return `${amount.toFixed(2)} ${currency}`;
  };

  const formatDate = (date: string | Date) => {
    if (!date) return 'Not set';
    return formatDateUTC(new Date(date));
  };

  const fetchRetreatData = useCallback(async (showLoading = true) => {
    try {
      if (showLoading) setIsLoading(true);
      const [retreatResponse, clientsResponse, expensesSummaryResponse, retreatsResponse] = await Promise.all([
        retreatsApi.getOne(retreatId),
        bookingsApi.getByRetreatWithDetails(retreatId),
        retreatExpensesApi.getRetreatSummary(retreatId),
        retreatsApi.getAll()
      ]);

      setRetreat(retreatResponse.data);
      setScheduledRetreats((retreatsResponse.data || [])
        .filter((item: Retreat) => item._id && item.startDate && !Number.isNaN(new Date(item.startDate).getTime()))
        .sort((left: Retreat, right: Retreat) => {
          const dateDifference = new Date(left.startDate!).getTime() - new Date(right.startDate!).getTime();
          return dateDifference || String(left._id).localeCompare(String(right._id));
        }));
      setExpensesSummary(expensesSummaryResponse.data);

      const getObjectId = (value: any) => typeof value === 'object' ? value?._id || value?.id : value;
      const [paymentResults, totalUsdResults] = await Promise.all([
        Promise.all((clientsResponse.data || []).map(async (booking: any) => {
        const bookingId = getObjectId(booking);
        const lookups = await Promise.allSettled([
          paymentsApi.getByBooking(bookingId),
          booking.bookingHash
            ? paymentsApi.getByBookingHash(booking.bookingHash)
            : Promise.resolve({ data: [] as Payment[] }),
        ]);
        const exactBookingPayments = new Map<string, Payment>();
        lookups.forEach((lookup) => {
          if (lookup.status !== 'fulfilled') return;
          (lookup.value.data || []).forEach((payment: Payment) => {
            if (!payment._id) return;
            exactBookingPayments.set(payment._id, { ...payment, bookingId } as Payment);
          });
        });
        return Array.from(exactBookingPayments.values());
        })),
        Promise.all((clientsResponse.data || []).map((booking: any) =>
          quoteBookingUsd(Number(booking.totalAmount || 0), booking.currency || 'EUR')
        )),
      ]);
      const payments = paymentResults.flat();
      const getPaymentsForBooking = (booking: any) => {
        const bookingId = getObjectId(booking);
        return payments.filter((payment: Payment) =>
          getObjectId(payment.bookingId) === bookingId
          || Boolean(booking.bookingHash && payment.bookingHash === booking.bookingHash)
        );
      };
      const getPaymentNetAmount = (payment: Payment) => payment.paymentType === 'refund'
        ? -Math.abs(payment.amount || 0)
        : Math.max((payment.amount || 0) - (payment.refundedAmount || 0), 0);
      const getPaymentNetUSD = (payment: Payment) => {
        const netAmount = getPaymentNetAmount(payment);
        if (typeof payment.usd_amount === 'number') {
          const refundRatio = payment.amount ? netAmount / payment.amount : 1;
          return payment.usd_amount * refundRatio;
        }
        return convertAmountToUSD(netAmount, payment.currency);
      };
      const getPaidAmountForBooking = (booking: any) => {
        const targetCurrency = booking.currency || 'EUR';
        return getPaymentsForBooking(booking).reduce(
          (sum: number, payment: Payment) => sum + getPaymentAmountInBookingCurrency(payment, targetCurrency),
          0,
        );
      };
      const getPaidUsdForBooking = (booking: any) => getPaymentsForBooking(booking)
        .filter((payment: Payment) => payment.status === 'completed')
        .reduce((sum: number, payment: Payment) => sum + getPaymentNetUSD(payment), 0);
      const getCashPaidUsdForBooking = (booking: any) => getPaymentsForBooking(booking)
        .filter((payment: Payment) => payment.status === 'completed' && payment.paymentType !== 'currency_adjustment')
        .reduce((sum: number, payment: Payment) => sum + getPaymentNetUSD(payment), 0);

      // Transform booking data to client data format
      const transformedClients: RetreatClientData[] = clientsResponse.data.map((booking: any, bookingIndex: number) => {
        const currency = booking.currency || 'EUR';
        return {
          _id: booking._id,
          bookingNumber: booking.bookingNumber || booking.display_id || booking.displayId,
          bookingHash: booking.bookingHash,
          bookingType: booking.bookingType || BookingType.FULL_RETREAT,
          ceremonyNumber: booking.ceremonyNumber,
          paymentRequestId: getObjectId(booking.paymentRequestId),
          clientId: booking.clientId?._id || booking.clientId || '', // Store the actual client ID
          clientDisplayId: booking.clientId?.display_id,
          clientName: booking.clientId
            ? `${booking.clientId.firstName || booking.clientId.fname || ''} ${booking.clientId.lastName || booking.clientId.lname || ''}`.trim()
            : 'Unknown Client',
          clientEmail: booking.clientId?.email || '',
          clientLanguage: booking.clientId?.preferredLanguage || booking.clientId?.language || '',
          clientPhone: booking.clientId?.phone || '',
          clientProfilePictureUrl: booking.clientId?.profilePictureUrl || '',
          clientProfilePictureS3Key: booking.clientId?.profilePictureS3Key || '',
          clientProfilePictureFileUploadId: booking.clientId?.profilePictureFileUploadId || '',
          registrationDate: booking.registrationDate,
          checkInDate: booking.checkInDate,
          checkOutDate: booking.checkOutDate,
          status: booking.status || 'pending',
          totalAmount: booking.totalAmount || 0,
          totalAmountUSD: totalUsdResults[bookingIndex],
          amountPaid: getPaidAmountForBooking({ ...booking, currency }),
          amountPaidUSD: getPaidUsdForBooking(booking),
          cashPaidUSD: getCashPaidUsdForBooking(booking),
          currency,
          roomAssignment: booking.roomAssignment,
          roomType: booking.roomType || 'unspecified',
          roomNumber: booking.roomNumber || '',
          roomAdjustmentType: booking.roomAdjustmentType || 'none',
          roomAdjustmentAmount: Number(booking.roomAdjustmentAmount || 0),
          specialRequests: booking.specialRequests,
          notes: booking.notes,
          cancellationDate: booking.cancellationDate,
          cancellationReason: booking.cancellationReason,
          cancellationNotes: booking.cancellationNotes,
          cancellationDepositTreatment: booking.cancellationDepositTreatment,
          cancellationRefundAmount: booking.cancellationRefundAmount
        };
      });

      setClients(transformedClients);
    } catch (error) {
      console.error('Error fetching retreat data:', error);
      setRetreat(null);
      setClients([]);
      setExpensesSummary(null);
    } finally {
      if (showLoading) setIsLoading(false);
    }
  }, [retreatId]);

  useEffect(() => {
    fetchRetreatData();
  }, [fetchRetreatData]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const bar = sectionsRef.current;
    const selected = bar?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    if (!bar || !selected) return;
    const bounds = bar.getBoundingClientRect();
    const tab = selected.getBoundingClientRect();
    if (tab.left < bounds.left) bar.scrollLeft += tab.left - bounds.left;
    else if (tab.right > bounds.right) bar.scrollLeft += tab.right - bounds.right;
  }, [activeTab, retreat, isLoading]);

  const handleTabChange = useCallback((tab: RetreatDetailTab) => {
    if (document.querySelector('[data-closeout] [data-dirty="true"]')) { message.warning('Save your closeout steps before switching tabs.'); return; }
    setActiveTab(tab);
    onTabChange?.(tab);
  }, [onTabChange]);

  useEffect(() => {
    if (retreat && !isTabAvailableForRetreat(activeTab, retreat)) {
      handleTabChange('clients');
    }
  }, [retreat, activeTab, handleTabChange]);

  const handleDeleteBooking = useCallback(async (bookingId: string) => {
    if (window.confirm('Are you sure you want to delete this booking? This action cannot be undone.')) {
      try {
        await bookingsApi.delete(bookingId);
        await fetchRetreatData(); // Refresh the data
      } catch (error) {
        console.error('Error deleting booking:', error);
        message.error(apiErrorMessage(error, 'Error deleting booking. Please try again.'));
      }
    }
  }, [fetchRetreatData]);

  const handleViewClient = useCallback((clientId: string) => {
    setViewingClientId(clientId);
  }, []);

  const handleEditBooking = useCallback((bookingId: string) => {
    const bookingData = clients.find(client => client._id === bookingId);
    if (bookingData) {
      setEditFormData({
        checkInDate: bookingData.checkInDate ? new Date(bookingData.checkInDate).toISOString().split('T')[0] : '',
        checkOutDate: bookingData.checkOutDate ? new Date(bookingData.checkOutDate).toISOString().split('T')[0] : '',
        status: bookingData.status || 'pending',
        totalAmount: bookingData.totalAmount || 0,
        amountPaid: bookingData.amountPaid || 0,
        currency: bookingData.currency || 'EUR',
        roomAssignment: bookingData.roomAssignment || '',
        specialRequests: bookingData.specialRequests || '',
        notes: bookingData.notes || ''
      });
    }
    setEditingBookingId(bookingId);
    setShowEditModal(true);
  }, [clients]);

  const handleEditSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBookingId) return;

    try {
      const updateData = {
        ...editFormData,
        checkInDate: editFormData.checkInDate ? editFormData.checkInDate : undefined,
        checkOutDate: editFormData.checkOutDate ? editFormData.checkOutDate : undefined,
        status: editFormData.status as "pending" | "confirmed" | "checked-in" | "checked-out" | "cancelled",
        currency: editFormData.currency as 'EUR' | 'USD' | 'CZK' | 'PLN' | 'GBP' | undefined,
        totalAmount: Number(editFormData.totalAmount),
        amountPaid: Number(editFormData.amountPaid)
      };

      await bookingsApi.update(editingBookingId, updateData);
      setShowEditModal(false);
      setEditingBookingId(null);
      await fetchRetreatData(); // Refresh the data
    } catch (error) {
      console.error('Error updating booking:', error);
      message.error(apiErrorMessage(error, 'Error updating booking. Please try again.'));
    }
  }, [editingBookingId, editFormData, fetchRetreatData]);

  const handleRetreatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      const cleanData: any = {};

      if (retreatFormData.name?.trim()) cleanData.name = retreatFormData.name.trim();
      const retreatCode = String(retreatFormData.code || retreatFormData.retreatCode || '').trim();
      if (retreatCode) {
        cleanData.code = retreatCode;
        cleanData.retreatCode = retreatCode;
      }
      const houseId = getHouseIdValue(retreatFormData.houseId).trim();
      const selectedHouse = houseId ? houses.find((house) => house._id === houseId) : null;
      const retreatTown = getRetreatTown(retreatFormData, houses) || getRetreatTown(retreat, houses) || getHouseTown(selectedHouse);
      if (retreatTown) {
        cleanData.location = retreatTown;
        cleanData.location_town = retreatTown;
      }
      if (retreatFormData.startDate) cleanData.startDate = retreatFormData.startDate;
      cleanData.startTime = retreatFormData.startTime?.trim() || undefined;
      if (retreatFormData.endDate) cleanData.endDate = retreatFormData.endDate;
      cleanData.endTime = retreatFormData.endTime?.trim() || undefined;
      if (retreatFormData.capacity !== undefined && retreatFormData.capacity !== null && !Number.isNaN(Number(retreatFormData.capacity))) {
        cleanData.capacity = Number(retreatFormData.capacity);
      }
      if (retreatFormData.helpers?.trim()) cleanData.helpers = retreatFormData.helpers.trim();
      cleanData.retreatStaff = (retreatFormData.retreatStaff || []).map((assignment) => ({
        ...assignment,
        plannedSalary: assignment.plannedSalary === undefined || assignment.plannedSalary === null
          ? undefined
          : Number(assignment.plannedSalary),
      }));
      if (retreatFormData.description?.trim()) cleanData.description = retreatFormData.description.trim();
      if (houseId) cleanData.houseId = houseId;
      if (retreatFormData.status) cleanData.status = retreatFormData.status;
      if (retreatFormData.type) cleanData.type = retreatFormData.type;
      if (retreatFormData.backgroundColor !== undefined) cleanData.backgroundColor = retreatFormData.backgroundColor;
      if (retreatFormData.textColor !== undefined) cleanData.textColor = retreatFormData.textColor;

      await retreatsApi.update(retreatId, cleanData);
      setShowRetreatEditModal(false);
      setRetreatFormData({});
      await fetchRetreatData(); // Refresh the data
    } catch (error: any) {
      console.error('Error updating retreat:', error);
      message.error(apiErrorMessage(error, 'Error updating retreat. Please try again.'));
    }
  };

  const handleRetreatInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    if (name === 'houseId') {
      const selectedHouse = houses.find((house) => house._id === value);
      const town = getHouseTown(selectedHouse);
      setRetreatFormData(prev => ({
        ...prev,
        houseId: value,
        ...(town ? { location: town, location_town: town } : {}),
      }));
      return;
    }

    setRetreatFormData(prev => ({
      ...prev,
      [name]: name === 'capacity' ? parseInt(value) : value
    }));
  };

  const handleStaffAssignmentChange = (
    index: number,
    field: keyof RetreatStaffAssignment,
    value: string | number
  ) => {
    setRetreatFormData((prev) => {
      const retreatStaff = [...(prev.retreatStaff || [])];
      const current = { ...(retreatStaff[index] || {}) };

      if (field === 'contactId') {
        const contact = staffDirectory.find((item) => item._id === value);
        retreatStaff[index] = {
          ...current,
          contactId: String(value || ''),
          name: contact?.name || current.name || '',
          phone: contact?.phone || current.phone || '',
          email: contact?.email || current.email || '',
        };
      } else if (field === 'plannedSalary') {
        retreatStaff[index] = {
          ...current,
          plannedSalary: value === '' ? undefined : Number(value),
        };
      } else {
        retreatStaff[index] = {
          ...current,
          [field]: value,
        };
      }

      return { ...prev, retreatStaff };
    });
  };

  const addStaffAssignment = () => {
    const defaultStartDate = formatDateForInput(retreatFormData.startDate || retreat?.startDate);
    const defaultEndDate = formatDateForInput(retreatFormData.endDate || retreat?.endDate);
    setRetreatFormData((prev) => ({
      ...prev,
      retreatStaff: [
        ...(prev.retreatStaff || []),
        {
          role: 'helper',
          contactId: '',
          name: '',
          phone: '',
          email: '',
          startDate: defaultStartDate,
          startTime: prev.startTime || retreat?.startTime || '12:00',
          endDate: defaultEndDate,
          endTime: prev.endTime || retreat?.endTime || '10:00',
          plannedSalary: undefined,
          salaryCurrency: 'CZK',
          notes: '',
        },
      ],
    }));
  };

  const removeStaffAssignment = (index: number) => {
    setRetreatFormData((prev) => ({
      ...prev,
      retreatStaff: (prev.retreatStaff || []).filter((_, itemIndex) => itemIndex !== index),
    }));
  };

  const handleQuickBooking = async (values: QuickBookingFormData) => {
    try {
      setQuickBookingLoading(true);

      // First, create the client
      const clientData = {
        firstName: values.firstName,
        lastName: values.lastName,
        phone: values.phone,
        email: values.email,
        country: values.country,
        source: values.source,
        notes: values.notes,
        address: 'TBD',
        workflowStatus: 'booked_paid' as const
      };

      const clientResponse = await clientsApi.create(clientData);
      const clientId = clientResponse.data._id;

      // Then create the booking
      const bookingData: any = {
        clientId: clientId!,
        retreatId: retreatId,
        totalAmount: values.totalAmount,
        currency: values.currency as 'EUR' | 'USD' | 'CZK' | 'PLN' | 'GBP',
        status: 'confirmed' as const,
        registrationDate: new Date().toISOString(),
        amountPaid: 0,
        amountPaidUSD: 0,
        cashPaidUSD: 0,
      };
      if (retreat?.startDate) bookingData.checkInDate = retreat.startDate;
      if (retreat?.endDate) bookingData.checkOutDate = retreat.endDate;

      await bookingsApi.create(bookingData);

      message.success(`${values.firstName} ${values.lastName} has been booked for this retreat!`);
      quickBookingForm.resetFields();
      setShowQuickBookingModal(false);
      void fetchRetreatData(false); // Refresh silently without holding the booking dialog open.
    } catch (error: any) {
      console.error('Error creating quick booking:', error);
      message.error(apiErrorMessage(error, 'Failed to create booking'));
    } finally {
      setQuickBookingLoading(false);
    }
  };

  const handleExistingClientSelect = (selectedClient: Client) => {
    setShowExistingClientModal(false);
    const params = new URLSearchParams({
      clientId: selectedClient._id || '',
      retreatId,
      currency: 'EUR',
      status: 'confirmed',
    });
    navigate(`/${routePrefix}/bookings/new?${params.toString()}`);
  };

  const openRetreatEmailModal = async () => {
    retreatEmailPreviewVersion.current += 1;
    retreatTranslationVersion.current += 1;
    setRetreatTranslations(null);
    setRetreatTranslationError('');
    setRetreatTranslating(false);
    const retreatLabel = retreat?.code || retreat?.retreatCode || retreat?.name || 'retreat';
    retreatEmailForm.setFieldsValue({
      templateId: '',
      unknownRecipientLanguage: undefined,
      translateWithAi: false,
      useRecipientLanguage: true,
      subject: `Information for ${retreatLabel}`,
      bodyText: '',
      bodyHtml: '',
      bookingFlowStepKey: '',
      bookingFlowStatusOnSend: 'completed',
    });
    setExcludedRetreatEmailClientIds([]);
    setRetreatEmailTemplateLanguage('all');
    setShowRetreatEmailModal(true);

    if (retreatEmailTemplates.length === 0 || retreatEmailStepTemplates.length === 0) {
      try {
        const [templateResponse, stepResponse, assetResponse] = await Promise.all([
          retreatEmailTemplates.length === 0 ? communicationsApi.getTemplates() : Promise.resolve({ data: retreatEmailTemplates }),
          retreatEmailStepTemplates.length === 0 && retreatId ? bookingFlowApi.getTemplates(retreatId) : Promise.resolve({ data: retreatEmailStepTemplates }),
          communicationsApi.getAssets(),
        ]);
        setRetreatEmailTemplates((templateResponse.data || []).filter((template: EmailTemplate) => template.active !== false));
        setRetreatEmailStepTemplates((stepResponse.data || []).filter((step: BookingFlowTemplate) => step.active !== false));
        setRetreatEmailAssets(assetResponse.data || []);
      } catch (error) {
        console.error('Error loading email templates:', error);
        message.warning('Email templates could not be loaded. You can still write the email manually.');
      }
    }
  };

  const handleRetreatEmailTemplateChange = async (templateId?: string) => {
    const previewVersion = ++retreatEmailPreviewVersion.current;
    const template = retreatEmailTemplates.find((item) => item._id === templateId);
    if (!template) {
      retreatEmailForm.setFieldsValue({ bodyHtml: '', bookingFlowStepKey: '', bookingFlowStatusOnSend: 'completed' });
      return;
    }
    retreatEmailForm.setFieldsValue({
      subject: template.subject || '',
      bodyText: template.bodyText || '',
      bodyHtml: template.bodyHtml || '',
      bookingFlowStepKey: template.bookingFlowStepKey || '',
      bookingFlowStatusOnSend: template.bookingFlowStatusOnSend || (template.bookingFlowStepKey ? 'completed' : undefined),
    });

    try {
      const response = await communicationsApi.previewEmail({
        templateId,
        useRecipientLanguage: false,
        bookingId: retreatEmailRecipients[0]?._id,
        retreatId,
        variables: {
          retreatName: retreat?.name,
          retreatCode: retreat?.code || retreat?.retreatCode || retreat?.name,
          retreatStartDate: retreat?.startDate,
          retreatEndDate: retreat?.endDate,
        },
      });
      if (previewVersion !== retreatEmailPreviewVersion.current) return;
      retreatEmailForm.setFieldsValue({
        subject: response.data.subject || template.subject || '',
        bodyText: response.data.bodyText || template.bodyText || '',
        bodyHtml: response.data.bodyHtml || template.bodyHtml || '',
      });
    } catch (error) {
      if (previewVersion !== retreatEmailPreviewVersion.current) return;
      console.error('Error rendering retreat email template:', error);
      message.warning('The live template preview could not be rendered. The saved template content is shown instead.');
    }
  };

  const handleRetreatEmailLanguageChange = (language: RetreatEmailTemplateLanguage) => {
    setRetreatEmailTemplateLanguage(language);
    const selectedTemplateId = retreatEmailForm.getFieldValue('templateId');
    const selectedTemplate = retreatEmailTemplates.find((template) => template._id === selectedTemplateId);
    if (selectedTemplate && language !== 'all' && normalizeTemplateLanguage(selectedTemplate.language) !== language) {
      retreatEmailPreviewVersion.current += 1;
      retreatEmailForm.setFieldsValue({
        templateId: undefined,
        bodyHtml: '',
        bookingFlowStepKey: '',
        bookingFlowStatusOnSend: 'completed',
      });
    }
  };

  const prepareRetreatTranslations = async () => {
    try {
      const values = await retreatEmailForm.validateFields(['subject', 'bodyText']);
      const version = ++retreatTranslationVersion.current;
      const sourceKey = JSON.stringify([values.subject, values.bodyText]);
      setRetreatTranslating(true);
      setRetreatTranslationError('');
      setRetreatTranslations(null);
      try {
        const response = await communicationsApi.translateRetreatMessage({ subject: values.subject, bodyText: values.bodyText });
        if (version !== retreatTranslationVersion.current) return;
        if (retreatEmailForm.getFieldValue('templateId') || !retreatEmailForm.getFieldValue('translateWithAi') ||
            sourceKey !== JSON.stringify([retreatEmailForm.getFieldValue('subject'), retreatEmailForm.getFieldValue('bodyText')])) return;
        const variants = response.data.languageVariants;
        if (!['en', 'cz', 'pl'].every(language => variants?.[language]?.subject?.trim() && variants?.[language]?.bodyText?.trim())) throw new Error('AI returned incomplete translations. Retry before sending.');
        setRetreatTranslations({ sourceKey, variants });
      } catch (error: any) {
        if (version === retreatTranslationVersion.current) setRetreatTranslationError(error?.response?.data?.message || error.message || 'Translation failed. Your draft has been kept.');
      } finally {
        if (version === retreatTranslationVersion.current) setRetreatTranslating(false);
      }
    } catch { /* Form validation shows which draft fields need input. */ }
  };

  const handleRetreatEmailSend = async (values: { unknownRecipientLanguage?: string; translateWithAi?: boolean; useRecipientLanguage?: boolean; templateId?: string; subject: string; bodyText: string; bodyHtml?: string; bookingFlowStepKey?: string; bookingFlowStatusOnSend?: string }) => {
    try {
      const translateWithAi = values.translateWithAi === true && !values.templateId;
      if (translateWithAi && (!retreatTranslations || retreatTranslations.sourceKey !== JSON.stringify([values.subject, values.bodyText]))) {
        message.error('Prepare and review translations for the current draft before sending.');
        return;
      }
      setRetreatEmailLoading(true);
      const response = await communicationsApi.sendRetreatEmail(retreatId, {
        templateId: values.templateId || undefined,
        unknownRecipientLanguage: values.unknownRecipientLanguage || undefined,
        useRecipientLanguage: translateWithAi || (Boolean(values.templateId) && values.useRecipientLanguage !== false),
        ...(translateWithAi ? { languageVariants: retreatTranslations!.variants } : {}),
        plainTextOnly: translateWithAi || (!(Boolean(values.templateId) && values.useRecipientLanguage !== false) && !values.bodyHtml),
        subject: values.subject,
        bodyText: values.bodyText,
        bodyHtml: values.bodyHtml,
        excludedClientIds: excludedRetreatEmailClientIds,
        variables: {
          retreatName: retreat?.name,
          retreatCode: retreat?.code || retreat?.retreatCode || retreat?.name,
          retreatStartDate: retreat?.startDate,
          retreatEndDate: retreat?.endDate,
        },
      });
      message.success(`Retreat email sent to ${response.data.sent}. Failed: ${response.data.failed}. Skipped: ${response.data.skipped}.`);
      setShowRetreatEmailModal(false);
      retreatEmailForm.resetFields();
    } catch (error: any) {
      console.error('Error sending retreat email:', error);
      message.error(apiErrorMessage(error, 'Failed to send retreat email.'));
    } finally {
      setRetreatEmailLoading(false);
    }
  };

  const countryOptions = [
    'USA', 'Canada', 'UK', 'Germany', 'France', 'Spain', 'Italy',
    'Poland', 'Czech Republic', 'Netherlands', 'Belgium', 'Switzerland', 'Austria', 'Other'
  ];

  const sourceOptions = [
    'Website', 'Referral', 'Social Media', 'Google Search',
    'Friend', 'Previous Client', 'Other'
  ];

  const currencyOptions = [
    { label: 'EUR (Euro)', value: 'EUR' },
    { label: 'USD (Dollar)', value: 'USD' },
    { label: 'CZK (Czech Crown)', value: 'CZK' },
    { label: 'PLN (Polish Złoty)', value: 'PLN' }
  ];

  // Sort clients based on current sort field and direction
  const visibleClients = React.useMemo(() => activeRetreatClients(clients), [clients]);
  const activeClientCount = visibleClients.length;
  const roomGroups = useMemo(() => {
    const groups = new Map<string, RetreatClientData[]>();
    visibleClients.forEach((client) => {
      const key = client.roomNumber || (client.roomType === 'private_ensuite' ? 'Private room with private bathroom' : client.roomType === 'private' ? 'Private room' : client.roomType === 'shared' ? 'Shared room — bedroom not assigned' : 'Room not assigned');
      groups.set(key, [...(groups.get(key) || []), client]);
    });
    return Array.from(groups.entries());
  }, [visibleClients]);

  // PPVC-703: let an admin assign a bedroom directly from the holistic view's
  // Room allocation card, instead of having to open each booking editor.
  const houseBedrooms = getRetreatHouseBedrooms(retreat);
  const [assigningRoomForClientId, setAssigningRoomForClientId] = useState('');
  const assignRoom = async (clientId: string, roomNumber: string) => {
    try {
      setAssigningRoomForClientId(clientId);
      await bookingsApi.update(clientId, { roomNumber: roomNumber || undefined });
      await fetchRetreatData(false);
    } catch (error: any) {
      message.error(apiErrorMessage(error, 'Unable to assign the room.'));
    } finally {
      setAssigningRoomForClientId('');
    }
  };
  // PPVC-705: click-to-edit room assignment in the main Retreat Clients grid.
  const [editingRoomForClientId, setEditingRoomForClientId] = useState('');

  const sortedClients = React.useMemo(() => {
    if (!sortField) return visibleClients;

    return [...visibleClients].sort((a, b) => {
      let compareValue = 0;

      if (sortField === 'bookingNumber') {
        const aNum = a.bookingNumber || a._id?.slice(-6) || '';
        const bNum = b.bookingNumber || b._id?.slice(-6) || '';
        compareValue = String(aNum).localeCompare(String(bNum), undefined, { numeric: true });
      } else if (sortField === 'clientName') {
        compareValue = a.clientName.localeCompare(b.clientName);
      }

      return sortDirection === 'asc' ? compareValue : -compareValue;
    });
  }, [visibleClients, sortField, sortDirection]);

  const retreatEmailRecipients = React.useMemo(() => {
    const seen = new Set<string>();
    return clients.filter((client) => {
      const email = String(client.clientEmail || '').trim().toLowerCase();
      if (isCancelledBookingStatus(client.status) || !email || seen.has(email)) return false;
      seen.add(email);
      return true;
    });
  }, [clients]);

  const retreatEmailRecipientCount = React.useMemo(
    () => retreatEmailRecipients.filter((client) => !excludedRetreatEmailClientIds.includes(client.clientId)).length,
    [excludedRetreatEmailClientIds, retreatEmailRecipients],
  );

  const bookingStatusLabel = (status: string) => ({ pending: 'Conditional', confirmed: 'Confirmed', 'checked-in': 'Checked in', 'checked-out': 'Completed', cancelled: 'Cancelled' }[status] || status);
  const paymentStatusLabel = (client: RetreatClientData) => {
    const summary = bookingFinancialSummary(client);
    // PPVC-933: `legacy_cached` only means this booking hasn't gotten the
    // newer server-computed ledger summary yet -- balance/overpayment are
    // still real, computed numbers on that path (see bookingFinancialSummary.ts).
    // Only the ledger's own `unreconciled` flag means the numbers can't be trusted.
    if (summary.state === 'unreconciled') return 'Reconciliation required';
    if (isCancelledBookingStatus(client.status)) {
      if (client.cancellationDepositTreatment === 'none') return 'No payment';
      if (client.cancellationDepositTreatment === 'retained') return 'Deposit retained';
      if (client.cancellationDepositTreatment === 'credited') return 'Credit transferred';
      if (client.cancellationDepositTreatment === 'partially_refunded') return 'Partial refund';
      if (client.cancellationDepositTreatment === 'refund_pending') return summary.netPaid <= 0 ? 'Refunded' : 'Refund pending';
    }
    if (summary.state === 'overpaid') return `Overpaid ${formatAmount(summary.overpayment, summary.currency)}`;
    if (summary.state === 'paid') return 'Paid in full';
    return `Balance ${formatAmount(summary.balance, summary.currency)}`;
  };
  const paymentStatusClass = (client: RetreatClientData) => {
    if (isCancelledBookingStatus(client.status)) return 'bg-gray-100 text-gray-700';
    const state = bookingFinancialSummary(client).state;
    return state === 'overpaid' ? 'bg-purple-100 text-purple-800' : state === 'paid' ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-800';
  };

  const openCancellation = (client: RetreatClientData) => {
    setCancellingBooking(client);
    setCancellationForm({ cancellationDate: new Date().toISOString().slice(0, 10), cancellationReason: '', cancellationNotes: '', cancellationDepositTreatment: client.amountPaid > 0 ? 'retained' : 'none', cancellationRefundAmount: '' });
  };

  const submitCancellation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!cancellingBooking || cancellationForm.cancellationReason.trim().length < 2) return;
    setCancellationSaving(true);
    try {
      await bookingsApi.cancel(cancellingBooking._id, {
        ...cancellationForm,
        cancellationReason: cancellationForm.cancellationReason.trim(),
        cancellationNotes: cancellationForm.cancellationNotes.trim() || undefined,
        cancellationRefundAmount: cancellationForm.cancellationRefundAmount ? Number(cancellationForm.cancellationRefundAmount) : undefined,
      });
      setCancellingBooking(null);
      await fetchRetreatData();
      message.success('Booking cancelled. Payment history was preserved.');
    } catch (error: any) {
      message.error(apiErrorMessage(error, 'Unable to cancel the booking.'));
    } finally {
      setCancellationSaving(false);
    }
  };

  const handleSort = (field: 'bookingNumber' | 'clientName') => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  if (isLoading) {
    return (
      <div className="loading-container">
        <div className="loading-spinner">🏃‍♂️</div>
        <p>Loading retreat details...</p>
      </div>
    );
  }

  if (!retreat) {
    return (
      <div className="error-container">
        <h2>❌ Retreat Not Found</h2>
        <p>The retreat with ID "{retreatId}" could not be found or there was an error loading the data.</p>
        <p>Please try again or contact support if the issue persists.</p>
        <button onClick={onBack} className="back-btn" title="Back to retreats" aria-label="Back to retreats">←</button>
      </div>
    );
  }

  const totalRevenueUSD = clients.reduce((sum, client) => sum + (client.cashPaidUSD || 0), 0);
  const expectedUsdQuote = retreatExpectedUsd(clients);
  const totalExpectedUSD = expectedUsdQuote ?? 0;
  const missingUsdQuotes = expectedUsdQuote === null;
  const plannedExpensesUSD = expensesSummary?.plannedExpensesUSD ?? expensesSummary?.totalExpensesUSD ?? 0;
  const actualExpensesUSD = expensesSummary?.actualExpensesUSD ?? expensesSummary?.totalExpensesUSD ?? 0;
  const profitUSD = totalRevenueUSD - actualExpensesUSD;
  const expectedProfitUSD = totalExpectedUSD - plannedExpensesUSD;
  const occupancyRate = retreat.capacity ? Math.round((activeClientCount / retreat.capacity) * 100) : 0;
  const retreatCode = retreat.code || retreat.retreatCode || retreat.name || 'Retreat';
  const retreatCapacity = Number(retreat.capacity || 0);
  const retreatDateText = `${formatDate(retreat.startDate || '')} - ${formatDate(retreat.endDate || '')}`;
  const currentRetreatIndex = scheduledRetreats.findIndex((item) => item._id === retreatId);
  const previousRetreat = currentRetreatIndex > 0 ? scheduledRetreats[currentRetreatIndex - 1] : null;
  const nextRetreat = currentRetreatIndex >= 0 && currentRetreatIndex < scheduledRetreats.length - 1
    ? scheduledRetreats[currentRetreatIndex + 1]
    : null;
  const navigateToRetreat = (targetRetreat?: Retreat | null) => {
    if (!targetRetreat?._id) return;
    const tabSuffix = activeTab === 'clients' ? '' : `/${activeTab}`;
    navigate(`/${routePrefix}/retreats/${targetRetreat._id}${tabSuffix}`);
  };

  // If viewing a specific client, show the client detail view
  if (viewingClientId) {
    return (
      <ClientDetailView
        clientId={viewingClientId}
        onBack={() => setViewingClientId(null)}
      />
    );
  }

  return (
    <div className="retreat-detail-container">
      <div className="retreat-detail-header">
        <div className="retreat-heading-group">
          <h1 className="retreat-page-title">{retreat.name || retreatCode}</h1>
        <div className="retreat-compact-summary">
          <Badge tone="info">{activeClientCount}/{retreatCapacity} spots</Badge>
          <span aria-hidden="true">·</span>
          <span>{retreatDateText}</span>
          <span aria-hidden="true">·</span>
          <span title="Total booking prices for non-cancelled bookings, using ECB reference rates">{missingUsdQuotes ? 'USD conversion unavailable' : formatUSD(totalExpectedUSD)}</span>
        </div>
        </div>
        <div className="retreat-detail-actions">
          <AppleButton variant="ghost" size="sm" onClick={onBack} title="Back to all retreats">
            All retreats
          </AppleButton>
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={() => navigateToRetreat(previousRetreat)}
            disabled={!previousRetreat}
            title={previousRetreat ? `Previous retreat: ${previousRetreat.name || previousRetreat.code || formatDate(previousRetreat.startDate || '')}` : 'No previous scheduled retreat'}
            aria-label="Previous scheduled retreat"
          >
            <Icon icon={ChevronLeft} className="w-5 h-5" />
          </AppleButton>
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={() => navigateToRetreat(nextRetreat)}
            disabled={!nextRetreat}
            title={nextRetreat ? `Next retreat: ${nextRetreat.name || nextRetreat.code || formatDate(nextRetreat.startDate || '')}` : 'No next scheduled retreat'}
            aria-label="Next scheduled retreat"
          >
            <Icon icon={ChevronRight} className="w-5 h-5" />
          </AppleButton>
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/${routePrefix}/retreats/${retreatId}/helpers?add=helper`)}
            title="Add helper to this retreat"
          >
            <Icon icon={Users} className="w-4 h-4" />
            <span>Add helper</span>
          </AppleButton>
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={() => navigate(`/${routePrefix}/retreats/${retreatId}/helpers`)}
            title="Manage cooks and helpers"
          >
            <Icon icon={Users} className="w-4 h-4" />
            <span className="retreat-action-label">Helpers</span>
          </AppleButton>
          <AppleButton
            variant="secondary"
            size="sm"
            onClick={() => setMetricsCollapsed(false)}
            title="View financial metrics"
          >
            <Icon icon={TrendingUp} className="w-4 h-4" />
            <span className="retreat-action-label">Metrics</span>
          </AppleButton>
          <AppleButton variant="secondary" size="sm" onClick={() => navigate(`/${routePrefix}/retreats/${retreatId}/edit`)} title="Edit retreat" aria-label="Edit retreat">
            <Icon icon={Edit2} className="w-4 h-4" />
            <span className="retreat-action-label">Edit Retreat</span>
          </AppleButton>
        </div>

      </div>

      <Modal
        title={<div><p className="m-0 text-xs font-semibold uppercase tracking-wide text-slate-500">Retreat {retreatCode} · {retreatDateText}</p><h2 className="m-0 text-lg font-bold text-slate-900">Financial metrics</h2></div>}
        open={!metricsCollapsed}
        onCancel={() => setMetricsCollapsed(true)}
        footer={null}
        width={1000}
        destroyOnClose
      >
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-white p-5 border-l-4 border-l-emerald-600">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="m-0 text-base font-bold text-slate-900">Bottom line</h3>
                <p className="m-0 text-xs text-slate-500">Profit is revenue collected less expenses actually paid</p>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-3">
                <div>
                  <p className="m-0 text-xs font-semibold uppercase tracking-wide text-slate-500">Profit so far</p>
                  <p className={`m-0 text-2xl font-bold ${profitUSD >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>{formatUSD(profitUSD)}</p>
                  <p className="m-0 text-xs text-slate-500">Collected {formatUSD(totalRevenueUSD)} · paid out {formatUSD(actualExpensesUSD)}</p>
                </div>
                <div>
                  <p className="m-0 text-xs font-semibold uppercase tracking-wide text-slate-500">Expected profit</p>
                  <p className="m-0 text-2xl font-bold text-slate-900">{missingUsdQuotes ? 'USD total unavailable' : formatUSD(expectedProfitUSD)}</p>
                  <p className="m-0 text-xs text-slate-500">If all bookings pay and plans hold</p>
                </div>
                <div>
                  <p className="m-0 text-xs font-semibold uppercase tracking-wide text-slate-500">Still to come</p>
                  <p className="m-0 text-2xl font-bold text-amber-600">{missingUsdQuotes ? 'USD total unavailable' : formatUSD(Math.max(0, expectedProfitUSD - profitUSD))}</p>
                  <p className="m-0 text-xs text-slate-500">Gap between now and expected</p>
                </div>
              </div>
              {!missingUsdQuotes && (
                <div className="mt-4">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-emerald-600" style={{ width: `${percentOf(profitUSD, expectedProfitUSD)}%` }} /></div>
                  <p className="m-0 mt-1 text-right text-xs text-slate-500">{percentOf(profitUSD, expectedProfitUSD)}% of expected profit already realised</p>
                </div>
              )}
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-5 border-l-4 border-l-sky-600">
                <div className="flex items-center justify-between"><h3 className="m-0 text-base font-bold text-slate-900">Revenue in</h3><button type="button" className="text-sm font-semibold text-sky-700 underline" onClick={() => { setMetricsCollapsed(true); handleTabChange('payments'); }}>Payments</button></div>
                <div className="mt-3 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2"><div><p className="m-0 font-semibold text-slate-900">Collected</p><p className="m-0 text-xs text-slate-500">Payments received and matched</p></div><p className="m-0 font-bold text-slate-900">{formatUSD(totalRevenueUSD)}</p></div>
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2"><div><p className="m-0 font-semibold text-slate-900">Outstanding</p><p className="m-0 text-xs text-slate-500">Invoiced, not yet paid</p></div><p className="m-0 font-bold text-amber-600">{missingUsdQuotes ? '—' : formatUSD(Math.max(0, totalExpectedUSD - totalRevenueUSD))}</p></div>
                  <div className="flex items-center justify-between"><div><p className="m-0 font-semibold text-slate-900">Expected total</p><p className="m-0 text-xs text-slate-500">All bookings at agreed price</p></div><p className="m-0 font-bold text-slate-900">{missingUsdQuotes ? 'USD total unavailable' : formatUSD(totalExpectedUSD)}</p></div>
                </div>
                {!missingUsdQuotes && (
                  <div className="mt-4">
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-sky-600" style={{ width: `${percentOf(totalRevenueUSD, totalExpectedUSD)}%` }} /></div>
                    <p className="m-0 mt-1 text-right text-xs text-slate-500">{percentOf(totalRevenueUSD, totalExpectedUSD)}% collected</p>
                  </div>
                )}
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-5 border-l-4 border-l-amber-500">
                <div className="flex items-center justify-between"><h3 className="m-0 text-base font-bold text-slate-900">Expenses out</h3><button type="button" className="text-sm font-semibold text-sky-700 underline" onClick={() => { setMetricsCollapsed(true); handleTabChange('expenses'); }}>Budget</button></div>
                <div className="mt-3 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2"><div><p className="m-0 font-semibold text-slate-900">Actually paid</p><p className="m-0 text-xs text-slate-500">Invoices settled</p></div><p className="m-0 font-bold text-slate-900">{formatUSD(actualExpensesUSD)}</p></div>
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2"><div><p className="m-0 font-semibold text-slate-900">Planned</p><p className="m-0 text-xs text-slate-500">Committed in the budget</p></div><p className="m-0 font-bold text-amber-600">{formatUSD(plannedExpensesUSD)}</p></div>
                  <div className="flex items-center justify-between"><div><p className="m-0 font-semibold text-slate-900">Remaining to pay</p><p className="m-0 text-xs text-slate-500">Planned less paid</p></div><p className="m-0 font-bold text-slate-900">{formatUSD(Math.max(0, plannedExpensesUSD - actualExpensesUSD))}</p></div>
                </div>
                <div className="mt-4">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-amber-500" style={{ width: `${percentOf(actualExpensesUSD, plannedExpensesUSD)}%` }} /></div>
                  <p className="m-0 mt-1 text-right text-xs text-slate-500">{percentOf(actualExpensesUSD, plannedExpensesUSD)}% of budget spent</p>
                </div>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="m-0 text-base font-bold text-slate-900">Occupancy</h3>
                <p className="m-0 text-xs text-slate-500">{activeClientCount} of {retreatCapacity} places taken{activeClientCount >= retreatCapacity && retreatCapacity > 0 ? ' — retreat is full' : ''}</p>
              </div>
              <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
                <div><p className="m-0 text-xs font-semibold uppercase tracking-wide text-slate-500">Active clients</p><p className="m-0 text-2xl font-bold text-slate-900">{activeClientCount}</p><p className="m-0 text-xs text-slate-500">Bookings not cancelled</p></div>
                <div><p className="m-0 text-xs font-semibold uppercase tracking-wide text-slate-500">Confirmed</p><p className="m-0 text-2xl font-bold text-slate-900">{clients.filter(c => c.status === 'confirmed').length}</p><p className="m-0 text-xs text-slate-500">{Math.max(0, activeClientCount - clients.filter(c => c.status === 'confirmed').length)} still to confirm</p></div>
                <div><p className="m-0 text-xs font-semibold uppercase tracking-wide text-slate-500">Occupancy rate</p><p className="m-0 text-2xl font-bold text-slate-900">{occupancyRate}%</p><p className="m-0 text-xs text-slate-500">{activeClientCount} of {retreatCapacity} places</p></div>
              </div>
            </div>
          </div>
      </Modal>



      {/* Tab Content */}
      {/* Tab Navigation */}
      <div ref={sectionsRef} className="tab-navigation retreat-detail-tabs" role="tablist" aria-label="Retreat sections">
        {isTabAvailableForRetreat('rooms', retreat) && (
          <button className={`tab-btn ${activeTab === 'rooms' ? 'active' : ''}`} role="tab" aria-selected={activeTab === 'rooms'} onClick={() => handleTabChange('rooms')}>Room allocation</button>
        )}
        {isTabAvailableForRetreat('announcements', retreat) && authService.getUser()?.role === 'admin' && (
          <button className={`tab-btn ${activeTab === 'announcements' ? 'active' : ''}`} role="tab" aria-selected={activeTab === 'announcements'} onClick={() => handleTabChange('announcements')}>Announcements</button>
        )}
        {isTabAvailableForRetreat('drugScreening', retreat) && (
          <button
            className={`tab-btn ${activeTab === 'drugScreening' ? 'active' : ''}`}
            onClick={() => handleTabChange('drugScreening')}
            role="tab"
            aria-selected={activeTab === 'drugScreening'}
          >
            <Icon icon={FlaskConical} className="retreat-tab-icon" />
            <span>Drug Screening</span>
          </button>
        )}
        {isTabAvailableForRetreat('clients', retreat) && (
          <button
            className={`tab-btn ${['clients', 'stayPlanner'].includes(activeTab) ? 'active' : ''}`}
            onClick={() => handleTabChange('clients')}
            role="tab"
            aria-selected={['clients', 'stayPlanner'].includes(activeTab)}
          >
            <Icon icon={Users} className="retreat-tab-icon" />
            <span>Clients ({activeClientCount})</span>
          </button>
        )}
        {isTabAvailableForRetreat('reserveList', retreat) && (
          <button
            className={`tab-btn ${activeTab === 'reserveList' ? 'active' : ''}`}
            onClick={() => handleTabChange('reserveList')}
            role="tab"
            aria-selected={activeTab === 'reserveList'}
          >
            <Icon icon={UserPlus} className="w-5 h-5 retreat-tab-icon" />
            <span>Reserve List</span>
          </button>
        )}
        {isTabAvailableForRetreat('holisticView', retreat) && (
          <button
            className={`tab-btn ${activeTab === 'holisticView' ? 'active' : ''}`}
            onClick={() => handleTabChange('holisticView')}
            role="tab"
            aria-selected={activeTab === 'holisticView'}
          >
            <Icon icon={ClipboardCheck} className="retreat-tab-icon" />
            <span>Retreat Readiness</span>
          </button>
        )}
        {isTabAvailableForRetreat('tracking', retreat) && (
          <button
            className={`tab-btn ${activeTab === 'tracking' ? 'active' : ''}`}
            onClick={() => handleTabChange('tracking')}
            role="tab"
            aria-selected={activeTab === 'tracking'}
          >
            <Icon icon={ListChecks} className="retreat-tab-icon" />
            <span>Medical Grid</span>
          </button>
        )}
        {isTabAvailableForRetreat('occupancy', retreat) && (
          <button className={`tab-btn ${activeTab === 'occupancy' ? 'active' : ''}`} role="tab" aria-selected={activeTab === 'occupancy'} onClick={() => handleTabChange('occupancy')}>Occupancy</button>
        )}
        {isTabAvailableForRetreat('foodMatrix', retreat) && (
          <button
            className={`tab-btn ${activeTab === 'foodMatrix' ? 'active' : ''}`}
            onClick={() => handleTabChange('foodMatrix')}
            role="tab"
            aria-selected={activeTab === 'foodMatrix'}
          >
            <Icon icon={UtensilsCrossed} className="retreat-tab-icon" />
            <span>Food Matrix</span>
          </button>
        )}
        {isTabAvailableForRetreat('aiSummary', retreat) && (
          <button
            className={`tab-btn ${activeTab === 'aiSummary' ? 'active' : ''}`}
            onClick={() => handleTabChange('aiSummary')}
            role="tab"
            aria-selected={activeTab === 'aiSummary'}
          >
            <Icon icon={Sparkles} className="retreat-tab-icon" />
            <span>AI Summary</span>
          </button>
        )}
        {isTabAvailableForRetreat('expenses', retreat) && (
          <button
            className={`tab-btn ${activeTab === 'expenses' ? 'active' : ''}`}
            onClick={() => handleTabChange('expenses')}
            role="tab"
            aria-selected={activeTab === 'expenses'}
          >
            <Icon icon={PiggyBank} className="retreat-tab-icon" />
            <span>Expenses</span>
          </button>
        )}
        {isTabAvailableForRetreat('payments', retreat) && (
          <button
            className={`tab-btn ${activeTab === 'payments' ? 'active' : ''}`}
            onClick={() => handleTabChange('payments')}
            role="tab"
            aria-selected={activeTab === 'payments'}
          >
            <Icon icon={CreditCard} className="retreat-tab-icon" />
            <span>Payments</span>
          </button>
        )}
        {isTabAvailableForRetreat('ceremonies', retreat) && (
          <button
            className={`tab-btn ${activeTab === 'ceremonies' ? 'active' : ''}`}
            onClick={() => handleTabChange('ceremonies')}
            role="tab"
            aria-selected={activeTab === 'ceremonies'}
          >
            <Icon icon={Flower2} className="retreat-tab-icon" />
            <span>Ceremonies</span>
          </button>
        )}
        {isTabAvailableForRetreat('analytics', retreat) && (
          <button
            className={`tab-btn ${activeTab === 'analytics' ? 'active' : ''}`}
            onClick={() => handleTabChange('analytics')}
            role="tab"
            aria-selected={activeTab === 'analytics'}
          >
            <Icon icon={TrendingUp} className="retreat-tab-icon" />
            <span>Analytics</span>
          </button>
        )}
        {isTabAvailableForRetreat('tasks', retreat) && (
          <button
            className={`tab-btn ${activeTab === 'tasks' ? 'active' : ''}`}
            onClick={() => handleTabChange('tasks')}
            role="tab"
            aria-selected={activeTab === 'tasks'}
          >
            <Icon icon={CheckCircle2} className="retreat-tab-icon" />
            <span>Tasks</span>
          </button>
        )}
        {isTabAvailableForRetreat('integration', retreat) && ['admin','facilitator'].includes(authService.getUser()?.role || '') && (
          <button className={`tab-btn ${activeTab === 'integration' ? 'active' : ''}`} onClick={()=>handleTabChange('integration')} role="tab" aria-selected={activeTab === 'integration'}>
            <Icon icon={Flower2} className="retreat-tab-icon"/><span>Integration</span>
          </button>
        )}
        {isTabAvailableForRetreat('closeout', retreat) && ['admin','facilitator'].includes(authService.getUser()?.role || '') && <button className={`tab-btn ${activeTab === 'closeout' ? 'active' : ''}`} onClick={() => handleTabChange('closeout')} role="tab" aria-selected={activeTab === 'closeout'}><Icon icon={CheckCircle2} className="retreat-tab-icon"/><span>Closeout</span></button>}
      </div>

      <div className="retreat-detail-tab-content">
        {activeTab==='tracking'&&<PreparationContextLink retreatId={retreatId}/>}
        {activeTab === 'closeout' && ['admin','facilitator'].includes(authService.getUser()?.role || '') && <RetreatCloseout retreatId={retreatId} onOpenTab={tab => handleTabChange(tab as typeof activeTab)} />}
        {activeTab === 'integration' && ['admin','facilitator'].includes(authService.getUser()?.role || '') && <RouteContentBoundary><IntegrationCalendar retreatId={retreatId} /></RouteContentBoundary>}
        {activeTab === 'rooms' && <details className="mb-4"><summary className="cursor-pointer">Accommodation rates and room settings</summary><RouteContentBoundary><RetreatRoomsTab retreatId={retreatId} /></RouteContentBoundary></details>}
        {activeTab === 'announcements' && authService.getUser()?.role === 'admin' && <RouteContentBoundary><AnnouncementsPage retreatId={retreatId} /></RouteContentBoundary>}
        {activeTab === 'clients' && (
        <div className="clients-section">
          <CardHeader
            title={<>Clients <span className="text-slate-400 font-normal">· {activeClientCount} active</span></>}
            action={(
              <div className="flex flex-wrap items-center gap-2">
                {isTabAvailableForRetreat('stayPlanner', retreat) && (
                  <div className="inline-flex rounded-apple border border-apple-gray-200 p-0.5" role="group" aria-label="Clients view">
                    <button type="button" aria-pressed="true" onClick={() => handleTabChange('clients')} className="rounded-apple px-3 py-1 text-sm font-medium bg-apple-gray-900 text-white">List</button>
                    <button type="button" aria-pressed="false" onClick={() => handleTabChange('stayPlanner')} className="rounded-apple px-3 py-1 text-sm font-medium text-apple-gray-700">Stay planner</button>
                  </div>
                )}
                <AppleButton
                  variant="secondary"
                  size="sm"
                  onClick={() => fetchRetreatData()}
                  title="Refresh"
                  aria-label="Refresh retreat clients"
                >
                  <Icon icon={RefreshCw} className="w-4 h-4" />
                </AppleButton>
                <CopyRetreatClients clients={sortedClients} loading={isLoading} />
                <AppleButton
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate(`${location.pathname.replace(/\/$/, '')}/clients-print`)}
                  title="Open the A4 landscape client grid"
                  aria-label="Print retreat client grid"
                >
                  <Icon icon={Printer} className="w-4 h-4" />
                </AppleButton>
                <AppleButton
                  variant="secondary"
                  size="sm"
                  onClick={openRetreatEmailModal}
                  disabled={retreatEmailRecipientCount === 0}
                  title={retreatEmailRecipientCount === 0 ? 'No clients with email addresses in this retreat' : 'Send email to all clients in this retreat'}
                  aria-label={`Email retreat clients (${retreatEmailRecipientCount})`}
                >
                  <Icon icon={Mail} className="w-4 h-4" />
                  <span>Email all ({retreatEmailRecipientCount})</span>
                </AppleButton>
                <AppleButton
                  variant="primary"
                  size="sm"
                  onClick={() => setShowExistingClientModal(true)}
                  title="Add existing client"
                  aria-label="Add existing client"
                >
                  <Icon icon={UserPlus} className="w-4 h-4" />
                  <span>Add existing client</span>
                </AppleButton>
              </div>
            )}
          />

          <div className="retreat-clients-table-shell bg-white rounded-lg shadow-sm overflow-hidden">
            <div className="retreat-clients-table-scroll overflow-x-auto overflow-y-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Order
                    </th>
                    <th
                      className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                      onClick={() => handleSort('bookingNumber')}
                    >
                      <div className="flex items-center gap-1">
                        Booking #
                        {sortField === 'bookingNumber' && (
                          <span>{sortDirection === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </div>
                    </th>
                    <th
                      className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                      onClick={() => handleSort('clientName')}
                    >
                      <div className="flex items-center gap-1">
                        Client Name
                        {sortField === 'clientName' && (
                          <span>{sortDirection === 'asc' ? '↑' : '↓'}</span>
                        )}
                      </div>
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Room
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Booking Type
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Booking Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Payment Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Total Amount
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Amount Paid
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {sortedClients.map((client, index) => (
                    <tr key={client._id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-gray-700">
                        {index + 1}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        <span className="guest-booking-identity">
                        <Link
                          to={`/${routePrefix}/bookings/${client._id}`}
                          className="font-semibold text-blue-600 hover:text-blue-800 hover:underline"
                          title="View booking"
                        >
                          #{client.bookingNumber || client._id?.slice(-6)}
                        </Link>
                        <RoomTypeBadge roomType={client.roomType}/>
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">
                        <div className="flex items-center gap-3">
                          <RetreatClientAvatar
                            clientId={client.clientId}
                            name={client.clientName}
                            profilePictureUrl={client.clientProfilePictureUrl}
                            profilePictureS3Key={client.clientProfilePictureS3Key}
                            profilePictureFileUploadId={client.clientProfilePictureFileUploadId}
                          />
                          <div className="min-w-0">
                            <Link
                              to={`/${routePrefix}/clients/${client.clientId}`}
                              className="block truncate font-semibold text-blue-600 hover:text-blue-800 hover:underline"
                              title="View client profile"
                            >
                              {client.clientName}
                            </Link>
                            <Link
                              to={`/${routePrefix}/clients/${client.clientId}`}
                              className="mt-0.5 block text-xs font-semibold text-gray-500 hover:text-gray-700 hover:underline"
                              title="View client profile"
                            >
                              {client.clientDisplayId ? `Client #${client.clientDisplayId}` : 'Client ID unavailable'}
                            </Link>
                            {client.clientPhone && <div className="mt-0.5 truncate text-xs text-gray-500">{client.clientPhone}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {editingRoomForClientId === client._id ? (
                          <select
                            autoFocus
                            value={client.roomNumber || ''}
                            disabled={assigningRoomForClientId === client._id}
                            onChange={(event) => { void assignRoom(client._id, event.target.value); setEditingRoomForClientId(''); }}
                            onBlur={() => setEditingRoomForClientId('')}
                            className="rounded-md border border-gray-300 px-2 py-1 text-xs"
                          >
                            <option value="">Not assigned</option>
                            {houseBedrooms.map((bedroom) => <option value={bedroom.name} key={bedroom.name}>{bedroom.name}{bedroom.hasBathroom ? ' · private bathroom' : ''}</option>)}
                          </select>
                        ) : houseBedrooms.length === 0 ? (
                          <Link
                            to={`/${routePrefix}/houses`}
                            className="text-xs font-medium text-amber-700 underline decoration-dotted hover:text-amber-900"
                            title="This retreat's house has no bedrooms configured yet -- click to set them up"
                          >
                            Set up rooms →
                          </Link>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setEditingRoomForClientId(client._id)}
                            title="Click to change room assignment"
                            className="rounded border border-dashed border-gray-300 px-2 py-0.5 text-left hover:border-solid hover:bg-gray-100"
                          >
                            {client.roomNumber || <span className="text-gray-400">Not assigned</span>}
                          </button>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {client.bookingType === BookingType.BOOSTER ? (
                          <span className="rounded-full bg-purple-100 px-2.5 py-1 text-xs font-semibold text-purple-800" title={`Booster · Ceremony ${client.ceremonyNumber || '—'}`}>
                            B{client.ceremonyNumber ? client.ceremonyNumber : ''}
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700" title="Full retreat">
                            F
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${isCancelledBookingStatus(client.status) ? 'bg-red-100 text-red-800' : client.status === 'confirmed' ? 'bg-blue-100 text-blue-800' : 'bg-gray-100 text-gray-700'}`}>
                          {bookingStatusLabel(client.status)}
                        </span>
                        {isCancelledBookingStatus(client.status) && client.cancellationReason && <div className="mt-1 max-w-44 whitespace-normal text-xs text-gray-500" title={client.cancellationNotes || client.cancellationReason}>{client.cancellationReason}</div>}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${paymentStatusClass(client)}`}>{paymentStatusLabel(client)}</span>
                        <BalanceReminderButton bookingId={client._id} clientName={client.clientName} disabledReason={isCancelledBookingStatus(client.status) ? 'Booking cancelled.' : !client.clientEmail ? 'Client has no email address.' : bookingFinancialSummary(client).state === 'unreconciled' ? 'Reconcile payment history first.' : bookingFinancialSummary(client).balance <= 0.005 ? 'No unpaid balance.' : undefined} />
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {formatAmount(client.totalAmount, client.currency)}
                        {client.currency !== 'USD' && <div className="mt-1 text-xs text-gray-500" title="ECB reference rate">{client.totalAmountUSD === null ? 'USD conversion unavailable' : `≈ ${formatUSD(client.totalAmountUSD)}`}</div>}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {formatAmount(client.amountPaid, client.currency)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleViewClient(client.clientId)}
                            className="icon-action-btn icon-action-btn-view"
                            title="View Client"
                          >
                            <Icon icon={Eye} />
                          </button>
                          <button
                            onClick={() => handleEditBooking(client._id)}
                            className="icon-action-btn icon-action-btn-edit"
                            title="Edit Booking"
                          >
                            <Icon icon={Edit2} />
                          </button>
                          {!isCancelledBookingStatus(client.status) && (
                            <button
                              onClick={() => openCancellation(client)}
                              className="rounded-md border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                              title="Cancel booking and preserve payment history"
                            >
                              Cancel
                            </button>
                          )}
                          <button
                            onClick={() => handleDeleteBooking(client._id)}
                            className="icon-action-btn icon-action-btn-danger"
                            title="Delete Booking"
                          >
                            <Icon icon={Trash2} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {visibleClients.length === 0 && !isLoading && (
                <div className="text-center py-8 text-gray-500">
                  No bookings found
                </div>
              )}
              {isLoading && (
                <div className="text-center py-8 text-gray-500">
                  Loading bookings...
                </div>
              )}
            </div>
          </div>
        </div>
        )}

        {activeTab === 'rooms' && <RoomAllocationBoard retreatId={retreatId} />}

        {activeTab === 'stayPlanner' && (
        <div className="clients-section">
          <div className="mb-4 flex justify-end">
            <div className="inline-flex rounded-apple border border-apple-gray-200 p-0.5" role="group" aria-label="Clients view">
              <button type="button" aria-pressed="false" onClick={() => handleTabChange('clients')} className="rounded-apple px-3 py-1 text-sm font-medium text-apple-gray-700">List</button>
              <button type="button" aria-pressed="true" onClick={() => handleTabChange('stayPlanner')} className="rounded-apple px-3 py-1 text-sm font-medium bg-apple-gray-900 text-white">Stay planner</button>
            </div>
          </div>
          <RouteContentBoundary><RetreatStayPlanner retreatId={retreatId} retreat={retreat} /></RouteContentBoundary>
        </div>
        )}
        {activeTab === 'occupancy' && <RouteContentBoundary><RetreatOccupancyTab retreatId={retreatId} /></RouteContentBoundary>}

        {activeTab === 'reserveList' && (
        <div className="reserve-list-section">
          <RetreatReserveListPanel
            retreatId={retreatId}
            retreatName={retreat?.name || retreat?.code || retreat?.retreatCode || 'Retreat'}
          />
        </div>
        )}

        {['holisticView', 'payments'].includes(activeTab) && ['admin', 'medical_staff'].includes(authService.getUser()?.role || '') && (
          <RetreatPaymentRequests key={retreatId} retreatId={retreatId} />
        )}

        {activeTab === 'holisticView' && (
        <div className="booking-steps-section">
          <section className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="mb-4"><h2 className="text-xl font-semibold text-slate-900">Accommodation preferences</h2><p className="mt-1 text-sm text-slate-600">Booking room preferences and legacy room notes. Reserve physical beds in the Room allocation tab.</p><button type="button" onClick={() => handleTabChange('rooms')} className="mt-2 text-sm font-semibold text-indigo-700">Manage room allocations</button></div>
            <div className="grid gap-3 md:grid-cols-2">{roomGroups.map(([room, occupants]) => <div className="rounded-lg border border-slate-200 bg-slate-50 p-4" key={room}><div className="font-semibold text-slate-900">{room}</div><div className="mt-2 space-y-1 text-sm text-slate-700">{occupants.map((client) => <div key={client._id}>Guest {client.bookingNumber || '—'} · {client.clientName}{client.roomType === 'private_ensuite' ? ' · private bathroom' : ''}{client.roomAdjustmentType && client.roomAdjustmentType !== 'none' ? ` · ${client.roomAdjustmentType} ${client.roomAdjustmentAmount || 0} ${client.currency}` : ''}</div>)}</div></div>)}</div>
            {!roomGroups.length && <p className="text-sm text-slate-500">No active bookings.</p>}
          </section>
          <BookingStepsMatrix retreatId={retreatId} />
        </div>
        )}

        {activeTab === 'tracking' && (
        <div className="tracking-section">
          <RetreatTrackingGrid retreatId={retreatId} />
        </div>
        )}

        {activeTab === 'foodMatrix' && (
        <div className="food-matrix-tab-section">
          <FoodMatrixGrid retreatId={retreatId} />
        </div>
        )}

        {activeTab === 'aiSummary' && (
        <div className="ai-summary-tab-section">
          <RetreatAiSummaryTab retreatId={retreatId} />
        </div>
        )}

        {activeTab === 'drugScreening' && (
        <div className="drug-screening-section">
          <DrugScreeningTab retreatId={retreatId} clients={clients} />
        </div>
        )}

        {activeTab === 'expenses' && (
        <div className="expenses-section">
          {['admin', 'medical_staff'].includes(authService.getUser()?.role || '') && <MedicalPayoutPanel key={retreatId} retreatId={retreatId} canManage={authService.getUser()?.role === 'admin'} onPaymentChanged={() => setMedicalExpenseRefresh(current => current + 1)} />}
          <ExpensesTab key={medicalExpenseRefresh} retreatId={retreatId} />
        </div>
        )}

        {activeTab === 'payments' && (
        <div className="payments-section">
          <PaymentsTab retreatId={retreatId} />
        </div>
        )}

        {activeTab === 'ceremonies' && (
        <div className="ceremonies-section">
          <CeremoniesGrid retreatId={retreatId} retreats={retreat ? [retreat] : []} />
        </div>
        )}

        {activeTab === 'analytics' && (
        <div className="analytics-section">
          <RouteContentBoundary><CeremonyAnalytics retreatId={retreatId} /></RouteContentBoundary>
        </div>
        )}

        {activeTab === 'tasks' && (
        <div className="tasks-section">
          <TasksWidget retreatId={retreatId} title="Retreat Tasks" />
        </div>
        )}
      </div>

      {/* Edit Booking Modal */}
      {cancellingBooking && (
        <div className="modal-overlay">
          <div className="modal large-modal" onClick={(event) => event.stopPropagation()}>
            <h3>Cancel Booking #{cancellingBooking.bookingNumber || cancellingBooking._id.slice(-6)}</h3>
            <p className="mb-4 text-sm text-gray-600">{cancellingBooking.clientName} will be removed from active occupancy. Existing payments remain in the financial history.</p>
            <form onSubmit={submitCancellation}>
              <div className="form-grid">
                <div className="form-group">
                  <label htmlFor="cancellation-date">Cancellation date *</label>
                  <input id="cancellation-date" type="date" required value={cancellationForm.cancellationDate} onChange={(event) => setCancellationForm({ ...cancellationForm, cancellationDate: event.target.value })} />
                </div>
                <div className="form-group">
                  <label htmlFor="deposit-treatment">Deposit/payment treatment *</label>
                  <select id="deposit-treatment" required value={cancellationForm.cancellationDepositTreatment} onChange={(event) => setCancellationForm({ ...cancellationForm, cancellationDepositTreatment: event.target.value as any })}>
                    <option value="none">No payment was received</option>
                    <option value="retained">Retain deposit/payment</option>
                    <option value="refund_pending">Refund separately</option>
                    <option value="partially_refunded">Partial refund separately</option>
                    <option value="credited">Transfer as client credit</option>
                  </select>
                </div>
                {cancellationForm.cancellationDepositTreatment === 'partially_refunded' && (
                  <div className="form-group">
                    <label htmlFor="cancellation-refund">Planned refund amount *</label>
                    <input id="cancellation-refund" type="number" min="0.01" step="0.01" required value={cancellationForm.cancellationRefundAmount} onChange={(event) => setCancellationForm({ ...cancellationForm, cancellationRefundAmount: event.target.value })} />
                  </div>
                )}
                <div className="form-group full-width">
                  <label htmlFor="cancellation-reason">Cancellation reason *</label>
                  <input id="cancellation-reason" required minLength={2} value={cancellationForm.cancellationReason} onChange={(event) => setCancellationForm({ ...cancellationForm, cancellationReason: event.target.value })} placeholder="For example: client decided not to attend" />
                </div>
                <div className="form-group full-width">
                  <label htmlFor="cancellation-notes">Cancellation comment / internal notes</label>
                  <textarea id="cancellation-notes" rows={4} value={cancellationForm.cancellationNotes} onChange={(event) => setCancellationForm({ ...cancellationForm, cancellationNotes: event.target.value })} placeholder="Add the client communication, refund agreement, or other details here." />
                </div>
              </div>
              <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Selecting a refund treatment records the decision but does not send money automatically. Record the actual refund from the payment after it is processed.</div>
              <div className="form-buttons">
                <button type="button" onClick={() => setCancellingBooking(null)} className="cancel-btn" disabled={cancellationSaving}>Keep Booking</button>
                <button type="submit" className="bg-red-600 px-4 py-2 font-semibold text-white hover:bg-red-700 disabled:opacity-50" disabled={cancellationSaving}>{cancellationSaving ? 'Cancelling…' : 'Confirm Cancellation'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showEditModal && (
        <div className="modal-overlay">
          <div className="modal large-modal" onClick={(e) => e.stopPropagation()}>
            <h3>✏️ Edit Booking</h3>
            <form onSubmit={handleEditSubmit}>
              <div className="form-grid">
                <div className="form-group">
                  <label htmlFor="edit-checkin">Check-in Date:</label>
                  <input
                    type="date"
                    id="edit-checkin"
                    value={editFormData.checkInDate}
                    onChange={(e) => setEditFormData({...editFormData, checkInDate: e.target.value})}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="edit-checkout">Check-out Date:</label>
                  <input
                    type="date"
                    id="edit-checkout"
                    value={editFormData.checkOutDate}
                    onChange={(e) => setEditFormData({...editFormData, checkOutDate: e.target.value})}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="edit-status">Status:</label>
                  <select
                    id="edit-status"
                    value={editFormData.status}
                    onChange={(e) => setEditFormData({...editFormData, status: e.target.value})}
                  >
                    <option value="pending">Pending</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="checked-in">Checked In</option>
                    <option value="checked-out">Checked Out</option>
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="edit-total">Total Amount:</label>
                  <input
                    type="number"
                    id="edit-total"
                    value={editFormData.totalAmount}
                    onChange={(e) => setEditFormData({...editFormData, totalAmount: Number(e.target.value)})}
                    min="0"
                    step="0.01"
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="edit-paid">Amount Paid:</label>
                  <input
                    type="number"
                    id="edit-paid"
                    value={editFormData.amountPaid}
                    onChange={(e) => setEditFormData({...editFormData, amountPaid: Number(e.target.value)})}
                    min="0"
                    step="0.01"
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="edit-currency">Currency:</label>
                  <select
                    id="edit-currency"
                    value={editFormData.currency}
                    onChange={(e) => setEditFormData({...editFormData, currency: e.target.value})}
                  >
                    <option value="EUR">EUR</option>
                    <option value="USD">USD</option>
                    <option value="CZK">CZK</option>
                    <option value="PLN">PLN</option><option value="GBP">GBP</option>
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="edit-room">Room Assignment:</label>
                  <input
                    type="text"
                    id="edit-room"
                    value={editFormData.roomAssignment}
                    onChange={(e) => setEditFormData({...editFormData, roomAssignment: e.target.value})}
                    placeholder="e.g., Room 101, Cabin A"
                  />
                </div>

                <div className="form-group full-width">
                  <label htmlFor="edit-requests">Special Requests:</label>
                  <textarea
                    id="edit-requests"
                    value={editFormData.specialRequests}
                    onChange={(e) => setEditFormData({...editFormData, specialRequests: e.target.value})}
                    rows={3}
                    placeholder="Dietary restrictions, accessibility needs, etc."
                  />
                </div>

                <div className="form-group full-width">
                  <label htmlFor="edit-notes">Notes:</label>
                  <textarea
                    id="edit-notes"
                    value={editFormData.notes}
                    onChange={(e) => setEditFormData({...editFormData, notes: e.target.value})}
                    rows={3}
                    placeholder="Additional notes about this booking"
                  />
                </div>
              </div>

              <div className="form-buttons">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="cancel-btn"
                >
                  Cancel
                </button>
                <button type="submit" className="save-btn">Update Booking</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Booking Modal */}
      <Modal
        title="📅 Quick Book Client for Retreat"
        open={showQuickBookingModal}
        onCancel={() => {
          setShowQuickBookingModal(false);
          quickBookingForm.resetFields();
        }}
        footer={null}
        width={700}
      >
        <Form
          form={quickBookingForm}
          layout="vertical"
          onFinish={handleQuickBooking}
          autoComplete="off"
          initialValues={{
            country: 'USA',
            currency: 'EUR',
            totalAmount: 3000
          }}
        >
          <div style={{ display: 'flex', gap: '16px' }}>
            <Form.Item
              name="firstName"
              label="First Name"
              rules={[{ required: true, message: 'Please enter first name' }]}
              style={{ flex: 1 }}
            >
              <Input placeholder="John" />
            </Form.Item>

            <Form.Item
              name="lastName"
              label="Last Name"
              rules={[{ required: true, message: 'Please enter last name' }]}
              style={{ flex: 1 }}
            >
              <Input placeholder="Doe" />
            </Form.Item>
          </div>

          <Form.Item
            name="phone"
            label="Phone Number"
            rules={[{ required: true, message: 'Please enter phone number' }]}
          >
            <Input placeholder="+1 234 567 8900" />
          </Form.Item>

          <Form.Item
            name="email"
            label="Email"
            rules={[{ required: true, type: 'email', message: 'Please enter valid email' }]}
          >
            <Input placeholder="john.doe@example.com" />
          </Form.Item>

          <div style={{ display: 'flex', gap: '16px' }}>
            <Form.Item
              name="country"
              label="Country"
              rules={[{ required: true, message: 'Please select country' }]}
              style={{ flex: 1 }}
            >
              <Select placeholder="Select country">
                {countryOptions.map(country => (
                  <Option key={country} value={country}>{country}</Option>
                ))}
              </Select>
            </Form.Item>

            <Form.Item
              name="source"
              label="Source"
              style={{ flex: 1 }}
            >
              <Select placeholder="How did they find you?">
                {sourceOptions.map(source => (
                  <Option key={source} value={source}>{source}</Option>
                ))}
              </Select>
            </Form.Item>
          </div>

          <div style={{ display: 'flex', gap: '16px' }}>
            <Form.Item
              name="totalAmount"
              label="Total Amount"
              rules={[{ required: true, message: 'Please enter total amount' }]}
              style={{ flex: 1 }}
            >
              <Input type="number" placeholder="3000" min="0" step="50" />
            </Form.Item>

            <Form.Item
              name="currency"
              label="Currency"
              rules={[{ required: true, message: 'Please select currency' }]}
              style={{ flex: 1 }}
            >
              <Select placeholder="Select currency">
                {currencyOptions.map(option => (
                  <Option key={option.value} value={option.value}>{option.label}</Option>
                ))}
              </Select>
            </Form.Item>
          </div>

          <Form.Item
            name="notes"
            label="Initial Notes"
          >
            <TextArea
              rows={3}
              placeholder="Any notes about this booking..."
            />
          </Form.Item>

          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: '20px',
            padding: '16px',
            background: '#f8f9fa',
            borderRadius: '6px'
          }}>
            <div>
              <strong>Status:</strong> <span style={{ color: '#28a745', fontWeight: '500' }}>BOOKED & CONFIRMED</span>
            </div>
            <div style={{ display: 'flex', gap: '8px' }}>
              <Button onClick={() => {
                setShowQuickBookingModal(false);
                quickBookingForm.resetFields();
              }}>
                Cancel
              </Button>
              <Button
                type="primary"
                htmlType="submit"
                loading={quickBookingLoading}
              >
                Book Client
              </Button>
            </div>
          </div>
        </Form>
      </Modal>

      {/* Retreat Email Modal */}
      <Modal
        title={`Email retreat clients — ${retreatCode}`}
        open={showRetreatEmailModal}
        onCancel={() => setShowRetreatEmailModal(false)}
        footer={null}
        width={760}
        destroyOnClose
      >
        <div className="mb-4 rounded-md border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          This sends one logged email per included client. <strong>{retreatEmailRecipientCount}</strong> of {retreatEmailRecipients.length} eligible recipients selected.
          Clients without an email address and cancelled bookings are skipped.
        </div>
        <div className="mb-5 rounded-md border border-gray-200 bg-white">
          <div className="flex items-center justify-between gap-3 border-b border-gray-200 px-4 py-3">
            <div><div className="text-sm font-semibold text-gray-900">Recipients</div><div className="text-xs text-gray-500">Uncheck anyone who should not receive this email.</div></div>
            <div className="flex gap-2">
              <Button size="small" onClick={() => setExcludedRetreatEmailClientIds([])}>Include all</Button>
              <Button size="small" onClick={() => setExcludedRetreatEmailClientIds(retreatEmailRecipients.map((client) => client.clientId))}>Exclude all</Button>
            </div>
          </div>
          <div className="max-h-56 divide-y divide-gray-100 overflow-y-auto">
            {retreatEmailRecipients.map((client) => {
              const included = !excludedRetreatEmailClientIds.includes(client.clientId);
              return <label key={client.clientId} className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-gray-50">
                <Checkbox checked={included} onChange={(event) => setExcludedRetreatEmailClientIds((current) => event.target.checked ? current.filter((id) => id !== client.clientId) : [...current, client.clientId])} />
                <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-gray-900">{client.clientDisplayId ? `#${client.clientDisplayId} ` : ''}{client.clientName}</span><span className="block truncate text-xs text-gray-500">{client.clientEmail}</span></span>
                <span className="rounded bg-gray-100 px-2 py-1 text-xs font-semibold text-gray-600">{client.clientLanguage || 'Unspecified'} → {(usesLocalizedRetreatTemplate || translateCustomRetreatEmail) ? retreatEmailLanguage(client.clientLanguage) || unknownRetreatRecipientLanguage || 'Choose fallback' : 'Selected message'}</span>
              </label>;
            })}
          </div>
        </div>
        <Form
          form={retreatEmailForm}
          layout="vertical"
          onFinish={handleRetreatEmailSend}
        >
          <Form.Item name="useRecipientLanguage" valuePropName="checked" initialValue={true} extra="Without a template, write a custom message for everyone. With a template selected and this option checked, each client receives the saved version of this template in their preferred language, with that version’s attachments. Recipients marked Other or without a language need a fallback choice below. Missing translations stop the entire send. Turn off to edit or send the selected message to everyone.">
            <Checkbox disabled={!retreatEmailTemplateId} onChange={(event) => { if (event.target.checked && retreatEmailTemplateId) handleRetreatEmailTemplateChange(retreatEmailTemplateId); else retreatEmailPreviewVersion.current += 1; }}>Use each recipient’s preferred language</Checkbox>
          </Form.Item>
          {(usesLocalizedRetreatTemplate || translateCustomRetreatEmail) && retreatEmailRecipients.some(client => !excludedRetreatEmailClientIds.includes(client.clientId) && !retreatEmailLanguage(client.clientLanguage)) && <Form.Item name="unknownRecipientLanguage" label="Fallback for Other / unspecified recipients" rules={[{ required: true, message: 'Choose a language for the recipients marked Other or unspecified.' }]} extra="Only recipients without a specific saved language use this choice. Their profiles stay unchanged; known language preferences keep their matching translations.">
            <Select aria-label="Fallback for Other / unspecified recipients" placeholder="Choose fallback language" options={[{value:'en',label:'English'},{value:'cz',label:'Czech'},{value:'pl',label:'Polish'}]} />
          </Form.Item>}
          <Form.Item label="Template language">
            <Select
              value={retreatEmailTemplateLanguage}
              onChange={handleRetreatEmailLanguageChange}
              aria-label="Template language"
            >
              <Option value="all">All languages</Option>
              <Option value="en">English</Option>
              <Option value="cz">Czech</Option>
              <Option value="pl">Polish</Option>
            </Select>
          </Form.Item>

          <Form.Item name="templateId" label="Template">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              filterOption={(input, option) => {
                const template = filteredRetreatEmailTemplates.find((item) => item._id === option?.value);
                return template ? retreatEmailTemplateSearchText(template).includes(input.trim().toLowerCase()) : false;
              }}
              placeholder="Optional template"
              onChange={(value) => handleRetreatEmailTemplateChange(value)}
              notFoundContent="No templates match this language or search"
            >
              {filteredRetreatEmailTemplates.map((template) => {
                const label = `${template.display_id ? `#${template.display_id} ` : ''}${template.name} · ${normalizeTemplateLanguage(template.language).toUpperCase()}`;
                return <Option key={template._id} value={template._id} label={label}>
                  {label}
                </Option>;
              })}
            </Select>
          </Form.Item>

          <Form.Item name="bodyHtml" hidden><Input /></Form.Item>
          {selectedRetreatEmailTemplate && (
            <div className="mb-5 space-y-3">
              <div className="rounded-md border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
                <div className="font-semibold text-gray-900">Template content</div>
                <div className="mt-1 text-gray-600">{useRetreatRecipientLanguage ? 'Preview of the selected language only. Each recipient receives their saved language version; edits below are disabled.' : retreatEmailBodyHtml ? 'HTML email selected. The rendered version below will be sent.' : 'Plain-text email selected.'}</div>
                <div className="mt-2 font-medium text-gray-800">Attachments: {selectedRetreatEmailAssets.length}</div>
                {selectedRetreatEmailAssets.map((asset) => <div key={asset._id} className="mt-1 text-xs text-gray-600">📎 {asset.fileName} · {String(asset.language).toUpperCase()}</div>)}
                {selectedRetreatEmailTemplate.attachmentAssetIds?.length && !selectedRetreatEmailAssets.length ? <div className="mt-1 text-xs text-amber-700">The template references a PDF that is not currently available.</div> : null}
              </div>
              {retreatEmailBodyHtml && <div><div className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">Live HTML preview</div><iframe title="Retreat email HTML preview" sandbox="" srcDoc={String(retreatEmailBodyHtml)} className="h-[520px] w-full rounded-md border border-gray-300 bg-white" /></div>}
            </div>
          )}

          <Form.Item
            name="bookingFlowStepKey"
            label="Mark booking step"
            extra="Inherited from the selected email template. Every successfully sent group email updates the matching client's booking step."
          >
            <Select allowClear placeholder="Skip marking a booking step">
              <Option value="">Skip</Option>
              {retreatEmailStepTemplates.map((step) => (
                <Option key={step.key} value={step.key}>
                  {step.display_id ? `#${step.display_id} ` : ''}{step.title || step.key}
                </Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item noStyle shouldUpdate={(previous, current) => previous.bookingFlowStepKey !== current.bookingFlowStepKey}>
            {({ getFieldValue }) => getFieldValue('bookingFlowStepKey') ? (
              <Form.Item name="bookingFlowStatusOnSend" label="Booking step status after send" initialValue="completed">
                <Select>
                  <Option value="completed">Completed</Option>
                  <Option value="sent">Sent</Option>
                  <Option value="received">Received</Option>
                  <Option value="approved">Approved</Option>
                  <Option value="waived">Waived</Option>
                </Select>
              </Form.Item>
            ) : null}
          </Form.Item>

          <Form.Item
            name="subject"
            label="Subject"
            rules={[{ required: true, message: 'Subject is required' }]}
          >
            <Input placeholder="Email subject" onChange={() => { retreatEmailPreviewVersion.current += 1; setRetreatTranslations(null); }} readOnly={usesLocalizedRetreatTemplate} />
          </Form.Item>

          <Form.Item
            name="bodyText"
            label="Message"
            rules={[{ required: true, message: 'Message is required' }]}
          >
            <TextArea readOnly={usesLocalizedRetreatTemplate} onChange={() => { retreatEmailPreviewVersion.current += 1; setRetreatTranslations(null); retreatEmailForm.setFieldValue('bodyHtml', ''); }} rows={12} placeholder="Write the email that should be sent to everyone in this retreat." />
          </Form.Item>

          <Form.Item name="translateWithAi" valuePropName="checked" initialValue={false}
            extra={retreatEmailTemplateId ? 'Saved templates use their existing language versions.' : 'AI prepares English, Czech and Polish versions for review. Each included client receives their preferred language; clients without a saved language receive English. Turn off to send exactly what you wrote.'}>
            <Checkbox disabled={Boolean(retreatEmailTemplateId)}>Translate custom message for each recipient with AI</Checkbox>
          </Form.Item>
          {translateCustomRetreatEmail && <div className="mb-5 space-y-3">
            <Button onClick={prepareRetreatTranslations} loading={retreatTranslating} disabled={retreatEmailLoading}>Prepare translations</Button>
            {retreatTranslationError && <p role="alert" className="text-red-700">{retreatTranslationError}</p>}
            {!retreatTranslationsReady && <p className="text-sm text-gray-600">Prepare and review translations before sending. After editing the subject or message, prepare them again.</p>}
            {retreatTranslationsReady && retreatTranslations && <div aria-label="AI translation previews" className="space-y-3">
              <p className="text-sm text-gray-600">Review these translations, then use Send below. Preparing translations does not send an email.</p>
              {(['en', 'cz', 'pl'] as const).map(language => <details key={language} className="rounded-md border border-gray-200 p-3">
                <summary className="cursor-pointer font-medium">{{ en: 'English', cz: 'Czech', pl: 'Polish' }[language]}</summary>
                <h4 className="mt-2 font-medium">{retreatTranslations.variants[language].subject}</h4>
                <p className="mt-2 whitespace-pre-wrap">{retreatTranslations.variants[language].bodyText}</p>
              </details>)}
            </div>}
          </div>}

          <div className="flex justify-end gap-3">
            <Button onClick={() => setShowRetreatEmailModal(false)}>
              Cancel
            </Button>
            <Button
              type="primary"
              htmlType="submit"
              loading={retreatEmailLoading}
              disabled={retreatEmailRecipientCount === 0 || retreatTranslating || (translateCustomRetreatEmail && !retreatTranslationsReady)}
            >
              Send to {retreatEmailRecipientCount}
            </Button>
          </div>
        </Form>
      </Modal>

      {/* Existing Client Selector Modal */}
      <SearchableClientSelector
        isVisible={showExistingClientModal}
        onClose={() => setShowExistingClientModal(false)}
        onSelectClient={handleExistingClientSelect}
        title="Add Existing Client to Retreat"
      />


      {/* Retreat Edit Modal */}
      {showRetreatEditModal && (
        <div className="modal-overlay">
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h3>✏️ Edit Retreat</h3>
            <form onSubmit={handleRetreatSubmit}>
              <div className="form-group">
                <label htmlFor="retreat-name">Name:</label>
                <input
                  type="text"
                  id="retreat-name"
                  name="name"
                  value={retreatFormData.name || ''}
                  onChange={handleRetreatInputChange}
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="retreat-code">Code:</label>
                <input
                  type="text"
                  id="retreat-code"
                  name="code"
                  value={retreatFormData.code || retreatFormData.retreatCode || ''}
                  onChange={(event) => {
                    const value = event.target.value;
                    setRetreatFormData(prev => ({
                      ...prev,
                      code: value,
                      retreatCode: value,
                    }));
                  }}
                  placeholder="e.g. JNO-09-22-26"
                />
              </div>

              <div className="form-group">
                <label htmlFor="retreat-startDate">Start Date:</label>
                <input
                  type="date"
                  id="retreat-startDate"
                  name="startDate"
                  value={retreatFormData.startDate ? new Date(retreatFormData.startDate).toISOString().split('T')[0] : ''}
                  onChange={handleRetreatInputChange}
                />
              </div>

              <div className="form-group">
                <label htmlFor="retreat-endDate">End Date:</label>
                <input
                  type="date"
                  id="retreat-endDate"
                  name="endDate"
                  value={retreatFormData.endDate ? new Date(retreatFormData.endDate).toISOString().split('T')[0] : ''}
                  onChange={handleRetreatInputChange}
                />
              </div>

              <div className="form-group">
                <label htmlFor="retreat-startTime">Start Time:</label>
                <input
                  type="time"
                  id="retreat-startTime"
                  name="startTime"
                  value={retreatFormData.startTime || ''}
                  onChange={handleRetreatInputChange}
                />
              </div>

              <div className="form-group">
                <label htmlFor="retreat-endTime">End Time:</label>
                <input
                  type="time"
                  id="retreat-endTime"
                  name="endTime"
                  value={retreatFormData.endTime || ''}
                  onChange={handleRetreatInputChange}
                />
              </div>

              <div className="form-group">
                <label htmlFor="retreat-capacity">Capacity:</label>
                <input
                  type="number"
                  id="retreat-capacity"
                  name="capacity"
                  value={retreatFormData.capacity || ''}
                  onChange={handleRetreatInputChange}
                  min="0"
                />
              </div>
              <div className="form-group">
                <label htmlFor="retreat-ceremonyCount">Number of ceremonies:</label>
                <input type="number" min="1" id="retreat-ceremonyCount" name="ceremonyCount"
                  value={retreatFormData.ceremonyCount ?? 2} onChange={handleRetreatInputChange} />
              </div>

              <div className="form-group">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <label>Retreat helpers and cooks:</label>
                  <button
                    type="button"
                    onClick={addStaffAssignment}
                    className="inline-flex items-center gap-2 rounded-md border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                  >
                    <Icon icon={Plus} className="h-4 w-4" />
                    Add person
                  </button>
                </div>

                <div className="space-y-3">
                  {(retreatFormData.retreatStaff || []).map((assignment, index) => (
                    <div key={`${assignment.contactId || 'staff'}-${index}`} className="rounded-md border border-gray-200 bg-gray-50 p-3">
                      <div className="grid gap-3 md:grid-cols-[150px_1fr_120px]">
                        <label className="block">
                          <span className="mb-1 block text-xs font-medium text-gray-600">Role</span>
                          <select
                            value={assignment.role || 'helper'}
                            onChange={(event) => handleStaffAssignmentChange(index, 'role', event.target.value)}
                            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                          >
                            {staffRoleOptions.map((option) => (
                              <option key={option.value} value={option.value}>{option.label}</option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-xs font-medium text-gray-600">Directory person</span>
                          <select
                            value={typeof assignment.contactId === 'object' ? assignment.contactId._id || '' : assignment.contactId || ''}
                            onChange={(event) => handleStaffAssignmentChange(index, 'contactId', event.target.value)}
                            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                          >
                            <option value="">Select helper or cook</option>
                            {staffDirectory.map((contact) => (
                              <option key={contact._id} value={contact._id}>
                                {contact.name} ({contact.role}){contact.phone ? ` - ${contact.phone}` : ''}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-xs font-medium text-gray-600">Planned salary</span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={assignment.plannedSalary ?? ''}
                            onChange={(event) => handleStaffAssignmentChange(index, 'plannedSalary', event.target.value)}
                            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                          />
                        </label>
                      </div>

                      <div className="mt-3 grid gap-3 md:grid-cols-4">
                        <label className="block">
                          <span className="mb-1 block text-xs font-medium text-gray-600">From date</span>
                          <input
                            type="date"
                            value={assignment.startDate ? formatDateForInput(assignment.startDate) : ''}
                            onChange={(event) => handleStaffAssignmentChange(index, 'startDate', event.target.value)}
                            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-xs font-medium text-gray-600">From time</span>
                          <input
                            type="time"
                            value={assignment.startTime || ''}
                            onChange={(event) => handleStaffAssignmentChange(index, 'startTime', event.target.value)}
                            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-xs font-medium text-gray-600">To date</span>
                          <input
                            type="date"
                            value={assignment.endDate ? formatDateForInput(assignment.endDate) : ''}
                            onChange={(event) => handleStaffAssignmentChange(index, 'endDate', event.target.value)}
                            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-xs font-medium text-gray-600">To time</span>
                          <input
                            type="time"
                            value={assignment.endTime || ''}
                            onChange={(event) => handleStaffAssignmentChange(index, 'endTime', event.target.value)}
                            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                          />
                        </label>
                      </div>

                      <div className="mt-3 grid gap-3 md:grid-cols-[1fr_1fr_120px_auto]">
                        <label className="block">
                          <span className="mb-1 block text-xs font-medium text-gray-600">Phone</span>
                          <input
                            value={assignment.phone || ''}
                            onChange={(event) => handleStaffAssignmentChange(index, 'phone', event.target.value)}
                            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-xs font-medium text-gray-600">Email</span>
                          <input
                            type="email"
                            value={assignment.email || ''}
                            onChange={(event) => handleStaffAssignmentChange(index, 'email', event.target.value)}
                            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                          />
                        </label>
                        <label className="block">
                          <span className="mb-1 block text-xs font-medium text-gray-600">Currency</span>
                          <select
                            value={assignment.salaryCurrency || 'CZK'}
                            onChange={(event) => handleStaffAssignmentChange(index, 'salaryCurrency', event.target.value)}
                            className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                          >
                            <option value="CZK">CZK</option>
                            <option value="EUR">EUR</option>
                            <option value="USD">USD</option>
                            <option value="PLN">PLN</option><option value="GBP">GBP</option>
                          </select>
                        </label>
                        <button
                          type="button"
                          onClick={() => removeStaffAssignment(index)}
                          className="mt-5 inline-flex h-10 items-center justify-center rounded-md border border-red-200 bg-white px-3 text-sm font-medium text-red-700 hover:bg-red-50"
                          title="Remove assignment"
                          aria-label="Remove assignment"
                        >
                          <Icon icon={X} className="h-4 w-4" />
                        </button>
                      </div>

                      <label className="mt-3 block">
                        <span className="mb-1 block text-xs font-medium text-gray-600">Notes</span>
                        <textarea
                          value={assignment.notes || ''}
                          onChange={(event) => handleStaffAssignmentChange(index, 'notes', event.target.value)}
                          rows={2}
                          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                          placeholder="Arrival details, coverage, agreement notes..."
                        />
                      </label>
                    </div>
                  ))}

                  {(retreatFormData.retreatStaff || []).length === 0 && (
                    <div className="rounded-md border border-dashed border-gray-300 bg-gray-50 px-4 py-5 text-sm text-gray-500">
                      No helpers or cooks assigned yet. Add a person from the Contact Book helper/cook directory.
                    </div>
                  )}
                </div>
              </div>

              <div className="form-group">
                <label htmlFor="retreat-houseId">House:</label>
                <select
                  id="retreat-houseId"
                  name="houseId"
                  value={getHouseIdValue(retreatFormData.houseId)}
                  onChange={handleRetreatInputChange}
                >
                  <option value="">Select a house</option>
                  {houses.map(house => (
                    <option key={house._id} value={house._id}>
                      {house.name || house.city || 'Unnamed House'}{house.address ? ` - ${house.address}` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="retreat-status">Status:</label>
                <select
                  id="retreat-status"
                  name="status"
                  value={retreatFormData.status || 'upcoming'}
                  onChange={handleRetreatInputChange}
                >
                  <option value="upcoming">Upcoming</option>
                  <option value="active">Active</option>
                  <option value="completed">Completed</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="retreat-type">Type:</label>
                <select
                  id="retreat-type"
                  name="type"
                  value={retreatFormData.type || EventType.REGULAR}
                  onChange={handleRetreatInputChange}
                >
                  <option value="regular">Regular</option>
                  <option value="booster">Booster</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="retreat-description">Description:</label>
                <textarea
                  id="retreat-description"
                  name="description"
                  value={retreatFormData.description || ''}
                  onChange={handleRetreatInputChange}
                  rows={3}
                />
              </div>

              <div className="form-buttons">
                <button type="button" onClick={() => setShowRetreatEditModal(false)} className="cancel-btn">Cancel</button>
                <button type="submit" className="save-btn">Update Retreat</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default RetreatDetailView;
