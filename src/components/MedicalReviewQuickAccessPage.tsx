import { medicalReviewGender } from './medicalReviewGender';
import React, { useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AlertTriangle, Ban, CheckCircle2, CircleHelp, ThumbsDown, ThumbsUp } from 'lucide-react';
import { medicalReviewRequestsApi } from '../services/api';
import { API_BASE_URL } from '../config/api.config';
import { MedicalArtifact, MedicalReviewRequest } from '../types';
import { getMedicalReviewStatusPresentation } from './medicalReviewStatus';
import LoadingSpinner from './LoadingSpinner';
import MedicalReviewQuickAccessViewer from './MedicalReviewQuickAccessViewer';
import AppleButton from './AppleButton';

type Decision = 'OK' | 'caution' | 'more_info_needed' | 'NOT OK' | 'WONT_DO';

// PPVC-1088: the desktop admin's WONT_DO flow (MedicalReviewRequestsPage.tsx)
// requires picking a reason from this exact taxonomy, with a free-text note
// required only when the reason is "other" - that's also what the backend's
// QuickAccessDecisionDto validates. Rather than inventing a new reason
// vocabulary for the external advisor (which the backend wouldn't accept),
// this page reuses the same values/labels so a reviewer picking "Will not
// do" here produces a record indistinguishable from one entered by staff on
// the desktop page - "not_relevant" or "other" (with a note naming who
// should take it) cover the "pass to another advisor" framing well enough.
const WONT_DO_REASON_OPTIONS: Array<{ value: 'duplicate' | 'not_relevant' | 'mistake' | 'no_longer_needed' | 'test_request' | 'other'; label: string }> = [
  { value: 'duplicate', label: 'Duplicate request' },
  { value: 'not_relevant', label: 'Not relevant to me' },
  { value: 'mistake', label: 'Sent to me by mistake' },
  { value: 'no_longer_needed', label: 'No longer needed' },
  { value: 'test_request', label: 'Test/demo request' },
  { value: 'other', label: 'Other (explain below)' },
];

const DECISION_OPTIONS: Array<{
  value: Decision;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  iconClass: string;
  selectedClass: string;
  idleClass: string;
  labelClass: string;
}> = [
  {
    value: 'OK', label: 'OK', description: 'Approved — clear to proceed',
    icon: ThumbsUp, iconClass: 'bg-green-100 text-green-700',
    selectedClass: 'border-green-600 bg-green-50', idleClass: 'border-gray-200 bg-white hover:bg-gray-50',
    labelClass: 'text-green-700',
  },
  {
    value: 'caution', label: 'Caution', description: 'Approved with conditions',
    icon: AlertTriangle, iconClass: 'bg-amber-100 text-amber-700',
    selectedClass: 'border-amber-500 bg-amber-50', idleClass: 'border-gray-200 bg-white hover:bg-gray-50',
    labelClass: 'text-amber-700',
  },
  {
    value: 'NOT OK', label: 'Declined', description: 'Not safe to attend',
    icon: ThumbsDown, iconClass: 'bg-red-100 text-red-700',
    selectedClass: 'border-red-600 bg-red-50', idleClass: 'border-gray-200 bg-white hover:bg-gray-50',
    labelClass: 'text-red-700',
  },
  {
    value: 'more_info_needed', label: 'Need more info', description: 'Ask client for more documents',
    icon: CircleHelp, iconClass: 'bg-blue-100 text-blue-700',
    selectedClass: 'border-blue-600 bg-blue-50', idleClass: 'border-gray-200 bg-white hover:bg-gray-50',
    labelClass: 'text-blue-700',
  },
  {
    value: 'WONT_DO', label: 'Will not do', description: 'Pass to another advisor',
    icon: Ban, iconClass: 'bg-gray-100 text-gray-700',
    selectedClass: 'border-gray-500 bg-gray-50', idleClass: 'border-gray-200 bg-white hover:bg-gray-50',
    labelClass: 'text-gray-900',
  },
];

const REQUEST_TYPE_LABELS: Record<string, string> = {
  ekg: 'EKG', liver: 'Liver Panel', both: 'EKG + Liver Panel',
  ekg_review: 'EKG Review', ceremony_ekg_review: 'Ceremony EKG Review',
  blood_pressure_review: 'Blood Pressure Review', liver_panel_review: 'Liver Panel Review',
  medications_review: 'Medications Review', questionnaire_review: 'Questionnaire Review',
  food_review: 'Food Intake Review', medical_question: 'Medical Question', general_clearance: 'General Clearance',
};

const STATUS_LABELS: Record<string, string> = {
  not_sent: 'Awaiting review', sent: 'Awaiting review',
  assigned: 'Awaiting review', pending: 'Awaiting review', in_review: 'Awaiting review', in_progress: 'Awaiting review',
  awaiting_whatsapp: 'Awaiting review', caution: 'Caution flagged', needs_resubmission: 'Needs more info',
  approved: 'Approved', rejected: 'Declined', completed: 'Completed', wont_do: 'Will not do',
};

const getStatusLabel = (status?: string) => STATUS_LABELS[String(status || '').trim().toLowerCase()] || 'Awaiting review';

const getRequestTypeLabel = (requestType?: string) => (requestType ? REQUEST_TYPE_LABELS[requestType] || requestType : 'Medical Review');

const getClientName = (clientId: any) => {
  if (!clientId || typeof clientId === 'string') return 'Client';
  return [clientId.firstName, clientId.lastName].filter(Boolean).join(' ') || 'Client';
};

const getRetreatLabel = (retreatId: any) => {
  if (!retreatId || typeof retreatId === 'string') return '';
  return retreatId.code || retreatId.retreatCode || retreatId.name || '';
};

type PendingReview = Awaited<ReturnType<typeof medicalReviewRequestsApi.listQuickAccessPending>>['data'][number];

// Leave the capability URL behind. The dashboard requires its own authenticated
// session and loads only the signed-in user's authorized queue.
const ReviewRecovery = () => (
  <div className="mt-5 space-y-3">
    <p className="text-sm text-gray-700">Open another active review link and choose <strong>All pending reviews</strong>. To reopen this review by link, ask the administrator for a new one.</p>
    <a href="/medical/medical-dashboard" referrerPolicy="no-referrer"
      className="inline-flex min-h-11 items-center justify-center rounded-xl bg-indigo-800 px-4 py-2 font-semibold text-white hover:bg-indigo-900 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2">
      Open my pending reviews
    </a>
    <p className="text-sm text-gray-600">Requires an advisor account and password.</p>
  </div>
);

const QuickAccessReview: React.FC<{
  displayId: string;
  token: string;
  targetId?: number;
  onSelect: (id?: number) => void;
}> = ({ displayId, token, targetId, onSelect }) => {
  const [showQueue, setShowQueue] = useState(false);
  const [queue, setQueue] = useState<PendingReview[] | null>(null);
  const [queueError, setQueueError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [request, setRequest] = useState<MedicalReviewRequest | null>(null);
  const [artifacts, setArtifacts] = useState<MedicalArtifact[]>([]);
  const [error, setError] = useState('');
  const [decision, setDecision] = useState<Decision | ''>('');
  const [note, setNote] = useState('');
  const [wontDoReason, setWontDoReason] = useState<'' | 'duplicate' | 'not_relevant' | 'mistake' | 'no_longer_needed' | 'test_request' | 'other'>('');
  const [wontDoNote, setWontDoNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const decisionCardRef = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const notesRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const response = targetId === undefined
          ? await medicalReviewRequestsApi.getQuickAccess(displayId, token)
          : await medicalReviewRequestsApi.getQuickAccess(displayId, token, targetId);
        if (!active) return;
        setRequest(response.data.request);
        const files = response.data.artifacts || [];
        setArtifacts(targetId === undefined ? files : files.map(artifact => ({
          ...artifact,
          files: artifact.files?.map(file => ({
            ...file,
            url: file.url?.startsWith('/medical-review-quick-access/') ? `${API_BASE_URL}${file.url}` : file.url,
          })),
        })));
      } catch (err: any) {
        if (!active) return;
        setError(err?.response?.data?.message || 'This medical review link is invalid or expired.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [displayId, token, targetId]);

  const isWontDo = decision === 'WONT_DO';
  const wontDoValid = isWontDo ? Boolean(wontDoReason) && (wontDoReason !== 'other' || wontDoNote.trim().length >= 2) : true;
  const notesValid = isWontDo ? true : note.trim().length >= 2;
  const canSubmit = Boolean(decision) && wontDoValid && notesValid && !submitting;

  const submit = async () => {
    if (!canSubmit || !decision) return;
    try {
      setSubmitting(true);
      setSubmitError('');
      const payload: { reviewDecision: string; medicalStaffNotes: string; wontDoReason?: string; wontDoNote?: string } = {
        reviewDecision: decision,
        medicalStaffNotes: note.trim() || (isWontDo && wontDoReason ? `Won't do: ${wontDoReason}` : ''),
      };
      if (isWontDo) {
        payload.wontDoReason = wontDoReason;
        if (wontDoNote.trim()) payload.wontDoNote = wontDoNote.trim();
      }
      if (targetId === undefined) {
        await medicalReviewRequestsApi.submitQuickAccessDecision(displayId, token, payload);
      } else {
        await medicalReviewRequestsApi.submitQuickAccessDecision(displayId, token, payload, targetId);
      }
      setSubmitted(true);
    } catch (err: any) {
      if (err?.response?.status === 403) {
        setSubmitError('This link is no longer valid for the assigned reviewer. Ask the Provider Plus admin to send a new link.');
      } else {
        setSubmitError(err?.response?.data?.message || 'Could not save your review. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleFooterClick = () => {
    if (!decision) {
      decisionCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    submit();
  };

  // PPVC-1091: clicking an already-selected decision again deselects it
  // (toggle, not a one-way set), and switching away from WONT_DO -- including
  // deselecting it -- clears its reason/note so no stale sub-state survives
  // into a different decision.
  const selectDecision = (value: Decision) => {
    setDecision((current) => {
      const next = current === value ? '' : value;
      if (current === 'WONT_DO' && next !== 'WONT_DO') {
        setWontDoReason('');
        setWontDoNote('');
      }
      return next;
    });
  };

  const resetSelection = () => {
    setDecision('');
    setWontDoReason('');
    setWontDoNote('');
    setNote('');
  };

  const openQueue = async () => {
    setQueue(null);
    setQueueError(false);
    setShowQueue(true);
    window.scrollTo(0, 0);
    try {
      const response = await medicalReviewRequestsApi.listQuickAccessPending(displayId, token);
      setQueue(response.data);
    } catch {
      setQueueError(true);
    }
  };

  const selectReview = (id: number) => {
    if (id === (targetId ?? Number(displayId))) {
      setShowQueue(false);
      return;
    }
    if (!submitted && (decision || note || wontDoReason || wontDoNote) &&
      !window.confirm('Discard your unsaved review and open a different one?')) return;
    onSelect(id === Number(displayId) ? undefined : id);
    window.scrollTo(0, 0);
  };

  const queueButton = (
    <AppleButton variant="secondary" type="button" className="min-h-11" disabled={submitting} onClick={() => void openQueue()}>
      All pending reviews
    </AppleButton>
  );

  if (showQueue) {
    return (
      <main className="mx-auto min-h-screen w-full max-w-3xl px-4 py-6 sm:px-6">
        <AppleButton variant="ghost" type="button" className="min-h-11" onClick={() => setShowQueue(false)}>Back to review</AppleButton>
        <h1 className="my-4 text-2xl font-bold text-gray-900">Pending medical reviews</h1>
        {queueError ? (
          <div><p role="alert">Couldn’t open your pending reviews with this link.</p><ReviewRecovery /></div>
        ) : !queue ? (
          <LoadingSpinner message="Loading pending reviews..." />
        ) : !queue.length ? (
          <p>No pending medical reviews with active links.</p>
        ) : (
          <ul className="space-y-2">
            {queue.map(row => (
              <li key={row.displayId}>
                <AppleButton variant="secondary" type="button" className="w-full !flex-col !items-start !whitespace-normal rounded-xl border border-gray-200 bg-white p-4 text-left hover:bg-gray-50" onClick={() => selectReview(row.displayId)}>
                  <span className="block font-semibold text-gray-900">MRR #{row.displayId} · {row.clientName || 'Client'}</span>
                  <span className="block text-sm text-gray-600">{getRequestTypeLabel(row.requestType)}</span>
                </AppleButton>
              </li>
            ))}
          </ul>
        )}
      </main>
    );
  }

  if (loading) return <LoadingSpinner message="Loading medical review..." />;

  if (error || !request) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-6 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-2xl text-amber-700">!</div>
          <h1 className="text-xl font-semibold text-gray-900">This link can't be opened</h1>
          <p className="mt-3 text-base text-gray-600">{error || 'Medical review request not found.'}</p>
          {targetId === undefined && <ReviewRecovery />}
          {targetId !== undefined && queueButton}
        </div>
      </div>
    );
  }

  if (submitted) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-10">
        <div className="w-full max-w-md rounded-2xl border border-green-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-green-100 text-3xl text-green-700">✓</div>
          <h1 className="text-2xl font-semibold text-gray-900">Thank you</h1>
          <p className="mt-3 text-lg text-gray-700">Your answer has been recorded for administrator confirmation.</p>
          <div className="mt-4">{queueButton}</div>
        </div>
      </div>
    );
  }

  const clientName = getClientName(request.clientId);
  const retreatLabel = getRetreatLabel(request.retreatId);
  const requestTypeLabel = getRequestTypeLabel(request.requestType);
  const statusPresentation = getMedicalReviewStatusPresentation(request.status);
  // PPVC-1109: a stable, reusable link reopened after answering must never
  // look identical to one never opened. The server already records the
  // advisor's answer correctly (see medical-review-requests.service.ts
  // saveAdvisorAnswer) -- this page just never showed it, so reopening the
  // link always rendered a blank form with a generic "Awaiting review"
  // badge, indistinguishable from "not yet reviewed."
  const answer = request.advisorAnswer;
  const alreadyAnswered = Boolean(answer);
  const finalized = Boolean(request.reviewDecision);
  const statusLabel = alreadyAnswered && !finalized ? 'Submitted — awaiting confirmation' : getStatusLabel(request.status);
  const answeredOption = DECISION_OPTIONS.find((option) => option.value === answer?.decision);
  const answeredWontDoReason = WONT_DO_REASON_OPTIONS.find((reason) => reason.value === answer?.wontDoReason);
  const selectedOption = DECISION_OPTIONS.find((option) => option.value === decision);

  return (
    <div className="min-h-screen bg-gray-50 pt-6 sm:pt-10">
      <div className="mx-auto max-w-2xl space-y-5 px-4 pb-5 sm:px-6 lg:max-w-6xl lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-6 lg:space-y-0">
        {/* Header card */}
        <div className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 lg:col-start-2 lg:row-start-1 lg:flex-none">
          <div className="flex items-center justify-between gap-3 md:hidden">
            <div className="text-xs font-semibold uppercase tracking-wide text-gray-500">MRR #{request.display_id ?? '—'}</div>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-semibold ${statusPresentation.badgeClass}`}>
              <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
              {statusLabel}
            </span>
          </div>

          <div className="md:flex md:items-center md:justify-between md:gap-4 lg:flex-col lg:items-start lg:gap-2">
            <div className="md:flex md:items-center md:gap-4 lg:flex-col lg:items-start lg:gap-1">
              <div className="hidden text-xs font-semibold uppercase tracking-wide text-gray-500 md:block">MRR #{request.display_id ?? '—'}</div>
              <h1 className="mt-1 text-2xl font-bold text-gray-900 sm:text-3xl md:mt-0 lg:text-2xl">{clientName}</h1>
              <span className="text-sm text-gray-700">Gender: {medicalReviewGender(request.clientId)}</span>
              <div className="mt-2 flex flex-wrap items-center gap-2 md:mt-0">
                <span className="rounded-full bg-green-50 px-3 py-1 text-sm font-semibold text-green-800">{requestTypeLabel}</span>
                {retreatLabel && <span className="rounded-full border border-gray-200 px-3 py-1 text-sm font-semibold text-gray-700">Retreat {retreatLabel}</span>}
              </div>
            </div>
            <div className="mt-3">{queueButton}</div>
            <span className={`mt-3 hidden items-center gap-1.5 self-start rounded-full px-3 py-1 text-sm font-semibold md:inline-flex lg:mt-2 ${statusPresentation.badgeClass}`}>
              <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
              {statusLabel}
            </span>
          </div>
        </div>

        {/* Document viewer */}
        <div ref={viewerRef} className="lg:col-start-1 lg:row-start-1 lg:row-span-2">
          <MedicalReviewQuickAccessViewer artifacts={artifacts} />
        </div>

        {/* Decision card */}
        <div ref={decisionCardRef} className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 lg:col-start-2 lg:row-start-2">
          {alreadyAnswered ? (
            <div>
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-green-100 text-green-700">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <h2 className="text-lg font-semibold text-gray-900">You already reviewed this</h2>
              </div>
              <p className="mt-3 text-base text-gray-700">
                Your answer was recorded{answer?.answeredAt ? ` on ${new Date(answer.answeredAt).toLocaleString()}` : ''}.
                {finalized ? ' Staff has finalized this review.' : ' It is awaiting administrator confirmation.'}
              </p>
              <div className={`mt-4 rounded-xl border-2 p-4 ${answeredOption?.selectedClass || 'border-gray-200 bg-gray-50'}`}>
                <div className={`text-base font-bold ${answeredOption?.labelClass || 'text-gray-900'}`}>{answeredOption?.label || answer?.decision}</div>
                {answer?.wontDoReason && (
                  <div className="mt-1 text-sm text-gray-700">Reason: {answeredWontDoReason?.label || answer.wontDoReason}</div>
                )}
                {answer?.wontDoNote && <div className="mt-1 text-sm text-gray-700">{answer.wontDoNote}</div>}
                {answer?.notes && <div className="mt-2 whitespace-pre-wrap text-sm text-gray-700">{answer.notes}</div>}
              </div>
              <p className="mt-4 text-sm text-gray-500">
                If something needs to change, contact the Provider Plus admin — this link can't be used to submit a different answer.
              </p>
            </div>
          ) : (
          <>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-gray-900">Your decision</h2>
            {/* PPVC-1091: on phone/tablet-portrait, the viewer and decision
                card stack in one column, so once you've scrolled down here
                getting back to the images meant a manual scroll up -- make
                it a one-tap action instead. Not needed on the lg: 2-column
                layout, where the viewer is already visible alongside this. */}
            <AppleButton variant="ghost" size="sm"
              type="button"
              onClick={() => viewerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
              className="shrink-0 text-sm font-semibold text-blue-700 underline lg:hidden"
            >
              ↑ Back to images
            </AppleButton>
          </div>
          {decision && (
            <AppleButton variant="ghost" size="sm" type="button" onClick={resetSelection} className="mt-1 text-sm font-semibold text-gray-500 underline">
              Reset selection
            </AppleButton>
          )}

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-5 lg:grid-cols-1">
            {DECISION_OPTIONS.map((option) => {
              const Icon = option.icon;
              const selected = decision === option.value;
              return (
                <AppleButton variant="secondary"
                  key={option.value}
                  type="button"
                  onClick={() => selectDecision(option.value)}
                  aria-pressed={selected}
                  className={`!justify-start !whitespace-normal flex min-h-[64px] items-center gap-3 rounded-xl border-2 p-4 text-left md:flex-col md:items-center md:gap-2 md:p-3 md:text-center lg:flex-row lg:items-center lg:gap-3 lg:text-left ${selected ? option.selectedClass : option.idleClass}`}
                >
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${option.iconClass}`}>
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <span className="flex-1">
                    <span className={`block text-base font-bold ${option.labelClass}`}>{option.label}</span>
                    <span className="block text-sm text-gray-600">{option.description}</span>
                  </span>
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 md:hidden lg:flex ${selected ? 'border-gray-900 bg-gray-900' : 'border-gray-300'}`}
                    aria-hidden="true"
                  >
                    {selected && <span className="h-2 w-2 rounded-full bg-white" />}
                  </span>
                </AppleButton>
              );
            })}
          </div>

          {isWontDo && (
            <div className="mt-4 rounded-xl border border-gray-200 bg-gray-50 p-4">
              <label className="block text-sm font-semibold text-gray-900" htmlFor="wont-do-reason">
                Why are you passing this along?
              </label>
              <select
                id="wont-do-reason"
                value={wontDoReason}
                onChange={(event) => setWontDoReason(event.target.value as typeof wontDoReason)}
                className="mt-2 w-full rounded-lg border border-gray-300 bg-white p-3 text-base text-gray-900"
              >
                <option value="">Select a reason</option>
                {WONT_DO_REASON_OPTIONS.map((reason) => (
                  <option key={reason.value} value={reason.value}>{reason.label}</option>
                ))}
              </select>
              {wontDoReason === 'other' && (
                <textarea
                  value={wontDoNote}
                  onChange={(event) => setWontDoNote(event.target.value)}
                  rows={2}
                  placeholder="Explain who should review this instead"
                  className="mt-3 w-full rounded-lg border border-gray-300 p-3 text-base text-gray-900"
                  aria-label="Explain why this will not be done"
                />
              )}
            </div>
          )}

          <label className="mt-5 block text-base font-semibold text-gray-900" htmlFor="quick-review-note">
            Notes{isWontDo && <span className="font-normal text-gray-500"> (optional)</span>}
          </label>
          <textarea
            id="quick-review-note"
            ref={notesRef}
            required={!isWontDo}
            value={note}
            onChange={(event) => setNote(event.target.value)}
            rows={4}
            placeholder="Write your findings or instructions here"
            className="mt-2 w-full scroll-mb-32 rounded-xl border border-gray-300 p-3 text-base text-gray-900"
          />

          {submitError && <p className="mt-3 text-base font-medium text-red-700">{submitError}</p>}
          </>
          )}
        </div>
      </div>

      {/* Sticky bottom bar */}
      {alreadyAnswered ? (
        <div className="sticky bottom-0 z-40 border-t border-gray-200 bg-white px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          <div className="mx-auto flex max-w-2xl items-center gap-2 text-base font-semibold text-green-700 lg:max-w-6xl">
            <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
            Already submitted — MRR #{request.display_id ?? '—'} · {clientName}
          </div>
        </div>
      ) : (
      <div className="sticky bottom-0 z-40 border-t border-gray-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-4 lg:max-w-6xl">
          <div className="min-w-0">
            <div className="text-base font-semibold text-gray-900">{selectedOption ? `${selectedOption.label} selected` : 'No decision yet'}</div>
            <div className="text-sm text-gray-500">MRR #{request.display_id ?? '—'} · {clientName}</div>
            {decision && !notesValid && (
              <AppleButton variant="ghost" size="sm" type="button" className="min-h-11 underline"
                onClick={() => {
                  notesRef.current?.focus({ preventScroll: true });
                  notesRef.current?.scrollIntoView({ block: 'center' });
                }}>
                Add notes
              </AppleButton>
            )}
          </div>
          <AppleButton variant="primary"
            type="button"
            onClick={handleFooterClick}
            disabled={Boolean(decision) && (!canSubmit || submitting)}
            className="min-h-[52px] shrink-0 rounded-xl px-5 text-base font-bold disabled:opacity-40"
          >
            {decision ? (submitting ? 'Submitting…' : 'Submit review') : 'Choose a decision'}
          </AppleButton>
        </div>
      </div>
      )}
    </div>
  );
};

const MedicalReviewQuickAccessPage: React.FC = () => {
  const { reviewLabel = '', token = '' } = useParams();
  const displayId = /^mrr-(\d+)$/.exec(reviewLabel)?.[1] || '';
  const sessionKey = `${displayId}/${token}`;
  return <QuickAccessSession key={sessionKey} displayId={displayId} token={token} />;
};

const QuickAccessSession: React.FC<{ displayId: string; token: string }> = ({ displayId, token }) => {
  const [targetId, setTargetId] = useState<number>();
  return <QuickAccessReview key={targetId ?? displayId} displayId={displayId} token={token} targetId={targetId} onSelect={setTargetId} />;
};

export default MedicalReviewQuickAccessPage;
