import Modal from './ui/Modal';
import PaymentRequestShare from './PaymentRequestShare';
import PaymentRequestDepositConsent from './PaymentRequestDepositConsent';
import './PaymentRequestsGrid.css';
import { Dropdown, Select, Tooltip } from 'antd';
import DuplicatePaymentRequestButton from './DuplicatePaymentRequestButton';
import RequestExistingPayment from './RequestExistingPayment';
import { authService } from '../services/authService';
import { useFinancePermission } from '../finance/FinanceAccessContext';
import RequestBookingAction from './RequestBookingAction';
import { requestBookingReferences } from './requestBookingState';
import PaymentRequestBookingLinks from './PaymentRequestBookingLinks';
import { AlertTriangle, CheckCircle, ChevronDown, Clock, Copy as CopyIcon, DollarSign, Edit2, ExternalLink, Eye, MoreVertical, Plus, Search as SearchIcon, Send as SendIcon, Settings, SlidersHorizontal, Slash, Trash2, X } from 'lucide-react';
import { NAVIGATION } from '../navigation/navigation';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { paymentRequestsApi, serviceRequestsApi } from '../services/api';
import { API_BASE_URL } from '../config/api.config';
import LoadingSpinner from './LoadingSpinner';
import ClientAvatar from './ClientAvatar';
import EmailComposeModal, { EmailComposeInitialValues } from './EmailComposeModal';
import { formatCalendarDate, parseCalendarDate } from '../utils/dateFormat';
import { paymentRequestFinancialSummary } from './bookingFinancialSummary';
import { getIbogaReadyPaymentUrl, getPolishWebsitePaymentUrl, getPreferredPaymentUrl } from './paymentRequestLinks';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { useToast } from '../hooks/useToast';
import Toast from './Toast';
import { emptyRequestFilters, matchesRequestFilters, requestFilterError, requestRetreatOptions } from './paymentRequestFilters';

const Icon: React.FC<{ icon: any; className?: string }> = ({ icon: IconComponent, className }) => {
  return <IconComponent className={className} />;
};

const resolveClient = (clientValue: any) => {
  if (!clientValue) return { id: '', name: 'Unknown Client', displayId: '', email: '', firstName: '', language: 'en', record: undefined };
  if (typeof clientValue === 'string') return { id: clientValue, name: clientValue, displayId: '', email: '', firstName: '', language: 'en', record: undefined };
  return {
    id: clientValue._id || clientValue.id || '',
    name: `${clientValue.firstName || ''} ${clientValue.lastName || ''}`.trim() || 'Unknown Client',
    displayId: clientValue.display_id ? `#${clientValue.display_id}` : '',
    email: clientValue.email || '',
    firstName: clientValue.firstName || '',
    language: clientValue.preferredLanguage || clientValue.preferred_language || clientValue.language || 'en',
    record: clientValue,
  };
};

const resolveRetreat = (retreatValue: any) => {
  if (!retreatValue) return 'Unknown Retreat';
  if (typeof retreatValue === 'string') return retreatValue;
  return retreatValue.retreatCode || retreatValue.code || retreatValue.name || 'Unknown Retreat';
};

const getPublicPaymentApiUrl = (request: any) => (
  request?.publicHash ? `${API_BASE_URL}/public/${request.context === 'standalone_service' ? 'service-payment-requests' : 'invoices'}/${request.publicHash}` : ''
);

const formatAmount = (amount: any, currency: string) => {
  const numericAmount = Number(amount || 0);
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) return '';
  return `${numericAmount.toLocaleString()} ${currency || ''}`.trim();
};

type PaymentRequestSortKey = 'invoice' | 'client' | 'retreat' | 'date' | 'paidDate' | 'requested' | 'usd' | 'currency' | 'status';
type SortDirection = 'asc' | 'desc';

const PaymentRequestsGrid: React.FC = () => {
  const canFinance=useFinancePermission();
  const { toast, showSuccess, showError, dismiss: dismissToast } = useToast();
  const navigate = useNavigate();
  const [paymentRequests, setPaymentRequests] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedSendRequest, setSelectedSendRequest] = useState<any | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [documentKind, setDocumentKind] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [details, setDetails] = useState(emptyRequestFilters);
  const retreatOptions = useMemo(() => requestRetreatOptions(paymentRequests), [paymentRequests]);
  const filterError = requestFilterError(details);
  const hasFilters = documentKind !== 'all' || paymentFilter !== 'all' || Boolean(searchTerm) || Object.values(details).some(Boolean);
  const currencies = [...new Set(paymentRequests.map(request => paymentRequestFinancialSummary(request).currency).filter(Boolean))].sort();
  const [sortKey, setSortKey] = useState<PaymentRequestSortKey>('date');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [linkingRequest,setLinkingRequest] = useState<any>(null);
  const [cancellingRequest, setCancellingRequest] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState('Client did not pay');
  const [cancelling, setCancelling] = useState(false);
  const [shareRequest, setShareRequest] = useState<any | null>(null);
  const [depositConsentRequest, setDepositConsentRequest] = useState<any | null>(null);
  const [openActionMenu, setOpenActionMenu] = useState<string | null>(null);
  const [filtersPopoverOpen, setFiltersPopoverOpen] = useState(false);
  const filterBarRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!filtersPopoverOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (!filterBarRef.current?.contains(event.target as Node)) setFiltersPopoverOpen(false);
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, [filtersPopoverOpen]);

  const fetchPaymentRequests = async (failLoud = false) => {
    try {
      if (!failLoud) setLoading(true);
      const response = await paymentRequestsApi.getAllFresh();
      setPaymentRequests(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      console.error('Error fetching payment requests:', error);
      if (failLoud) throw error;
      setPaymentRequests([]);
    } finally {
      if (!failLoud) setLoading(false);
    }
  };

  useEffect(() => {
    fetchPaymentRequests();
  }, []);

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this payment request?')) return;
    try {
      await paymentRequestsApi.delete(id);
      fetchPaymentRequests();
    } catch (error) {
      console.error('Error deleting payment request:', error);
      showError(apiErrorMessage(error, 'Could not delete this payment request.'));
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancellingRequest?._id) return;
    setCancelling(true);
    try {
      await paymentRequestsApi.cancel(cancellingRequest._id, cancelReason);
      setPaymentRequests((current) =>
        current.map((req) =>
          req._id === cancellingRequest._id
            ? { ...req, status: 'cancelled', cancellationReason: cancelReason, cancelledAt: new Date() }
            : req
        )
      );
      setCancellingRequest(null);
      showSuccess('Invoice cancelled (storno).');
    } catch (error: any) {
      showError(apiErrorMessage(error, 'Unable to cancel this invoice.'));
    } finally {
      setCancelling(false);
    }
  };

  const handleSendPaymentRequest = (request: any) => {
    if (request.publicLinkRevokedAt || request.status === 'cancelled') { showError('Restore an active private link before sending.'); return; }
    if (!request.publicHash) {
      showError('This payment request does not have a public hash yet. Open and save it once, then send it.');
      return;
    }
    setSelectedSendRequest(request);
  };

  const copyToClipboard = async (value: string) => {
    await navigator.clipboard.writeText(value);
    showSuccess('Copied.');
  };

  const buildPaymentEmail = (request: any): EmailComposeInitialValues => {
    const client = resolveClient(request.clientId || (request.serviceDocument?.client ? {firstName:request.serviceDocument.client.name,email:request.serviceDocument.client.email} : undefined));
    const retreat = request.context === 'standalone_service' ? request.serviceDocument?.title || 'Standalone service' : resolveRetreat(request.retreatId);
    const paymentUrl = getPreferredPaymentUrl(request);
    const invoiceNumber = request.invoiceNumber || request.display_id || request._id;
    const financials = paymentRequestFinancialSummary(request);
    const requestedAmount = formatAmount(financials.requested, financials.currency);
    const totalAmount = formatAmount(financials.quotedPrice, financials.currency);
    const greetingName = client.firstName || client.name || 'there';

    return {
      to: client.email,
      subject: `Payment request ${invoiceNumber}`,
      bodyText: [
        `Hi ${greetingName},`,
        '',
        `Your payment request for ${retreat} is ready.`,
        ...(requestedAmount ? [`Requested amount: ${requestedAmount}`] : []),
        ...(totalAmount ? [`${request.context === 'standalone_service' ? 'Total' : 'Total retreat price'}: ${totalAmount}`] : []),
        '',
        'Please open the private link below to review your payment request and payment terms:',
        paymentUrl,
        '',
        'Thank you,',
        'Iboga Spirit',
      ].join('\n'),
      clientId: typeof request.clientId === 'string' ? request.clientId : request.clientId?._id,
      retreatId: typeof request.retreatId === 'string' ? request.retreatId : request.retreatId?._id,
      relatedEntityType: 'payment_request',
      relatedEntityId: request._id,
      templateKey: 'payment_request_due',
      requestedLanguage: client.language,
      variables: {
        client: { ...client, fullName: client.name },
        retreat: { code: retreat },
        paymentRequest: request,
        paymentUrl,
        paymentApiUrl: getPublicPaymentApiUrl(request),
      },
    };
  };

  // Presentation-only copy for the status pill. Does not change the underlying stored status
  // value or any `request.status === '...'` comparison used elsewhere in this file (e.g. button/menu
  // gating for cancel/delete) — those must keep comparing against the real value ('cancelled', etc.).
  const statusLabel: Record<string, string> = { paid: 'Paid', sent: 'Sent', overdue: 'Overdue', cancelled: 'Void', pending: 'Pending' };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'paid':
        return 'bg-green-100 text-green-800';
      case 'sent':
        return 'bg-blue-100 text-blue-800';
      case 'overdue':
        return 'bg-red-100 text-red-800';
      case 'cancelled':
        return 'bg-gray-100 text-gray-800';
      default:
        return 'bg-yellow-100 text-yellow-800';
    }
  };

  const filteredRequests = useMemo(() => {
    const term = searchTerm.toLowerCase();

    return paymentRequests.filter((request) => {
      if (documentKind === 'booking' && request.context === 'standalone_service' || documentKind === 'itemized' && request.context !== 'standalone_service') return false;
      if (filterError || !matchesRequestFilters(request, details)) return false;
      const paid = request.status === 'paid';
      const hasBooking = requestBookingReferences(request).size > 0 || Boolean((request as any).participantBookings?.length);
      if (paymentFilter === 'paid' && !paid) return false;
      if (paymentFilter === 'unpaid' && !['pending', 'sent', 'overdue'].includes(request.status || 'pending')) return false;
      if (paymentFilter === 'paid-unbooked' && (!paid || hasBooking)) return false;
      if (!term) return true;
      const client = resolveClient(request.clientId || (request.serviceDocument?.client ? {firstName:request.serviceDocument.client.name,email:request.serviceDocument.client.email} : undefined));
      const retreat = request.context === 'standalone_service' ? request.serviceDocument?.title || 'Standalone service' : resolveRetreat(request.retreatId);
      return (
        String(paymentRequestFinancialSummary(request).requested).includes(term) ||
        paymentRequestFinancialSummary(request).requested.toLocaleString().toLowerCase().includes(term) ||
        String(request.display_id || '').includes(term) ||
        client.name.toLowerCase().includes(term) ||
        client.displayId.toLowerCase().includes(term) ||
        retreat.toLowerCase().includes(term) ||
        (request.currency || '').toLowerCase().includes(term) ||
        (request.invoiceNumber || '').toLowerCase().includes(term) ||
        (request.publicHash || '').toLowerCase().includes(term) ||
        (request.note || request.notes || '').toLowerCase().includes(term)
      );
    });
  }, [documentKind, paymentRequests, searchTerm, paymentFilter, details, filterError]);

  const getSortValue = (request: any, key: PaymentRequestSortKey) => {
    const client = resolveClient(request.clientId || (request.serviceDocument?.client ? {firstName:request.serviceDocument.client.name,email:request.serviceDocument.client.email} : undefined));
    const retreat = request.context === 'standalone_service' ? request.serviceDocument?.title || 'Standalone service' : resolveRetreat(request.retreatId);

    switch (key) {
      case 'invoice':
        return Number(request.display_id || request.invoiceNumber) || String(request.invoiceNumber || '').toLowerCase();
      case 'client':
        return client.name.toLowerCase();
      case 'retreat':
        return retreat.toLowerCase();
      case 'date':
        return parseCalendarDate(request.paymentDate)?.getTime() || 0;
      case 'paidDate':
        return parseCalendarDate(request.paidDate)?.getTime() || 0;
      case 'requested':
        return paymentRequestFinancialSummary(request).requested;
      case 'usd':
        return Number(request.usd_amount || 0);
      case 'currency':
        return String(request.currency || '').toLowerCase();
      case 'status':
        return String(request.status || '').toLowerCase();
      default:
        return '';
    }
  };

  const sortedRequests = useMemo(() => {
    return [...filteredRequests].sort((a, b) => {
      const aValue = getSortValue(a, sortKey);
      const bValue = getSortValue(b, sortKey);
      const direction = sortDirection === 'asc' ? 1 : -1;

      if (typeof aValue === 'number' && typeof bValue === 'number') {
        return (aValue - bValue) * direction;
      }

      return String(aValue).localeCompare(String(bValue), undefined, { numeric: true, sensitivity: 'base' }) * direction;
    });
  }, [filteredRequests, sortDirection, sortKey]);

  const handleSort = (key: PaymentRequestSortKey) => {
    if (sortKey === key) {
      setSortDirection((direction) => direction === 'asc' ? 'desc' : 'asc');
      return;
    }

    setSortKey(key);
    setSortDirection(key === 'date' || key === 'invoice' || key === 'requested' || key === 'usd' ? 'desc' : 'asc');
  };

  const renderSortableHeader = (key: PaymentRequestSortKey, label: string, visibleLabel = label) => (
    <button
      type="button"
      aria-label={label}
      onClick={() => handleSort(key)}
      className="inline-flex items-center gap-1 text-xs font-medium uppercase text-gray-500 hover:text-gray-900"
    >
      {visibleLabel}
      <Icon
        icon={ChevronDown}
        className={`h-3 w-3 transition-transform ${sortKey === key && sortDirection === 'asc' ? 'rotate-180' : ''} ${sortKey === key ? 'opacity-100' : 'opacity-35'}`}
      />
    </button>
  );

  if (loading) {
    return <LoadingSpinner message="Loading payment requests..." />;
  }

  return (
    <div className="payment-request-workspace p-6">
      <Toast toast={toast} onDismiss={dismissToast} />
      <div className="mb-6 flex flex-wrap items-start gap-4">
        <div className="flex-1 min-w-0 basis-52">
          <h1 className="text-2xl font-semibold text-gray-900">{NAVIGATION['payment-requests'].label}</h1>
          <p className="request-grid-summary">{filteredRequests.filter(request => ['pending', 'sent', 'overdue'].includes(request.status || 'pending')).length} awaiting payment · {filteredRequests.length} total{hasFilters ? ' · filtered results' : ''}</p>
        </div>
        <Dropdown trigger={['click']} menu={{ items: [
          { key: 'booking-review', label: <Link to="/admin/payment-requests/booking-review">Booking link review</Link> },
          { key: 'new-standalone', label: <Link to="/admin/payment-requests/services/new"><div>New standalone service request<div className="text-xs font-normal text-gray-500">Itemized · no booking required</div></div></Link> },
          { key: 'service-settings', label: <Link to="/admin/payment-requests/services/settings">Service & policy settings</Link> },
        ] }}>
          <button
            type="button"
            className="inline-flex w-auto shrink-0 items-center justify-center rounded-md border border-gray-300 bg-white p-2.5 text-gray-700 hover:bg-gray-50"
            aria-label="More payment request actions"
            title="Booking link review, standalone requests and settings"
          >
            <Icon icon={MoreVertical} className="w-4 h-4" />
          </button>
        </Dropdown>
        <button
          onClick={() => navigate('/admin/payment-requests/types')}
          className="inline-flex w-auto shrink-0 items-center gap-2 whitespace-nowrap px-4 py-2 rounded-md border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
          aria-label="Manage payment request types"
        >
          <Icon icon={Settings} className="w-4 h-4" />
          Request Types
        </button>
        <button
          onClick={() => navigate('/admin/payment-requests/new')}
          aria-label="Add Payment Request" className="request-grid-new inline-flex w-auto shrink-0 items-center gap-2 whitespace-nowrap px-4 py-2 rounded-md text-white"
        >
          <Icon icon={Plus} className="w-4 h-4" />
          New request
        </button>
      </div>

      <div ref={filterBarRef} className="relative mb-4">
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-gray-200 bg-white p-3">
          <div className="relative min-w-[220px] flex-1 sm:flex-none sm:w-64">
            <Icon icon={SearchIcon} className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              aria-label="Search payment requests"
              placeholder="Search client, retreat, amount or invoice…"
              className="w-full rounded-md border border-gray-300 py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <select aria-label="Payment status" value={paymentFilter} onChange={event => setPaymentFilter(event.target.value)} className="rounded-md border border-gray-300 px-3 py-2 text-sm">
            <option value="all">All payment requests</option>
            <option value="unpaid">Unpaid</option>
            <option value="paid">Paid</option>
            <option value="paid-unbooked">Paid without bookings</option>
          </select>
          <div className="flex min-w-[200px] max-w-xs flex-1 items-center gap-1 sm:flex-none">
            <Select id="request-retreat-filter" aria-label="Retreat" className="min-w-0 flex-1"
              virtual={false} showSearch optionFilterProp="label" placeholder="All retreats"
              value={details.retreatId || undefined}
              options={[{ value: '', label: 'All retreats' }, ...retreatOptions]}
              optionRender={option => <div className="whitespace-normal break-words">{option.label}</div>}
              notFoundContent="No retreats found"
              onChange={retreatId => setDetails(current => ({ ...current, retreatId }))} />
            {details.retreatId && <button type="button" className="shrink-0 text-sm text-blue-700 underline" onClick={() => setDetails(current => ({ ...current, retreatId: '' }))}>Clear retreat</button>}
          </div>
          <button
            type="button"
            aria-pressed={filtersPopoverOpen}
            aria-expanded={filtersPopoverOpen}
            aria-controls="payment-request-filters"
            onClick={() => setFiltersPopoverOpen(value => !value)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm font-semibold ${filtersPopoverOpen ? 'border-gray-400 bg-gray-100 text-gray-900' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50'}`}
          >
            <Icon icon={SlidersHorizontal} className="h-4 w-4" />
            More filters
          </button>
          <div className="ml-auto flex items-center gap-3 whitespace-nowrap text-sm">
            <span className="text-gray-600" role="status">{filteredRequests.length} of {paymentRequests.length} requests</span>
            {hasFilters && <button type="button" onClick={() => { setDocumentKind('all'); setPaymentFilter('all'); setSearchTerm(''); setDetails(emptyRequestFilters); }} className="font-semibold text-blue-700 hover:underline">Clear filters</button>}
          </div>
        </div>

        {paymentFilter === 'paid-unbooked' && <p className="mt-2 text-sm text-gray-600">This filter checks saved request links. Use <Link className="text-blue-700 underline" to="/admin/payment-requests/booking-review">Booking link review</Link> to find existing bookings and repair missing links.</p>}

        {filtersPopoverOpen && (
          <div id="payment-request-filters" role="region" aria-label="More payment request filters" className="absolute left-0 top-full z-30 mt-2 w-full max-w-2xl rounded-md border border-gray-200 bg-white p-4 shadow-lg">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-gray-900">More filters</span>
              <button type="button" aria-label="Close filters" onClick={() => setFiltersPopoverOpen(false)} className="rounded-md p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                <Icon icon={X} className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <label className="min-w-0 text-sm font-medium">Document kind
                <select aria-label="Document kind" value={documentKind} onChange={e=>setDocumentKind(e.target.value)} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2"><option value="all">All documents</option><option value="booking">Booking payment requests</option><option value="itemized">Itemized requests / invoices</option></select>
              </label>
              {([
                ['clientName', 'Client name', 'text'],
                ['amountMin', 'Requested amount from', 'number'],
                ['amountMax', 'Requested amount to', 'number'],
                ['dateFrom', 'Request date from', 'date'],
                ['dateTo', 'Request date to', 'date'],
              ] as const).map(([key, label, type]) => <label key={key} className="min-w-0 text-sm font-medium">{label}
                <input type={type} value={details[key]} onChange={event => setDetails(current => ({ ...current, [key]: event.target.value }))}
                  {...(type === 'number' ? { min: 0, step: '0.01' } : {})}
                  className="mt-1 block w-full min-w-0 rounded-md border border-gray-300 px-3 py-2" />
              </label>)}
              <label className="min-w-0 text-sm font-medium">Currency
                <select aria-label="Currency" value={details.currency} onChange={event => setDetails(current => ({ ...current, currency: event.target.value }))} className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2">
                  <option value="">All currencies</option>{currencies.map(currency => <option key={currency} value={currency}>{currency}</option>)}
                </select>
              </label>
            </div>
            <p className="mt-3 text-xs text-gray-500">All filters apply together. Amounts use the requested amount in the selected currency. Dates include both days in the Request Date column.</p>
            {filterError && <p role="alert" className="mt-3 text-sm text-red-700">{filterError}</p>}
          </div>
        )}
      </div>

      <div className="workspace-mobile-sort"><label htmlFor="mobile-request-sort">Sort by</label><select id="mobile-request-sort" value={sortKey} onChange={event => setSortKey(event.target.value as PaymentRequestSortKey)}><option value="invoice">Invoice number</option><option value="client">Client</option><option value="retreat">Retreat</option><option value="date">Request date</option><option value="paidDate">Paid date</option><option value="requested">Amount</option><option value="usd">USD amount</option><option value="currency">Currency</option><option value="status">Status</option></select><button type="button" onClick={() => setSortDirection(value => value === 'asc' ? 'desc' : 'asc')} aria-label="Reverse request sort order">{sortDirection === 'asc' ? '↑' : '↓'}</button></div>
      {sortedRequests.length === 0 && <div role="status" className="workspace-empty-state">{hasFilters ? 'No payment requests match your filters. Adjust or clear the filters.' : 'No payment requests yet. Create a request to start tracking client payments.'}</div>}
      <div className={`bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden ${sortedRequests.length === 0 ? 'hidden' : ''}`}>
        <div className="request-grid-scroll overflow-x-auto" role="region" aria-label="Payment requests table" tabIndex={0}>
          <table className="workspace-request-table compact-request-table min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left">{renderSortableHeader('invoice', 'Invoice #')}</th>
                <th className="w-44 px-3 py-3 text-left">{renderSortableHeader('client', 'Client')}</th>
                <th className="px-4 py-3 text-left">Booking</th>
                <th className="px-4 py-3 text-left">{renderSortableHeader('date', 'Request Date', 'Requested')}</th>
                <th className="px-4 py-3 text-left">{renderSortableHeader('paidDate', 'Paid Date', 'Paid')}</th>
                <th className="px-4 py-3 text-left">{renderSortableHeader('requested', 'Requested amount', 'Amount')}</th>
                <th className="px-4 py-3 text-left">{renderSortableHeader('status', 'Status')}</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {sortedRequests.map((request) => {
                const client = resolveClient(request.clientId || (request.serviceDocument?.client ? {firstName:request.serviceDocument.client.name,email:request.serviceDocument.client.email} : undefined));
                const retreat = request.context === 'standalone_service' ? request.serviceDocument?.title || 'Standalone service' : resolveRetreat(request.retreatId);
                const retreatId = typeof request.retreatId === 'string' ? request.retreatId : request.retreatId?._id || request.retreatId?.id;
                const financials = paymentRequestFinancialSummary(request);
                const hasUsd = request.usd_amount !== undefined && request.usd_amount !== null && request.usd_amount !== '' && Number.isFinite(Number(request.usd_amount));
                const usdTooltip = hasUsd ? `Recorded USD equivalent: ${Number(request.usd_amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD` : 'USD equivalent not available';
                return (
                  <tr key={request._id} className="hover:bg-gray-50">
                    <td data-label="Invoice" className="px-4 py-4 whitespace-nowrap text-sm font-semibold text-gray-900">
                      <button
                        type="button"
                        onClick={() => navigate(request.context === 'standalone_service' ? `/admin/payment-requests/services/${request._id}` : `/admin/payment-requests/${request._id}`)}
                        className="font-semibold text-gray-900 hover:underline"
                        title="View payment request"
                      >
                        {request.invoiceNumber || (request.display_id ? `#${request.display_id}` : 'n/a')}
                      </button>
                      <div className="text-xs font-normal text-teal-700">{request.context === 'standalone_service' ? request.invoiceDocument ? `Itemized · ${request.invoiceDocument.number}` : 'Itemized payment request' : 'Booking payment request'}</div>
                    </td>
                    <td data-label="Client" className="request-grid-client px-3 py-4">
                      <div className="flex items-center gap-2">
                        <ClientAvatar client={client.record} name={client.name} />
                        <div className="min-w-0">
                          <div className="request-grid-client-name font-medium text-gray-900" title={client.name}>{client.name}</div>
                          {client.displayId && (
                            <div className="request-grid-client-meta text-xs font-semibold">
                              {client.id ? (
                                <Link
                                  to={`/admin/clients/${client.id}`}
                                  className="text-blue-700 hover:text-blue-900 hover:underline"
                                  title="Open client profile"
                                >
                                  {client.displayId}
                                </Link>
                              ) : (
                                <span className="text-blue-700">{client.displayId}</span>
                              )}
                            </div>
                          )}
                          <div className="request-grid-retreat break-words text-xs text-gray-600">
                            {request.context !== 'standalone_service' && retreatId ? <Link to={`/admin/retreats/${encodeURIComponent(retreatId)}`} className="text-teal-700 hover:underline" title="Open retreat">{retreat}</Link> : retreat}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td data-label="Booking" className="request-grid-booking px-4 py-4"><PaymentRequestBookingLinks request={request} />{request.status === 'paid' && !request.bookingId && <RequestBookingAction request={request} compact />}</td>
                    <td data-label="Requested on" className="px-4 py-4 whitespace-nowrap text-sm text-gray-700">
                      {formatCalendarDate(request.paymentDate)}
                    </td>
                    <td data-label="Paid on" className="px-4 py-4 whitespace-nowrap text-sm text-gray-700">
                      {request.paidDate ? formatCalendarDate(request.paidDate) : '-'}
                    </td>
                    <td data-label="Amount" className="request-grid-amount px-4 py-4 whitespace-nowrap text-sm text-gray-700">
                      {financials.currency === 'USD' ? <span>{financials.requested.toLocaleString()} USD</span> : <Tooltip trigger={['hover', 'focus', 'click']} title={usdTooltip}>
                        <span tabIndex={0} className="cursor-help rounded border-b border-dotted border-gray-400 focus:outline-none focus:ring-2 focus:ring-teal-600">{financials.requested.toLocaleString()} {financials.currency}</span>
                      </Tooltip>}
                    </td>
                    <td data-label="Status" className="px-4 py-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(request.status)}`}
                        title={request.status === 'cancelled' && request.cancellationReason ? `Cancelled: ${request.cancellationReason}` : undefined}
                      >
                        {request.status === 'paid' && <Icon icon={CheckCircle} className="w-3 h-3" />}
                        {request.status === 'pending' && <Icon icon={Clock} className="w-3 h-3" />}
                        {request.status === 'overdue' && <Icon icon={AlertTriangle} className="w-3 h-3" />}
                        {request.status === 'cancelled' && <Icon icon={Slash} className="w-3 h-3" />}
                        {statusLabel[request.status] || request.status}
                      </span>
                    </td>
                    <td data-label="Actions" className="request-grid-actions whitespace-nowrap bg-white px-2 py-4">
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          onClick={() => navigate(`/admin/payments/new?paymentRequestId=${request._id}`, { state: { returnTo: '/admin/payment-requests' } })}
                          className="icon-action-btn icon-action-btn-success"
                          title="Add payment from this request"
                          disabled={request.context === 'standalone_service' && ['paid','cancelled'].includes(request.status)}
                        >
                          <Icon icon={DollarSign} />
                        </button>
                        <button
                          onClick={() => handleSendPaymentRequest(request)}
                          className="icon-action-btn icon-action-btn-view disabled:opacity-50"
                          title="Compose payment request email"
                        >
                          <Icon icon={SendIcon} />
                        </button>
                        <button
                          onClick={() => navigate(request.context === 'standalone_service' ? `/admin/payment-requests/services/${request._id}` : `/admin/payment-requests/${request._id}`)}
                          className="icon-action-btn icon-action-btn-view"
                          title="View"
                        >
                          <Icon icon={Eye} />
                        </button>
                        <button
                          onClick={() => navigate(request.context === 'standalone_service' ? `/admin/payment-requests/services/${request._id}` : `/admin/payment-requests/${request._id}/edit`)}
                          className="icon-action-btn icon-action-btn-edit"
                          title={request.context === 'standalone_service' ? 'Open immutable service document' : 'Edit'}
                        >
                          <Icon icon={Edit2} />
                        </button>
                        <Dropdown trigger={['click']} open={openActionMenu === request._id} onOpenChange={(open, info) => { if (info.source === 'trigger') setOpenActionMenu(open ? request._id : null); }} menu={{ items: [
                          ...((authService.getUser()?.role === 'admin' || (authService.getUser()?.role === 'staff' && canFinance('finance.reconcile')))
                            && request.status !== 'cancelled' && !request.participantBookings?.length
                            ? [{ key: 'link-payment', label: 'Link existing payment', onClick: () => { setOpenActionMenu(null); setLinkingRequest(request); } }]
                            : []),
                          { key: 'share', label: 'Copy payment message or link', onClick: () => { setOpenActionMenu(null); setShareRequest(request); } },
                          ...(request.requestType === 'deposit' ? [{ key: 'deposit-consent', label: 'View signed consent', onClick: () => { setOpenActionMenu(null); setDepositConsentRequest(request); } }] : []),
                          { key: 'duplicate', label: <DuplicatePaymentRequestButton request={request} className="request-grid-duplicate" /> },
                          ...(canFinance('finance.requests') && request.status !== 'cancelled' && request.status !== 'paid' ? [{ key: 'cancel', label: 'Cancel invoice (Storno)', icon: <Slash size={16} />, danger: true, onClick: () => { setOpenActionMenu(null); setCancellingRequest(request); setCancelReason('Client did not pay'); } }] : []),
                          { key: 'delete', label: request.context === 'standalone_service' ? 'Use cancellation from the service document' : 'Delete', icon: <Trash2 size={16} />, disabled: !canFinance('finance.delete') || request.context === 'standalone_service', danger: true, onClick: () => { setOpenActionMenu(null); handleDelete(request._id); } },
                        ] }}>
                          <button type="button" className="icon-action-btn" title="More actions" aria-label={`More actions for request ${request.invoiceNumber || request.display_id || request._id}`}><MoreVertical aria-hidden="true" /></button>
                        </Dropdown>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {sortedRequests.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-gray-500">
                    {searchTerm ? 'No payment requests found matching your search' : 'No payment requests found'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={Boolean(shareRequest)} onClose={()=>setShareRequest(null)} title="Share payment request" size="lg">{shareRequest && <PaymentRequestShare key={shareRequest._id} request={shareRequest} initiallyOpen />}</Modal>
      <Modal open={Boolean(depositConsentRequest)} onClose={()=>setDepositConsentRequest(null)} title="Signed deposit consent" size="lg">{depositConsentRequest && <PaymentRequestDepositConsent key={depositConsentRequest._id} requestId={depositConsentRequest._id} />}</Modal>
      {selectedSendRequest && (
        <EmailComposeModal
          title="Send Payment Request"
          initialValues={buildPaymentEmail(selectedSendRequest)}
          onClose={() => setSelectedSendRequest(null)}
          onSent={async (email) => {
            if (email?.status && email.status !== 'sent') throw new Error('Delivery failed. Request status has not changed.');
            if (selectedSendRequest.context === 'standalone_service') await serviceRequestsApi.action(selectedSendRequest._id, 'sent');
            else await paymentRequestsApi.update(selectedSendRequest._id, {
              status: 'sent',
              sentAt: new Date().toISOString(),
              sentToClient: true,
            });
            await fetchPaymentRequests();
          }}
          extraContent={selectedSendRequest.publicHash ? (
            <div className="space-y-3 rounded-md border border-blue-100 bg-blue-50 p-3">
              <div>
                <div className="mb-1 text-xs font-semibold uppercase text-blue-800">Client payment URL</div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    readOnly
                    value={getIbogaReadyPaymentUrl(selectedSendRequest)}
                    className="min-w-0 flex-1 rounded-md border border-blue-200 bg-white px-3 py-2 text-xs text-gray-800"
                  />
                  <button
                    type="button"
                    onClick={() => copyToClipboard(getIbogaReadyPaymentUrl(selectedSendRequest))}
                    className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700"
                  >
                    <Icon icon={CopyIcon} className="h-4 w-4" />
                    Copy
                  </button>
                  <button
                    type="button"
                    onClick={() => window.open(getIbogaReadyPaymentUrl(selectedSendRequest), '_blank', 'noopener,noreferrer')}
                    className="inline-flex items-center justify-center gap-2 rounded-md border border-blue-200 bg-white px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50"
                  >
                    <Icon icon={ExternalLink} className="h-4 w-4" />
                    Open
                  </button>
                </div>
              </div>
              <div>
                <div className="mb-1 text-xs font-semibold uppercase text-blue-800">Polish ISCZ website URL</div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input readOnly value={getPolishWebsitePaymentUrl(selectedSendRequest)} className="min-w-0 flex-1 rounded-md border border-blue-200 bg-white px-3 py-2 text-xs text-gray-800" />
                  <button type="button" onClick={() => copyToClipboard(getPolishWebsitePaymentUrl(selectedSendRequest))} className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-600 px-3 py-2 text-xs font-medium text-white hover:bg-blue-700"><Icon icon={CopyIcon} className="h-4 w-4" />Copy</button>
                  <button type="button" onClick={() => window.open(getPolishWebsitePaymentUrl(selectedSendRequest), '_blank', 'noopener,noreferrer')} className="inline-flex items-center justify-center gap-2 rounded-md border border-blue-200 bg-white px-3 py-2 text-xs font-medium text-blue-700 hover:bg-blue-50"><Icon icon={ExternalLink} className="h-4 w-4" />Open</button>
                </div>
              </div>
              <div>
                <div className="mb-1 text-xs font-semibold uppercase text-blue-800">API</div>
                <input
                  readOnly
                  value={`GET ${getPublicPaymentApiUrl(selectedSendRequest)}`}
                  className="w-full rounded-md border border-blue-200 bg-white px-3 py-2 text-xs text-gray-800"
                />
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              This payment request does not have a public hash yet. Open and save it once, then use this send button again.
            </div>
          )}
        />
      )}

      {linkingRequest && <RequestExistingPayment key={linkingRequest._id} request={linkingRequest} onClose={()=>setLinkingRequest(null)} onLinked={()=>fetchPaymentRequests(true)} />}
      {cancellingRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black bg-opacity-50 p-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-gray-900">Cancel Invoice (Storno)</h3>
            <p className="mt-2 text-sm text-gray-600">
              Are you sure you want to cancel Invoice #{cancellingRequest.invoiceNumber || cancellingRequest.display_id}? The public payment link will show this invoice as cancelled and disable payment.
            </p>
            <div className="mt-4">
              <label className="block text-sm font-medium text-gray-700">Reason for cancellation</label>
              <select
                value={['Client did not pay', 'Booking cancelled', 'Duplicate invoice', 'Changed terms / reissued'].includes(cancelReason) ? cancelReason : 'custom'}
                onChange={(e) => {
                  if (e.target.value !== 'custom') setCancelReason(e.target.value);
                  else setCancelReason('');
                }}
                className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                <option value="Client did not pay">Client did not pay</option>
                <option value="Booking cancelled">Booking cancelled</option>
                <option value="Duplicate invoice">Duplicate invoice</option>
                <option value="Changed terms / reissued">Changed terms / reissued</option>
                <option value="custom">Other (enter below)</option>
              </select>
              <textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Enter or customize cancellation reason..."
                rows={2}
                className="mt-2 w-full rounded-md border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={cancelling}
                onClick={() => setCancellingRequest(null)}
                className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Keep Invoice
              </button>
              <button
                type="button"
                disabled={cancelling || !cancelReason.trim()}
                onClick={handleConfirmCancel}
                className="rounded-md bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PaymentRequestsGrid;
