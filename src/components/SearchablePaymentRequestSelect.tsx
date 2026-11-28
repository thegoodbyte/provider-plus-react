import { Search as SearchIcon, X } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { paymentRequestsApi } from '../services/api';
import { PaymentRequest, Client, Retreat } from '../types';
import AppleButton from './AppleButton';

type PaymentRequestOption = PaymentRequest & {
  clientId?: string | Client;
  retreatId?: string | Retreat;
};

const Icon: React.FC<{ icon: any; className?: string }> = ({ icon: IconComponent, className }) => {
  return <IconComponent className={className} />;
};

interface Props {
  selectedPaymentRequestId?: string;
  onPaymentRequestSelect: (paymentRequestId: string, paymentRequest?: PaymentRequestOption) => void;
  placeholder?: string;
  className?: string;
  clientId?: string;
  retreatId?: string;
}

const resolveClient = (clientValue: any) => {
  if (!clientValue) return 'Unknown Client';
  if (typeof clientValue === 'string') return clientValue;
  return `${clientValue.firstName || ''} ${clientValue.lastName || ''}`.trim() || 'Unknown Client';
};

const resolveRetreat = (retreatValue: any) => {
  if (!retreatValue) return 'Unknown Retreat';
  if (typeof retreatValue === 'string') return retreatValue;
  return [retreatValue.name, retreatValue.location].filter(Boolean).join(' - ') || 'Unknown Retreat';
};

const resolveId = (value: any) => {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return value._id || value.id || '';
};

const requestedAmount = (request: PaymentRequestOption) => Number(request.requestedAmount ?? request.amountPaid ?? 0);
const fullPrice = (request: PaymentRequestOption) => Number(request.fullPriceQuote ?? request.fullPrice ?? 0);

const SearchablePaymentRequestSelect: React.FC<Props> = ({
  selectedPaymentRequestId = '',
  onPaymentRequestSelect,
  placeholder = 'Search invoice, client, or retreat',
  className = '',
  clientId,
  retreatId,
}) => {
  const [paymentRequests, setPaymentRequests] = useState<PaymentRequestOption[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [open, setOpen] = useState(false);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    paymentRequestsApi.getAllFresh({ suppressGlobalError: true })
      .then(({ data }) => {
        if (!active) return;
        if (!Array.isArray(data)) {
          setLoadState('error');
          return;
        }
        setPaymentRequests(data);
        setLoadState('ready');
      })
      .catch(() => {
        if (active) setLoadState('error');
      });
    return () => { active = false; };
  }, [attempt]);

  const selectedRequest = useMemo(
    () => paymentRequests.find((request) => request._id === selectedPaymentRequestId),
    [paymentRequests, selectedPaymentRequestId],
  );

  const filteredRequests = useMemo(() => {
    const term = searchTerm.trim().toLowerCase().replace(/^#\s*/, '');
    return paymentRequests.filter((request) => {
      if (request.status === 'cancelled') return false;
      if (clientId && resolveId(request.clientId) !== clientId) return false;
      if (retreatId && resolveId(request.retreatId) !== retreatId) return false;
      if (!term) return true;

      const invoice = String(request.invoiceNumber || '').toLowerCase().replace(/^#\s*/, '');
      const requestNumber = String(request.display_id ?? '');
      const client = resolveClient(request.clientId || (request.serviceDocument?.client ? {firstName:request.serviceDocument.client.name} : undefined)).toLowerCase();
      const retreat = resolveRetreat(request.retreatId).toLowerCase();
      return (
        invoice.includes(term) ||
        requestNumber.includes(term) ||
        client.includes(term) ||
        retreat.includes(term) ||
        String(request.paymentDate || '').toLowerCase().includes(term) ||
        String(request.currency || '').toLowerCase().includes(term) ||
        String(request.fullPriceQuote || '').toLowerCase().includes(term)
      );
    });
  }, [paymentRequests, searchTerm, clientId, retreatId]);

  const handleSelect = (request: PaymentRequestOption) => {
    onPaymentRequestSelect(request._id || '', request);
    setSearchTerm('');
    setOpen(false);
  };

  return (
    <div className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="w-full flex items-center justify-between gap-3 px-3 py-2 border border-gray-300 rounded-md bg-white text-left focus:outline-none focus:ring-2 focus:ring-blue-500"
      >
        <span className={selectedRequest ? 'text-gray-900' : 'text-gray-400'}>
          {selectedRequest
            ? `${selectedRequest.invoiceNumber || `#${selectedRequest.display_id || 'n/a'}`} - ${resolveClient(selectedRequest.clientId || (selectedRequest.serviceDocument?.client ? {firstName:selectedRequest.serviceDocument.client.name} : undefined))}`
            : placeholder}
        </span>
        <span className="text-gray-400">{open ? <Icon icon={X} /> : <Icon icon={SearchIcon} />}</span>
      </button>

      {selectedPaymentRequestId && <button type="button" className="mt-2 text-sm font-medium text-blue-700 underline" onClick={() => { onPaymentRequestSelect(''); setSearchTerm(''); setOpen(false); }}>Clear payment request</button>}

      {open && (
        <div className="absolute z-20 mt-2 w-full rounded-md border border-gray-200 bg-white shadow-lg">
          <div className="p-3 border-b border-gray-100">
            <div className="relative">
              <Icon icon={SearchIcon} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={placeholder}
                className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {clientId && <p className="px-3 pt-2 text-xs text-gray-600">Showing payment requests for the selected client.</p>}
          <div className="max-h-72 overflow-y-auto">
            {loadState === 'loading' ? (
              <div role="status" className="px-3 py-4 text-sm text-gray-500">Loading payment requests…</div>
            ) : loadState === 'error' ? (
              <div className="px-3 py-4 text-sm">
                <p role="alert">Unable to load payment requests.</p>
                <AppleButton type="button" variant="ghost" size="sm" className="mt-2 underline" onClick={() => {
                  setLoadState('loading');
                  setAttempt(value => value + 1);
                }}>Retry loading payment requests</AppleButton>
              </div>
            ) : filteredRequests.length === 0 ? (
              <div className="px-3 py-4 text-sm text-gray-500">No payment requests found</div>
            ) : (
              filteredRequests.map((request) => (
                <button
                  key={request._id}
                  type="button"
                  onClick={() => handleSelect(request)}
                  className="w-full text-left px-3 py-3 hover:bg-gray-50 border-b border-gray-100 last:border-b-0"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium text-gray-900">
                        {request.invoiceNumber || `#${request.display_id || 'n/a'}`}
                        {request.invoiceNumber && request.display_id && String(request.invoiceNumber) !== String(request.display_id) && (
                          <span className="ml-2 text-xs font-normal text-gray-600">Request #{request.display_id}</span>
                        )}
                      </div>
                      <div className="text-sm text-gray-600">
                        {resolveClient(request.clientId || (request.serviceDocument?.client ? {firstName:request.serviceDocument.client.name} : undefined))} - {resolveRetreat(request.retreatId)}
                      </div>
                    </div>
                    <div className="shrink-0 text-sm text-gray-500">
                      <div>Requested: {requestedAmount(request) || '—'} {request.currency}</div>
                      <div className="text-xs text-gray-400">Full price: {fullPrice(request) || '—'} {request.currency}</div>
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SearchablePaymentRequestSelect;
