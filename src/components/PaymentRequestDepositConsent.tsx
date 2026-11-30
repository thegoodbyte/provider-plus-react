import AppleButton from './AppleButton';
import React, { useEffect, useState } from 'react';
import { paymentRequestsApi } from '../services/api';
import { apiErrorMessage } from '../utils/apiErrorMessage';

// PPVC-1068: admin previously had no way to view a signed deposit consent -
// the presigned document URL only ever existed behind the public, no-auth
// hash link. This reads the admin-authed GET /payment-requests/:id/deposit-consent
// route added alongside it.
export default function PaymentRequestDepositConsent({ requestId }: { requestId: string }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [consent, setConsent] = useState<{ accepted: boolean; fullName?: string; email?: string; initials?: string; acceptedAt?: string; termsVersion?: string; documentUrl?: string } | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    paymentRequestsApi.getDepositConsent(requestId).then(({ data }) => { if (active) setConsent(data); })
      .catch(e => { if (active) setError(apiErrorMessage(e, 'Could not load the deposit consent.')); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [requestId, retry]);

  if (loading) return <p role="status">Loading deposit consent…</p>;
  if (error) return <div role="alert"><p>{error}</p><AppleButton variant="secondary" type="button" onClick={() => setRetry(n => n + 1)} className="rounded border px-3 py-2">Retry</AppleButton></div>;
  if (!consent?.accepted) return <p>No deposit consent has been signed for this payment request yet.</p>;

  return (
    <div className="space-y-2">
      <p><span className="font-semibold">Signed by:</span> {consent.fullName} ({consent.initials})</p>
      {consent.email && <p><span className="font-semibold">Email:</span> {consent.email}</p>}
      {consent.acceptedAt && <p><span className="font-semibold">Accepted at:</span> {new Date(consent.acceptedAt).toLocaleString()}</p>}
      {consent.termsVersion && <p><span className="font-semibold">Terms version:</span> {consent.termsVersion}</p>}
      {consent.documentUrl
        ? <AppleButton variant="primary" type="button" onClick={() => window.open(consent.documentUrl, '_blank', 'noopener,noreferrer')} className="rounded bg-teal-800 px-3 py-2 text-white">Open signed document</AppleButton>
        : <p role="alert">The signed PDF could not be located in storage.</p>}
    </div>
  );
}
