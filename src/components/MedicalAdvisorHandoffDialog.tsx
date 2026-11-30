import React, { useEffect, useState } from 'react';
import { MedicalReviewRequest } from '../types';
import { User } from '../services/usersApi';
import { medicalReviewRequestsApi } from '../services/api';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import ResponsiveModal from './ResponsiveModal';
import AppleButton from './AppleButton';
import MedicalAdvisorHandoff from './MedicalAdvisorHandoff';

export default function MedicalAdvisorHandoffDialog({requestId, role, advisors, onClose, onSaved}: {
  requestId: string; role: string; advisors: User[]; onClose: () => void; onSaved: (request: MedicalReviewRequest) => void;
}) {
  const [request, setRequest] = useState<MedicalReviewRequest | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true; setRequest(null); setError('');
    medicalReviewRequestsApi.getOne(requestId, {suppressGlobalError: true}).then(response => {
      if (active) setRequest(response.data);
    }).catch(e => { if (active) setError(apiErrorMessage(e, 'Could not load this MRR. Please retry.')); });
    return () => { active = false; };
  }, [requestId, attempt]);
  const client: any = request?.clientId;
  const clientName = typeof client === 'object' && client ? [client.firstName || client.fname, client.lastName || client.lname].filter(Boolean).join(' ') : '';
  return <ResponsiveModal isOpen onClose={onClose} title="Send to medical advisor" size="lg">
    {error ? <div><p role="alert">{error}</p><AppleButton variant="secondary" onClick={() => setAttempt(v => v + 1)}>Retry loading MRR</AppleButton></div> : !request ? <p role="status">Loading MRR…</p> : <>
      <p className="font-semibold">MRR-{request.display_id || '—'} · {String(request.requestType || 'review').replace(/_/g, ' ')}</p>
      <p>{clientName || 'Client name unavailable'} · Client #{typeof client === 'object' ? client?.display_id || '—' : request.clientDisplayId || '—'}</p>
      <MedicalAdvisorHandoff key={request._id} request={request} role={role} advisors={advisors} onSaved={saved => {setRequest(saved); onSaved(saved);}} />
    </>}
  </ResponsiveModal>;
}
