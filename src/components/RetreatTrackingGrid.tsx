import { useAuth } from '../context/AuthContext';
import MedicalDocumentTypeIcon from './MedicalDocumentTypeIcon';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { isAdvisorReplyAwaitingConfirmation } from "./medicalReviewWorkspace";
import { CircleCheck, TriangleAlert, CircleX, MessageCircle, Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import { Modal } from 'antd';
import { bookingFlowApi, bookingsApi, documentRequestsApi, medicalArtifactsApi, medicalReviewRequestsApi } from '../services/api';
import { Retreat, RetreatClient } from '../types';
import LoadingSpinner from './LoadingSpinner';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { useToast } from '../hooks/useToast';
import Toast from './Toast';
import RetreatMedicalGridPrint, { currentPreparationItems } from './RetreatMedicalGridPrint';
import {
  buildRetreatMedicalGridData,
  mergeMedicalReviewRequests,
  RetreatMedicalCell,
  RetreatMedicalGridData,
  RetreatMedicalRow,
} from './RetreatMedicalGrid.helpers';
import './RetreatTrackingGrid.css';
import Card, { CardHeader } from './ui/Card';
import AppleButton from './AppleButton';

interface RetreatTrackingGridProps {
  retreatId: string;
}

const getClientInitials = (name: string) => {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0].slice(0, 1)}${parts[parts.length - 1].slice(0, 1)}`.toUpperCase();
};

const getLocationPrefix = (pathname: string) => {
  const firstRouteSegment = pathname.split('/').filter(Boolean)[0];
  return ['admin', 'medical', 'staff', 'user', 'helper'].includes(firstRouteSegment) ? firstRouteSegment : 'admin';
};

const getStageIcon = (stageKey: RetreatMedicalRow['key']) => <MedicalDocumentTypeIcon type={stageKey} />;

const getStageToneClass = (cell: RetreatMedicalCell) => {
  if (cell.status === 'missing') return 'medical-cell-missing';
  if (cell.status === 'artifact_only') return 'medical-cell-artifact';
  if (cell.decisionTone === 'green') return 'medical-cell-green';
  if (cell.decisionTone === 'yellow') return 'medical-cell-yellow';
  if (cell.decisionTone === 'red') return 'medical-cell-red';
  return 'medical-cell-neutral';
};

const advisorOutcomes = {
  OK: [CircleCheck, 'Approved', '#15803d'],
  caution: [TriangleAlert, 'Caution', '#92400e'],
  'NOT OK': [CircleX, 'Denied', '#b91c1c'],
  more_info_needed: [MessageCircle, 'More information needed', '#92400e'],
  WONT_DO: [MessageCircle, 'Declined to review', '#475569'],
} as const;

function advisorStatus(review: RetreatMedicalCell['review']) {
  if (!review || !isAdvisorReplyAwaitingConfirmation(review)) return null;
  const decision = review.advisorAnswer?.decision;
  const [Icon, label, color] = advisorOutcomes[decision as keyof typeof advisorOutcomes]
    || [MessageCircle, 'Replied', '#475569'];
  const description = `Advisor: ${label}`;
  return (
    <span className="inline-flex items-center gap-1" title={description}>
      <Icon size={15} strokeWidth={2.5} color={color} role="img" aria-label={description} aria-hidden={false} />
      Needs approval
    </span>
  );
}

const getStageStatusLabel = (cell: RetreatMedicalCell) => {
  if (cell.status === 'not_required') return 'Not required';
  if (cell.status === 'missing') return 'Missing';
  if (cell.status === 'artifact_only') return 'Artifact only';
  if (cell.status === 'pending') return cell.decisionLabel || 'Pending';
  return cell.decisionLabel || 'Reviewed';
};

const getCellNotes = (cell: RetreatMedicalCell) => {
  if (cell.notes && cell.notes.trim()) return cell.notes.trim();
  return 'No notes yet.';
};

const RetreatTrackingGrid: React.FC<RetreatTrackingGridProps> = ({ retreatId }) => {
  const { user } = useAuth();
  const canChange = user?.role === 'admin' || user?.role === 'medical_staff';
  const [change, setChange] = useState<{ bookingId: string; itemId: string; title: string; restore: boolean } | null>(null);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [changeError, setChangeError] = useState('');
  const location = useLocation();
  const routePrefix = getLocationPrefix(location.pathname);
  const [gridData, setGridData] = useState<RetreatMedicalGridData | null>(null);
  const [preparationItems, setPreparationItems] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [retreat, setRetreat] = useState<Retreat | null>(null);
  const [historyView, setHistoryView] = useState<{ cell: RetreatMedicalCell; clientName: string; stage: string } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [printSnapshot, setPrintSnapshot] = useState<{ retreatId: string; data: RetreatMedicalGridData; preparationItems: any[]; generatedAt: string } | null>(null);
  const [requestingKey, setRequestingKey] = useState('');
  const requestVersion = useRef(0);
  const [loadedRetreatId, setLoadedRetreatId] = useState('');
  const { toast, showSuccess, showError, dismiss: dismissToast } = useToast();

  useEffect(() => {
    if (!isFullscreen) return undefined;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const exitOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsFullscreen(false);
    };
    document.addEventListener('keydown', exitOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', exitOnEscape);
    };
  }, [isFullscreen]);

  const fetchGridData = useCallback(async () => {
    const version = ++requestVersion.current;
    try {
      setIsLoading(true);
      setPrintSnapshot(null);
      const [bookingsResponse, artifactsResponse, reviewsResponse, bookingFlowItemsResponse] = await Promise.all([
        bookingsApi.getByRetreatWithDetails(retreatId),
        medicalArtifactsApi.getAll({ retreatId }),
        medicalReviewRequestsApi.getAll({ retreatId }),
        bookingFlowApi.getItems({ retreatId }),
      ]);
      const artifactIds = (artifactsResponse.data || []).map((artifact: any) => artifact._id).filter(Boolean);
      const artifactReviewsResponse = await medicalReviewRequestsApi.getByArtifacts(artifactIds);
      const reviews = mergeMedicalReviewRequests(reviewsResponse.data || [], artifactReviewsResponse.data || []);
      if (version !== requestVersion.current) return;

      const bookings = (bookingsResponse.data || []) as RetreatClient[];
      const retreatFromBookings = bookings
        .map((booking: any) => booking.retreatId)
        .find((value) => value && typeof value === 'object') as Retreat | undefined;

      setRetreat(retreatFromBookings || null);
      setLoadedRetreatId(retreatId);
      setPreparationItems(bookingFlowItemsResponse.data || []);
      setGridData(
        buildRetreatMedicalGridData(
          bookings,
          artifactsResponse.data || [],
          reviews,
          retreatFromBookings || { retreatCode: retreatId, code: retreatId, name: retreatId },
          bookingFlowItemsResponse.data || [],
        ),
      );
    } catch (error) {
      if (version !== requestVersion.current) return;
      console.error('Error fetching retreat medical grid:', error);
      setGridData(null);
      setRetreat(null);
    } finally {
      if (version === requestVersion.current) setIsLoading(false);
    }
  }, [retreatId]);

  // PPVC-687: ask the client for a missing EKG/liver panel/medications form
  // directly from the grid, and record that we already asked.
  const requestMissingDocument = async (bookingId: string, stageKey: RetreatMedicalRow['key']) => {
    const key = `${bookingId}:${stageKey}`;
    try {
      setRequestingKey(key);
      const response = await documentRequestsApi.requestMissingDocument(bookingId, stageKey);
      showSuccess(response.data.message || 'Client notified that their document is missing.');
      await fetchGridData();
    } catch (error: any) {
      showError(apiErrorMessage(error, 'Unable to notify the client.'));
    } finally {
      setRequestingKey('');
    }
  };

  useEffect(() => {
    fetchGridData();
    return () => { requestVersion.current += 1; };
  }, [fetchGridData]);

  useEffect(() => { setChange(null); }, [retreatId]);

  const saveRequirement = async () => {
    if (!change || saving || !canChange || (!change.restore && !reason.trim())) return;
    setSaving(true);
    setChangeError('');
    const version = requestVersion.current;
    try {
      await bookingFlowApi.changeMedicalRequirement(change.bookingId, change.itemId, change.restore, change.restore ? undefined : reason.trim());
      setChange(null);
      if (version === requestVersion.current) await fetchGridData();
    } catch (error) {
      setChangeError(apiErrorMessage(error, 'Could not save this requirement. Refresh and retry.'));
    } finally {
      setSaving(false);
    }
  };

  const summaryCards = useMemo(() => {
    if (!gridData) return [];

    const reviewed = gridData.rows.reduce((sum, row) => sum + row.cells.filter((cell) => cell.status === 'reviewed').length, 0);
    const pending = gridData.rows.reduce((sum, row) => sum + row.cells.filter((cell) => cell.status === 'pending').length, 0);
    const missing = gridData.rows.reduce((sum, row) => sum + row.cells.filter((cell) => cell.status === 'missing').length, 0);

    return [
      { label: 'Clients', value: gridData.totals.clients },
      { label: 'MRRs', value: reviewed },
      { label: 'Pending', value: pending },
      { label: 'Missing', value: missing },
    ];
  }, [gridData]);

  const renderCell = (stageKey: RetreatMedicalRow['key'], cell: RetreatMedicalCell, client: any) => {
    const artifactId = cell.artifact?._id || '';
    const reviewId = cell.review?._id || '';
    const toneClass = getStageToneClass(cell);
    const notes = getCellNotes(cell);

    return (
      <div className={`medical-cell ${toneClass}`}>
        <div className="medical-cell-top">
          <div className="medical-cell-title">
            {reviewId ? (
              <Link to={`/${routePrefix}/medical-review-requests/${reviewId}`} data-mrr-action="open" className="medical-cell-link">
                {cell.reviewLabel}
              </Link>
            ) : (
              <span className="medical-cell-empty">No MRR yet</span>
            )}
          </div>
          <span className={`medical-status-pill ${toneClass}`}>{advisorStatus(cell.review) || getStageStatusLabel(cell)}</span>
        </div>

        <div className="medical-cell-subline">
          Submitted {cell.submittedAt || '—'}
        </div>

        <div className="medical-cell-notes" title={notes}>
          {notes}
        </div>

        {cell.exceptionReason && <p className="break-words text-sm font-medium">
          {cell.status !== 'not_required' && 'Not required · '}{cell.exceptionReason}
        </p>}
        <div className="medical-cell-links">
          {canChange && cell.requirementItemId && cell.bookingId && (
            <AppleButton variant="ghost" size="sm" type="button" className="medical-cell-mini-link" disabled={!!requestingKey || saving}
              onClick={() => {
                setReason('');
                setChangeError('');
                setChange({ bookingId: cell.bookingId!, itemId: cell.requirementItemId!,
                  title: `${client.clientName} · Booking #${client.bookingNumber} · ${stageKey === 'ekg' ? 'EKG' : stageKey === 'liver' ? 'Liver panel' : 'Medication form'}`,
                  restore: !!cell.exceptionReason });
              }}>
              {cell.exceptionReason ? 'Require again' : 'Mark not required'}
            </AppleButton>
          )}
          {!reviewId && artifactId ? (
            <Link
              to={`/${routePrefix}/medical-review-requests/new?artifactId=${encodeURIComponent(artifactId)}`}
              data-mrr-action="create" className="medical-cell-create-mrr"
              aria-label={`Create MRR for ${client.clientName} ${stageKey}`}
            >
              Create MRR
            </Link>
          ) : null}
          {artifactId ? (
            <Link to={`/${routePrefix}/medical-artifacts/${artifactId}`} className="medical-cell-mini-link">
              Artifact #{cell.artifact?.display_id || artifactId.slice(-6)}
            </Link>
          ) : cell.status === 'missing' && cell.bookingId ? (
            <div className="medical-cell-request">
              <button
                type="button"
                className="medical-cell-mini-link"
                disabled={requestingKey === `${cell.bookingId}:${stageKey}`}
                onClick={() => void requestMissingDocument(cell.bookingId!, stageKey)}
              >
                {requestingKey === `${cell.bookingId}:${stageKey}` ? 'Requesting…' : 'Request from client'}
              </button>
              {cell.documentRequestedAt && <span className="medical-cell-mini-muted">Requested {cell.documentRequestedAt}</span>}
            </div>
          ) : cell.exceptionReason ? null : (
            <span className="medical-cell-mini-muted">Upload an artifact before creating an MRR</span>
          )}
          {(cell.reviews.length > 1 || cell.artifacts.length > 1) && (
            <button
              type="button"
              className="medical-cell-mini-link"
              onClick={() => setHistoryView({ cell, clientName: client.clientName, stage: stageKey.toUpperCase() })}
            >
              {cell.reviews.length} MRR{cell.reviews.length === 1 ? '' : 's'} · {cell.artifacts.length} artifact{cell.artifacts.length === 1 ? '' : 's'}
            </button>
          )}
        </div>
      </div>
    );
  };

  const renderPreparationCalendar = (client: any) => {
    const current = currentPreparationItems(preparationItems, client.bookingId);
    return client.bookingId && <div className="mt-2 text-xs"><Link to={`/${routePrefix}/bookings/${client.bookingId}/medication-stop-plan`} className="font-semibold underline">Medical Preparation Calendar</Link><p>{current.length ? `${current[0].metadata?.planLifecycle || 'published'} · ${current.length} item(s)` : 'No preparation decision'}</p>{current.slice(0, 3).map(item => <p key={item._id}>{item.dueDate?.slice(0,10)} · {item.title}</p>)}</div>;
  };

  const renderClientHeader = (client: any, index: number) => {
    const displayId = client.clientDisplayId ? `#${client.clientDisplayId}` : '';
    const initials = getClientInitials(client.clientName);

    return (
      <th key={client.clientId || client.bookingId || index} className={`medical-client-header medical-client-header-${index % 6}`}>
        <div className="medical-client-header-inner">
          <div className="medical-client-avatar" aria-hidden="true">
            {initials}
          </div>
          <div className="medical-client-meta">
            <Link to={`/${routePrefix}/clients/${client.clientId}`} className="medical-client-name">
              {client.clientName}
            </Link>
            {renderPreparationCalendar(client)}
            {displayId ? (
              <Link to={`/${routePrefix}/clients/${client.clientId}`} className="medical-client-id">
                Client {displayId}
              </Link>
            ) : null}
          </div>
        </div>
      </th>
    );
  };

  if (isLoading || (gridData && loadedRetreatId !== retreatId)) {
    return <LoadingSpinner message="Loading medical grid..." />;
  }

  if (!gridData || gridData.clients.length === 0) {
    return (
      <div className="retreat-medical-grid">
        <div className="medical-grid-empty">
          No bookings found for this retreat yet.
        </div>
      </div>
    );
  }

  return (
    <div className={`retreat-medical-grid${isFullscreen ? ' medical-grid-fullscreen' : ''}`}>
      {printSnapshot?.retreatId === retreatId && <RetreatMedicalGridPrint {...printSnapshot} onClose={() => setPrintSnapshot(null)} />}
      <Toast toast={toast} onDismiss={dismissToast} />
      <Modal open={!!change} title={change?.restore ? 'Require again' : 'Mark not required'}
        footer={null} onCancel={() => !saving && setChange(null)} zIndex={11000}>
        {change && <form className="space-y-4" onSubmit={event => { event.preventDefault(); void saveRequirement(); }}>
          <p className="font-semibold">{change.title}</p>
          <p>This changes only this booking. Files and medical decisions stay unchanged.</p>
          {change.restore ? <p>The previous requirement status will be restored and reminders may resume.</p> :
            <label className="block">Reason for this booking
              <textarea required maxLength={500} rows={3} value={reason} disabled={saving}
                placeholder="For example, returning for a second retreat"
                className="mt-1 block w-full rounded border p-2" onChange={event => setReason(event.target.value)} />
            </label>}
          {changeError && <p role="alert" className="text-red-700">{changeError}</p>}
          <div className="flex justify-end gap-3">
            <AppleButton variant="secondary" type="button" disabled={saving} onClick={() => setChange(null)}>Cancel</AppleButton>
            <AppleButton type="submit"
              disabled={saving || (!change.restore && !reason.trim())}>
              {saving ? 'Saving…' : change.restore ? 'Restore requirement' : 'Save exception'}
            </AppleButton>
          </div>
        </form>}
      </Modal>
      <Modal
        title={historyView ? `${historyView.clientName} · ${historyView.stage} history` : 'Medical history'}
        open={Boolean(historyView)}
        onCancel={() => setHistoryView(null)}
        footer={null}
        width={760}
      >
        {historyView && (
          <div className="space-y-5">
            <div>
              <h4 className="mb-2 font-semibold text-gray-900">Medical review iterations ({historyView.cell.reviews.length})</h4>
              <div className="space-y-2">
                {historyView.cell.reviews.map((review, index) => (
                  <div key={review._id || index} className={`rounded-lg border p-3 ${index === 0 ? 'border-blue-300 bg-blue-50' : 'border-gray-200 bg-gray-50'}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link to={`/${routePrefix}/medical-review-requests/${review._id}`} data-mrr-action="open">
                        MRR #{review.display_id || review._id?.slice(-6)}
                      </Link>
                      <span className="text-xs font-semibold uppercase text-gray-500">{index === 0 ? 'Latest' : `Previous ${index}`}</span>
                    </div>
                    <div className="mt-1 text-sm text-gray-700">{advisorStatus(review) || review.reviewDecision || review.decision || review.status || 'Pending'}</div>
                    <div className="mt-1 whitespace-pre-wrap text-sm text-gray-600">{review.reviewNotes || review.overallNotes || review.medicalStaffNotes || 'No review notes.'}</div>
                  </div>
                ))}
                {historyView.cell.reviews.length === 0 && <div className="text-sm text-gray-500">No MRRs.</div>}
              </div>
            </div>
            <div>
              <h4 className="mb-2 font-semibold text-gray-900">Artifacts ({historyView.cell.artifacts.length})</h4>
              <div className="flex flex-wrap gap-2">
                {historyView.cell.artifacts.map((artifact, index) => (
                  <Link key={artifact._id || index} to={`/${routePrefix}/medical-artifacts/${artifact._id}`} className="rounded-md border border-gray-200 px-3 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50">
                    Artifact #{artifact.display_id || artifact._id?.slice(-6)}{index === 0 ? ' · latest' : ''}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
      <Card><CardHeader className="!mb-0 flex-col xl:flex-row" title={<>Medical Grid {gridData.retreatCode || retreat?.retreatCode || retreat?.code || retreatId}</>}
        subtitle="EKG, liver, and medication-form review requests with linked artifacts, MRR numbers, submitted dates, decisions, and notes."
        action={<div className="flex flex-wrap items-center gap-2">
          <AppleButton variant="secondary" onClick={() => setPrintSnapshot({ retreatId, data: gridData, preparationItems, generatedAt: new Date().toISOString() })}>
            Print medical grid
          </AppleButton>
          <AppleButton variant="secondary" onClick={() => setIsFullscreen((current) => !current)} aria-label={isFullscreen ? 'Exit full screen' : 'Full screen'}>
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            {isFullscreen ? 'Exit full screen' : 'Full screen'}
          </AppleButton>
          <AppleButton variant="secondary" onClick={fetchGridData}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </AppleButton>
        </div>} /></Card>

      <div className="medical-grid-summary">
        {summaryCards.map((card) => (
          <div key={card.label} className="medical-grid-summary-card">
            <div className="medical-grid-summary-value">{card.value}</div>
            <div className="medical-grid-summary-label">{card.label}</div>
          </div>
        ))}
      </div>

      <div className="medical-grid-desktop">
        <div className="medical-grid-table-wrap">
          <table className="medical-grid-table">
            <thead>
              <tr>
                <th className="medical-row-header">Stage</th>
                {gridData.clients.map((client, index) => renderClientHeader(client, index))}
              </tr>
            </thead>
            <tbody>
              {gridData.rows.map((row) => (
                <tr key={row.key} className={`medical-row ${row.accentClass}`}>
                  <td className="medical-row-label">
                    <div className="medical-row-label-inner">
                      {getStageIcon(row.key)}
                      <div>
                        <div className="medical-row-title">{row.label}</div>
                        <div className="medical-row-subtitle">MRR · submitted · result · notes</div>
                      </div>
                    </div>
                  </td>
                  {row.cells.map((cell, index) => (
                    <td key={`${row.key}-${gridData.clients[index].bookingId}`} className="medical-grid-cell-td">
                      {renderCell(row.key, cell, gridData.clients[index])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="medical-grid-mobile">
        {gridData.clients.map((client, clientIndex) => (
          <article key={client.bookingId} className={`medical-mobile-card medical-client-header-${clientIndex % 6}`}>
            <div className="medical-mobile-card-header">
              <div className="medical-client-avatar" aria-hidden="true">
                {getClientInitials(client.clientName)}
              </div>
              <div className="medical-mobile-card-meta">
                <Link to={`/${routePrefix}/clients/${client.clientId}`} className="medical-client-name">
                  {client.clientName}
                </Link>
                {renderPreparationCalendar(client)}
                {/* PPVC-713: never show a raw ID hash as a stand-in for the client number. */}
                {client.clientDisplayId && <span className="medical-client-id">Client #{client.clientDisplayId}</span>}
              </div>
            </div>

            <div className="medical-mobile-stage-stack">
              {gridData.rows.map((row) => {
                const cell = row.cells[clientIndex];
                return (
                  <section key={`${client.bookingId}-${row.key}`} className="medical-mobile-stage">
                    <div className="medical-mobile-stage-header">
                      {getStageIcon(row.key)}
                      <span>{row.label}</span>
                    </div>
                    {renderCell(row.key, cell, client)}
                  </section>
                );
              })}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
};

export default RetreatTrackingGrid;
