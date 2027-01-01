import { medicalReviewGender } from './medicalReviewGender';
import { MedicalReviewAssignment } from './MedicalReviewAssignment';
import { effectiveArtifactType } from './entryDocumentType';
import MedicalReviewShareMessage from './MedicalReviewShareMessage';
import MedicalAdvisorHandoff from './MedicalAdvisorHandoff';
import useMedicalReviewToolsNavigate from './useMedicalReviewToolsNavigate';
import AppleButton from './AppleButton';
import MrrWhatsappDownloadButton from './MrrWhatsappDownloadButton';
import MedicalReviewBookingLink from './MedicalReviewBookingLink';
import WhatsappDownloadNames, { WhatsappDownloadNameData } from './WhatsappDownloadNames';
import MedicalReviewFollowUpButton from './MedicalReviewFollowUpButton';
import MedicalReviewFileDownload, { MedicalReviewDownloadContext } from './MedicalReviewFileDownload';
import MedicalReviewClientMessages from './MedicalReviewClientMessages';
import MedicalDocumentTypeIcon from './MedicalDocumentTypeIcon';
import { MedicalReviewAuditTrail } from './MedicalReviewAuditTrail';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Select } from 'antd';
import LoadingSpinner from './LoadingSpinner';
import { useAuth } from '../context/AuthContext';
import { medicalArtifactsApi, medicalReviewRequestsApi, usersApi } from '../services/api';
import { API_BASE_URL } from '../config/api.config';
import { Client, MedicalArtifact, MedicalReviewRequest, Retreat } from '../types';
import { AlertTriangle, Ban, ChevronDown, CircleHelp, FileText, RotateCcw, ThumbsDown, ThumbsUp } from 'lucide-react';
import {
  getMedicalReviewClientDisplayId,
  getMedicalReviewClientName,
  composeWhatsappReviewNotes,
  displayWhatsappReviewNotes,
  extractWhatsappNotes,
  findReviewerTranslation,
  formatMedicalReviewDecisionLabel,
  formatMedicalReviewRequestSummary,
  getArtifactSourceLanguage,
  getAssociatedMedicalReviewRequests,
  getQuestionnaireLanguageLabel,
  getQuestionnaireSourceLanguage,
  getReviewerTranslationDisplayState,
  medicalReviewDecisionLabels,
  medicalReviewDecisionOptions,
  normalizeMedicalReviewDecision,
  splitMedicalReviewRequestsByTimeline,
} from './MedicalReviewRequestsPage.helpers';
import { compareMedicalReviewStatuses, getMedicalReviewStatusLabel, isAdvisorEngagedMedicalReviewStatus, isPendingMedicalReviewStatus, medicalReviewStatuses, medicalReviewStatusPresentation, normalizeMedicalReviewStatus } from './medicalReviewStatus';
import { Badge } from './ui';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { useToast } from '../hooks/useToast';
import Toast from './Toast';
import { requestRetreatId, requestRetreatOptions } from './paymentRequestFilters';

const reviewStatusStyle = Object.fromEntries(Object.entries(medicalReviewStatusPresentation).map(([status, value]) => [status, value.badgeClass]));

const normalizeReviewStatus = normalizeMedicalReviewStatus;
const isPendingReview = (request: MedicalReviewRequest) => isPendingMedicalReviewStatus(request.status);

const decisionOptions = medicalReviewDecisionOptions;
const decisionLabels = medicalReviewDecisionLabels;

const decisionIcons: Record<string, any> = {
  OK: ThumbsUp,
  caution: AlertTriangle,
  more_info_needed: CircleHelp,
  'NOT OK': ThumbsDown,
  WONT_DO: Ban,
};

const getDecisionButtonClass = (option: typeof decisionOptions[number], selected: boolean, size: 'sm' | 'lg' = 'sm') => {
  const base = size === 'lg'
    ? 'min-h-12 w-full rounded-xl px-4 py-3 text-sm font-semibold'
    : 'rounded-full px-3 py-1 text-xs font-semibold';

  if (selected) {
    if (option === 'OK') return `${base} bg-green-600 text-white`;
    if (option === 'caution') return `${base} bg-yellow-500 text-white`;
    if (option === 'more_info_needed') return `${base} bg-blue-600 text-white`;
    return `${base} bg-red-600 text-white`;
  }

  if (option === 'OK') return `${base} border border-green-200 bg-green-50 text-green-800 hover:bg-green-100`;
  if (option === 'caution') return `${base} border border-yellow-200 bg-yellow-50 text-yellow-800 hover:bg-yellow-100`;
  if (option === 'more_info_needed') return `${base} border border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100`;
  return `${base} border border-red-200 bg-red-50 text-red-700 hover:bg-red-100`;
};

const requestTypeLabels: Record<string, string> = {
  ekg: 'EKG',
  liver: 'Liver Panel',
  both: 'EKG + Liver Panel',
  ekg_review: 'EKG',
  ceremony_ekg_review: 'Ceremony EKG Review',
  blood_pressure_review: 'Blood Pressure Review',
  liver_panel_review: 'Liver Panel Review',
  medications_review: 'Medications Review',
  questionnaire_review: 'Questionnaire Review',
  food_review: 'Food Intake Review',
  medical_question: 'Medical Question',
  general_clearance: 'General Clearance',
};

const getRequestTypeLabel = (requestType?: MedicalReviewRequest['requestType']) =>
  requestType ? requestTypeLabels[requestType] || requestType : 'Medical Review';

// Translation responses for older medication forms may contain serialized
// arrays/objects. Never expose that transport JSON to reviewers; turn it into
// readable labelled rows instead.
const formatTranslatedValue = (value: unknown): string => {
  if (value == null || value === '') return 'Not provided';
  let parsed: any = value;
  if (typeof value === 'string') {
    try { parsed = JSON.parse(value); } catch { return value; }
  }
  if (Array.isArray(parsed)) {
    return parsed.map((entry) => typeof entry === 'object' && entry !== null
      ? Object.entries(entry).map(([key, item]) => `${key.replace(/_/g, ' ')}: ${formatTranslatedValue(item)}`).join(' · ')
      : String(entry)).join('\n');
  }
  if (typeof parsed === 'object') {
    return Object.entries(parsed).map(([key, item]) => `${key.replace(/_/g, ' ')}: ${formatTranslatedValue(item)}`).join('\n');
  }
  return String(parsed);
};

const medicalReviewTypeFilters = [
  { value: 'all', label: 'All review types' },
  { value: 'ekg', label: 'EKG' },
  { value: 'liver', label: 'Liver' },
  { value: 'blood_pressure', label: 'Blood pressure' },
  { value: 'medications', label: 'Medications' },
  { value: 'questionnaire', label: 'Questionnaire' },
  { value: 'food', label: 'Food intake' },
  { value: 'general', label: 'General / question' },
] as const;

type MedicalReviewTypeFilter = typeof medicalReviewTypeFilters[number]['value'];

const requestTypeFilterGroups: Record<Exclude<MedicalReviewTypeFilter, 'all'>, string[]> = {
  ekg: ['ekg', 'ekg_review', 'ceremony_ekg_review'],
  liver: ['liver', 'liver_panel_review'],
  blood_pressure: ['blood_pressure_review'],
  medications: ['medications_review'],
  questionnaire: ['questionnaire_review'],
  food: ['food_review'],
  general: ['medical_question', 'general_clearance'],
};

const artifactTypeLabels: Record<string, string> = {
  ekg: 'Entry EKG',
  ceremony_ekg: 'Ceremony EKG',
  blood_pressure: 'Blood Pressure',
  liver_panel: 'Liver Panel',
  medications_form: 'Medications Form',
  medication_list: 'Medication List',
  questionnaire: 'Questionnaire',
  food_intake: 'Food Intake',
  contract: 'Contract',
  question: 'Question',
  other: 'Other',
};

const getArtifactTypeLabel = (artifactType?: MedicalArtifact['artifactType']) =>
  artifactType ? artifactTypeLabels[artifactType] || artifactType : 'Medical Artifact';

const documentStageLabels: Record<NonNullable<MedicalArtifact['documentStage']>, string> = {
  entry: 'Entry',
  pre_ceremony: 'Pre-Ceremony',
  in_ceremony: 'In-Ceremony',
  post_ceremony: 'Post-Ceremony',
  other: 'Other',
  additional: 'Additional',
};

const documentTypeLabels: Record<NonNullable<MedicalArtifact['documentType']>, string> = {
  EKG: 'EKG',
  BP: 'Blood Pressure',
  meds: 'Meds',
  questionnaire: 'Health Questionnaire',
  additional: 'Additional',
  Liver: 'Liver panel tests',
  Medications: 'Medications',
  other: 'Other',
};

const getId = (value: any): string | undefined => {
  if (!value) return undefined;
  if (typeof value === 'string') return value;
  return value._id;
};

const getRetreatSearchText = (retreat?: string | Retreat | null) => {
  if (!retreat) return '';
  if (typeof retreat === 'string') return retreat;
  return [
    retreat._id,
    retreat.name,
    retreat.code,
    retreat.retreatCode,
    retreat.location_town,
    retreat.location,
  ].filter(Boolean).join(' ');
};

const getClientSearchText = (client?: string | Client | null) => {
  if (!client) return '';
  if (typeof client === 'string') return client;
  return [
    client._id,
    client.display_id,
    client.firstName,
    client.lastName,
    client.fname,
    client.lname,
    client.email,
    client.phone,
  ].filter(Boolean).join(' ');
};

const requestMatchesTypeFilter = (request: MedicalReviewRequest, filter: MedicalReviewTypeFilter) => {
  if (filter === 'all') return true;
  const requestType = String(request.requestType || '').toLowerCase();
  const artifactTypes = (request.artifactIds || [])
    .filter((artifact): artifact is MedicalArtifact => typeof artifact !== 'string')
    .map((artifact) => String(artifact.artifactType || '').toLowerCase());
  const documentType = String(request.documentType || request.artifactSnapshot?.documentType || '').toLowerCase();
  const haystack = [requestType, documentType, ...artifactTypes];
  return requestTypeFilterGroups[filter].some((value) => haystack.includes(value))
    || (filter === 'ekg' && haystack.some((value) => value.includes('ekg')))
    || (filter === 'liver' && haystack.some((value) => value.includes('liver')));
};

type ArtifactFile = NonNullable<MedicalArtifact['files']>[number];
type FileReviewDraft = {
  artifactId?: string;
  fileKey?: string;
  fileName?: string;
  decision?: 'OK' | 'caution' | 'more_info_needed' | 'NOT OK' | '';
  notes?: string;
};
type ReviewContext = {
  whatsappDownloadNames?: WhatsappDownloadNameData;
  client?: any;
  bookings?: any[];
  screenings?: any[];
  medicalRecords?: any[];
  medications?: any[];
  questionnaires?: any[];
  bloodPressureReadings?: any[];
  artifacts?: {
    all?: MedicalArtifact[];
    entryEkg?: MedicalArtifact[];
    entryLiver?: MedicalArtifact[];
    medications?: MedicalArtifact[];
    questionnaire?: MedicalArtifact[];
    other?: MedicalArtifact[];
  };
  reviewHistory?: MedicalReviewRequest[];
};
type MedicalReviewAccessLink = {
  _id: string;
  reviewerName?: string;
  reviewerEmail?: string;
  label?: string;
  createdAt?: string;
  firstAccessedAt?: string;
  expiresAt?: string;
  lastAccessedAt?: string;
  accessCount?: number;
  firstAccessIp?: string;
  lastAccessIp?: string;
  revokedAt?: string;
  status?: string;
  url?: string;
};

const getArtifactFileUrl = (file: ArtifactFile) => file.url || file.filePath || file.s3Key || '';

const humanizeMedicalKey = (value: string) => value
  .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  .replace(/_/g, ' ')
  .replace(/^./, (letter) => letter.toUpperCase());

const flattenMedicalValues = (value: any, prefix = ''): Array<{ label: string; value: string }> => {
  if (value === null || value === undefined || value === '') return [];
  if (Array.isArray(value)) {
    const printable = value.filter((item) => item !== null && item !== undefined && item !== '');
    if (!printable.length) return [];
    if (printable.every((item) => typeof item !== 'object')) return [{ label: humanizeMedicalKey(prefix), value: printable.join(', ') }];
    return printable.flatMap((item, index) => flattenMedicalValues(item, `${prefix} ${index + 1}`.trim()));
  }
  if (typeof value === 'object') {
    return Object.entries(value).flatMap(([key, child]) => flattenMedicalValues(child, prefix ? `${prefix} — ${key}` : key));
  }
  if (typeof value === 'boolean') return [{ label: humanizeMedicalKey(prefix), value: value ? 'Yes' : 'No' }];
  return [{ label: humanizeMedicalKey(prefix), value: String(value) }];
};
const getArtifactFileKey = (file: ArtifactFile) => file.s3Key || file.filePath || file.url || file.fileName || '';
const getArtifactReviewTargets = (artifact: MedicalArtifact) => {
  if (artifact.files?.length) {
    return artifact.files.map((file) => ({
      artifact,
      file,
      fileKey: getArtifactFileKey(file),
    }));
  }
  const pseudoFile = {
    fileName: artifact.title || getArtifactTypeLabel(artifact.artifactType),
    filePath: `artifact:${artifact._id}`,
    uploadedAt: artifact.receivedAt,
  } as ArtifactFile;
  return [{ artifact, file: pseudoFile, fileKey: getArtifactFileKey(pseudoFile) }];
};
const sanitizeFileReviewDraft = (review: Partial<FileReviewDraft> & { reviewedAt?: string | Date; reviewedBy?: string }) => ({
  artifactId: review.artifactId || undefined,
  fileKey: review.fileKey || undefined,
  fileName: review.fileName || undefined,
  decision: (normalizeMedicalReviewDecision(review.decision) === 'WONT_DO' ? '' : normalizeMedicalReviewDecision(review.decision)) || undefined,
  notes: review.notes || undefined,
  reviewedAt: review.reviewedAt || undefined,
  reviewedBy: review.reviewedBy || undefined,
});
const isImageFile = (file: ArtifactFile) => Boolean(file.mimeType?.startsWith('image/')) || /\.(png|jpe?g|gif|webp|bmp|heic|heif)$/i.test(file.fileName || '');
const isPdfFile = (file: ArtifactFile) => file.mimeType === 'application/pdf' || /\.pdf($|\?)/i.test(file.fileName || '');
const getPopulatedArtifacts = (request: MedicalReviewRequest) =>
  (request.artifactIds || []).filter((artifact): artifact is MedicalArtifact => typeof artifact !== 'string');
const getRequestDocumentMeta = (request: MedicalReviewRequest) => {
  const artifact = getPopulatedArtifacts(request)[0];
  return {
    documentStage: request.documentStage || request.artifactSnapshot?.documentStage as MedicalArtifact['documentStage'] | undefined || artifact?.documentStage,
    documentType: request.documentType || request.artifactSnapshot?.documentType as MedicalArtifact['documentType'] | undefined || artifact?.documentType,
    ceremonyNumber: request.ceremonyNumber || request.artifactSnapshot?.ceremonyNumber || artifact?.ceremonyNumber,
  };
};
const formatDocumentMeta = (request: MedicalReviewRequest) => {
  const { documentStage, documentType, ceremonyNumber } = getRequestDocumentMeta(request);
  const parts = [
    documentStage ? documentStageLabels[documentStage] : '',
    documentType ? documentTypeLabels[documentType] : '',
    ceremonyNumber ? `Ceremony #${ceremonyNumber}` : '',
  ].filter(Boolean);
  return parts.join(' • ');
};
const formatCompactDocumentMeta = (request: MedicalReviewRequest) => formatMedicalReviewRequestSummary(request) || formatDocumentMeta(request);
const formatArtifactDocumentMeta = (artifact: MedicalArtifact) => {
  const parts = [
    artifact.documentStage ? documentStageLabels[artifact.documentStage] : '',
    artifact.documentType ? documentTypeLabels[artifact.documentType] : '',
    artifact.ceremonyNumber ? `Ceremony #${artifact.ceremonyNumber}` : '',
  ].filter(Boolean);
  return parts.join(' • ');
};
const formatDateTime = (value?: string | Date | null) => {
  if (!value) return 'Not set';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'Not set' : date.toLocaleString();
};
const labelFromKey = (value: string) =>
  value
    .replace(/([A-Z])/g, ' $1')
    .replace(/^./, (char) => char.toUpperCase())
    .trim();
const renderValue = (value: any): string => {
  if (value === null || value === undefined || value === '') return 'Not provided';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.length ? value.map((item) => renderValue(item)).join(', ') : 'Not provided';
  if (typeof value === 'object') {
    const selectedItems = Object.entries(value)
      .filter(([key, item]) => item === true && !['other'].includes(key))
      .map(([key]) => labelFromKey(key));
    const details = [value.details, value.otherDetails].filter(Boolean).join(', ');
    const other = value.other && details ? `Other: ${details}` : details;
    return [...selectedItems, other].filter(Boolean).join(', ') || 'Not provided';
  }
  return JSON.stringify(value, null, 2);
};
const getMedicationPdfUrl = (filePath?: string) => {
  if (!filePath) return '';
  return /^https?:\/\//i.test(filePath) ? filePath : `${API_BASE_URL}${filePath}`;
};

const ArtifactInlinePreview: React.FC<{ artifactId?: string; file: ArtifactFile; index: number; frame?: boolean }> = ({ artifactId, file, index, frame = true }) => {
  const storedPath = file.s3Key || file.filePath || '';
  const fallbackUrl = getArtifactFileUrl(file);
  const [previewUrl, setPreviewUrl] = useState('');
  const [contentType, setContentType] = useState(file.mimeType || '');
  const [isLoading, setIsLoading] = useState(false);
  const [previewError, setPreviewError] = useState('');
  const fileName = file.fileName || `File ${index + 1}`;

  useEffect(() => {
    let active = true;
    let objectUrl = '';

    const loadPreview = async () => {
      if (!artifactId || !storedPath) {
        setPreviewUrl(fallbackUrl);
        return;
      }

      setIsLoading(true);
      setPreviewError('');
      try {
        const response = await medicalArtifactsApi.getFileBlob(artifactId, storedPath);
        const blob = response.data as Blob;
        objectUrl = URL.createObjectURL(blob);
        if (active) {
          setContentType(String(blob.type || response.headers?.['content-type'] || file.mimeType || ''));
          setPreviewUrl(objectUrl);
        }
      } catch (error: any) {
        console.error('Error loading review request file preview:', error);
        if (active) {
          setPreviewError(error?.response?.data?.message || error?.message || 'Unable to load preview.');
          setPreviewUrl(fallbackUrl);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    loadPreview();

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [artifactId, storedPath, fallbackUrl, file.mimeType]);

  const previewFile = { ...file, mimeType: contentType || file.mimeType, fileName };
  const url = previewUrl || fallbackUrl;

  if (!frame) {
    return (
      <div className="mt-2 space-y-2">
        {isLoading && <div className="text-xs text-gray-500">Loading preview...</div>}
        {!isLoading && previewError && !url && <div className="text-xs text-red-600">{previewError}</div>}
        {!isLoading && url && isImageFile(previewFile) && (
          <img src={url} alt={fileName} className="w-full rounded-md bg-white object-contain" loading="lazy" />
        )}
        {!isLoading && url && isPdfFile(previewFile) && (
          <iframe src={url} title={fileName} className="h-[520px] w-full rounded-md bg-white" />
        )}
        {!isLoading && (!url || (!isImageFile(previewFile) && !isPdfFile(previewFile))) && (
          <div className="text-xs text-gray-600">Preview unavailable for this file type.</div>
        )}
        <div className="flex items-center justify-between gap-3 text-xs">
          <span className="truncate text-gray-700">{fileName}</span>
          <MedicalReviewFileDownload artifactId={artifactId} fileKey={storedPath} />
          {url && (
            <a href={url} target="_blank" rel="noreferrer" className="shrink-0 font-semibold text-blue-700 hover:text-blue-900">
              Open
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="mt-2 rounded-md border border-gray-200 bg-gray-50">
      {isLoading && (
        <div className="flex h-64 items-center justify-center rounded-t-md bg-white text-sm text-gray-500">Loading preview...</div>
      )}
      {!isLoading && previewError && !url && (
        <div className="p-3 text-xs text-red-600">{previewError}</div>
      )}
      {!isLoading && url && isImageFile(previewFile) && (
        <img src={url} alt={fileName} className="max-h-[520px] w-full rounded-t-md bg-white object-contain" loading="lazy" />
      )}
      {!isLoading && url && isPdfFile(previewFile) && (
        <iframe src={url} title={fileName} className="h-[520px] w-full rounded-t-md bg-white" />
      )}
      {!isLoading && (!url || (!isImageFile(previewFile) && !isPdfFile(previewFile))) && (
        <div className="p-3 text-xs text-gray-600">Preview unavailable for this file type.</div>
      )}
      <div className="flex items-center justify-between gap-3 border-t border-gray-200 p-2 text-xs">
        <span className="truncate text-gray-700">{fileName}</span>
        <MedicalReviewFileDownload artifactId={artifactId} fileKey={storedPath} />
        {url && (
          <a href={url} target="_blank" rel="noreferrer" className="shrink-0 font-semibold text-blue-700 hover:text-blue-900">
            Open
          </a>
        )}
      </div>
    </div>
  );
};

// PPVC-621/PPVC-643: any artifact (questionnaire, medications, etc.) whose
// source language differs from the reviewing advisor's preferred review
// language shows an AI-translated version of its answers alongside the
// original document -- everywhere an artifact's file is previewed, not just
// the aggregated Client Medical Summary section. Both copies are shown side
// by side (clearly labeled), rather than collapsing one under the other.
const ArtifactDocumentPreview: React.FC<{
  artifact: MedicalArtifact;
  file: ArtifactFile;
  index: number;
  frame?: boolean;
  targetLanguage: string;
  isGenerating: boolean;
  onRetry: () => void;
}> = ({ artifact, file, index, frame = true, targetLanguage, isGenerating, onRetry }) => {
  const sourceLanguage = getArtifactSourceLanguage(artifact);
  const translation = findReviewerTranslation(artifact, targetLanguage);
  const displayState = getReviewerTranslationDisplayState(sourceLanguage, targetLanguage, translation, isGenerating);

  if (displayState === 'not_needed') {
    return <ArtifactInlinePreview artifactId={artifact._id} file={file} index={index} frame={frame} />;
  }

  const translatedItems = translation?.items || [];
  const sourceLanguageLabel = getQuestionnaireLanguageLabel(sourceLanguage);
  const targetLanguageLabel = getQuestionnaireLanguageLabel(targetLanguage);

  return (
    <div className="space-y-2">
      {displayState === 'ready' && translatedItems.length > 0 && (
        <div className="rounded-md border border-emerald-200 bg-emerald-50 p-3">
          <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-emerald-100 px-2 py-1 text-[11px] font-bold uppercase text-emerald-900">{targetLanguageLabel} (AI translation)</div>
          <div className="space-y-2">
            {translatedItems.map((item, itemIndex) => (
              <div key={item.key || `${item.label}-${itemIndex}`} className="rounded-md bg-white px-3 py-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{item.label}</div>
                <div className="mt-1 whitespace-pre-wrap text-sm text-gray-900">{formatTranslatedValue(item.value)}</div>
              </div>
            ))}
          </div>
          <div className="mt-2 text-[11px] text-gray-500">{translation?.disclaimer || 'AI-generated translation. The original signed submission remains authoritative.'}</div>
        </div>
      )}
      {displayState === 'translating' && (
        <div className="rounded-md border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800">Translating this {sourceLanguageLabel} document to {targetLanguageLabel}…</div>
      )}
      {displayState === 'failed' && (
        <div className="flex items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <span>{targetLanguageLabel} translation failed.</span>
          <button type="button" onClick={onRetry} className="no-print rounded-md bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800">Retry translation</button>
        </div>
      )}
      <div>
        <div className="mb-1 text-xs font-semibold text-gray-600">Original document ({sourceLanguageLabel})</div>
        <ArtifactInlinePreview artifactId={artifact._id} file={file} index={index} frame={frame} />
      </div>
    </div>
  );
};

const MedicalReviewRequestsPage: React.FC = () => {
  const navigate = useMedicalReviewToolsNavigate();
  const location = useLocation();
  const { id } = useParams();
  const { user } = useAuth();
  const isMedicalRoute = location.pathname.startsWith('/medical/');
  const isEditRoute = location.pathname.endsWith('/edit');
  const isAdvisorReviewRoute = isMedicalRoute || user?.role === 'medical_advisor';
  const isAdminUser = ['admin', 'administrator'].includes(String(user?.role || '').toLowerCase());
  const isMagicReviewSession = user?.accessType === 'medical_review_magic_link';
  const canManageAccessLinks = user?.role === 'admin' && !isMagicReviewSession;
  // PPVC-643: the reviewing advisor's preferred language, defaulting to
  // English when unset -- drives which language translated documents are
  // shown/generated in below.
  const reviewerLanguage = String(user?.preferredReviewLanguage || 'en').toLowerCase();
  const routeId = id === 'new' ? undefined : id;
  const { toast, showSuccess, showError, dismiss: dismissToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState<MedicalReviewRequest[]>([]);
  const [selected, setSelected] = useState<MedicalReviewRequest | null>(null);
  const [messagesRefreshKey, setMessagesRefreshKey] = useState(0);
  const [history, setHistory] = useState<MedicalReviewRequest[]>([]);
  const [relatedArtifacts, setRelatedArtifacts] = useState<MedicalArtifact[]>([]);
  const [reviewDecision, setReviewDecision] = useState<(typeof decisionOptions)[number] | ''>('');
  const [wontDoReason, setWontDoReason] = useState<'' | 'duplicate' | 'not_relevant' | 'mistake' | 'no_longer_needed' | 'test_request' | 'other'>('');
  const [wontDoNote, setWontDoNote] = useState('');
  const [reviewChannel, setReviewChannel] = useState<'internal' | 'whatsapp'>('internal');
  const [whatsappStatus, setWhatsappStatus] = useState<'awaiting_response' | 'responded'>('awaiting_response');
  const [whatsappAdvisorUserId, setWhatsappAdvisorUserId] = useState('');
  const [whatsappSentAt, setWhatsappSentAt] = useState('');
  const [whatsappRespondedAt, setWhatsappRespondedAt] = useState('');
  const [whatsappDecision, setWhatsappDecision] = useState('');
  const [whatsappNotes, setWhatsappNotes] = useState('');
  const [medicalAdvisors, setMedicalAdvisors] = useState<any[]>([]);
  const [medicalStaffNotes, setMedicalStaffNotes] = useState('');
  const [onBehalfOfAdvisor, setOnBehalfOfAdvisor] = useState(false);
  const [delegationReason, setDelegationReason] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [nextReviewPrompt, setNextReviewPrompt] = useState<{ remaining: number; nextId?: string } | null>(null);
  const [resettingReview, setResettingReview] = useState(false);
  const [clientVisibleAdminNote, setClientVisibleAdminNote] = useState('');
  const [clientVisibleAdminNoteSource, setClientVisibleAdminNoteSource] = useState('');
  const [savingClientVisibleAdminNote, setSavingClientVisibleAdminNote] = useState(false);
  const [clientVisibleAdminNoteStatus, setClientVisibleAdminNoteStatus] = useState('');
  const [emailingClientVisibleAdminNote, setEmailingClientVisibleAdminNote] = useState(false);
  const [notifyingSubmission, setNotifyingSubmission] = useState(false);
  const [notifySubmissionStatus, setNotifySubmissionStatus] = useState('');
  const [translatingClientVisibleAdminNote, setTranslatingClientVisibleAdminNote] = useState(false);
  const [fileReviews, setFileReviews] = useState<FileReviewDraft[]>([]);
  const [reviewContext, setReviewContext] = useState<ReviewContext | null>(null);
  const [questionnaireTranslationStatus, setQuestionnaireTranslationStatus] = useState<'idle' | 'generating' | 'error'>('idle');
  const [artifactTranslationStatus, setArtifactTranslationStatus] = useState<Record<string, 'generating' | 'error'>>({});
  const [generatedMedicalSummary, setGeneratedMedicalSummary] = useState<{ summary: string; generatedBy: 'rules' | 'openai'; model?: string; language?: string; unavailableReason?: string; generatedAt: string } | null>(null);
  const [generatingMedicalSummary, setGeneratingMedicalSummary] = useState(false);
  const [accessLinkState, setAccessLinkState] = useState<{requestId:string;items:MedicalReviewAccessLink[]}>({requestId:'',items:[]});
  const accessLinks = accessLinkState.requestId===selected?._id?accessLinkState.items:[];
  const setAccessLinks = (items:MedicalReviewAccessLink[], requestId=selected?._id||'') => setAccessLinkState({requestId,items});
  const [generatedAccessLink, setGeneratedAccessLink] = useState<{requestId:string;url:string}|null>(null);
  const generatedAccessUrl = generatedAccessLink && generatedAccessLink.requestId===selected?._id?generatedAccessLink.url:'';
  const setGeneratedAccessUrl = (url:string) => setGeneratedAccessLink(url?{requestId:selected?._id||'',url}:null);
  const [accessLinkBusy, setAccessLinkBusy] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | MedicalReviewRequest['status']>('all');
  const [typeFilter, setTypeFilter] = useState<MedicalReviewTypeFilter>('all');
  const [retreatFilter, setRetreatFilter] = useState('');
  const [requestSearchFilter, setRequestSearchFilter] = useState('');
  const [pendingOnly, setPendingOnly] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [captureMode, setCaptureMode] = useState(false);
  const [relatedRecordsOpen, setRelatedRecordsOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const advisorAccessRef = useRef<HTMLDetailsElement>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!moreMenuOpen) return;
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) setMoreMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setMoreMenuOpen(false); };
    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [moreMenuOpen]);
  const reviewDecisionSectionRef = useRef<HTMLDivElement | null>(null);
  const canEditReview = user?.role === 'admin'
    || isEditRoute
    // PPVC-1095: 'pending' now specifically means "advisor has opened the review
    // link" -- this gate is intentionally the narrow helper, not the broad
    // not_sent/sent/pending bucket, because it's deciding whether the advisor is
    // actively engaged with this record right now.
    || (isAdvisorReviewRoute && isAdvisorEngagedMedicalReviewStatus(selected?.status) && !isMagicReviewSession);

  useEffect(() => {
    document.body.classList.toggle('medical-review-capture-mode', captureMode);
    return () => document.body.classList.remove('medical-review-capture-mode');
  }, [captureMode]);

  const loadRequests = useCallback(async () => {
    try {
      setLoading(true);
      const response = isMagicReviewSession && routeId
        ? { data: [] as MedicalReviewRequest[] }
        : isAdvisorReviewRoute
          ? await medicalReviewRequestsApi.getQueue()
          : await medicalReviewRequestsApi.getAll();
      const items = response.data || [];
      setRequests(items);

      const selectedId = routeId || items[0]?._id;
      let selectedItem = selectedId ? items.find((item: MedicalReviewRequest) => item._id === selectedId) || null : null;
      if (selectedId && !selectedItem) {
        const selectedResponse = await medicalReviewRequestsApi.getOne(selectedId);
        selectedItem = selectedResponse.data || null;
        if (selectedItem) {
          items.unshift(selectedItem);
          setRequests(items);
        }
      }
      setSelected(selectedItem);
      setReviewContext(null);
      setGeneratedAccessUrl('');
      setGeneratedMedicalSummary(null);

      if (selectedItem) {
        if (selectedItem._id) {
          const contextResponse = await medicalReviewRequestsApi.getContext(selectedItem._id);
          const context = contextResponse.data || null;
          setReviewContext(context);
          setHistory(context?.reviewHistory || []);
          setRelatedArtifacts(context?.artifacts?.all || getPopulatedArtifacts(selectedItem));
          if (canManageAccessLinks) {
            const linksResponse = await medicalReviewRequestsApi.getAccessLinks(selectedItem._id).catch(() => ({ data: [] }));
            setAccessLinks(linksResponse.data || [], selectedItem._id);
          } else {
            setAccessLinks([]);
          }
        } else {
          setReviewContext(null);
          setHistory([]);
          setRelatedArtifacts([]);
          setAccessLinks([]);
        }
        setOnBehalfOfAdvisor(false);
        setDelegationReason('');
        setReviewDecision(normalizeMedicalReviewDecision(selectedItem.reviewDecision) as (typeof decisionOptions)[number] | '');
        setWontDoReason(selectedItem.wontDoReason || '');
        setWontDoNote(selectedItem.wontDoNote || '');
        setReviewChannel(selectedItem.reviewChannel || 'internal');
        setWhatsappStatus(selectedItem.whatsappStatus || 'awaiting_response');
        setWhatsappAdvisorUserId(String((selectedItem.whatsappAdvisorUserId as any)?._id || selectedItem.whatsappAdvisorUserId || ''));
        setWhatsappSentAt(selectedItem.whatsappSentAt ? new Date(selectedItem.whatsappSentAt).toISOString().slice(0, 10) : '');
        setWhatsappRespondedAt(selectedItem.whatsappRespondedAt ? new Date(selectedItem.whatsappRespondedAt).toISOString().slice(0, 10) : '');
        setWhatsappDecision(selectedItem.whatsappDecision || '');
        setWhatsappNotes(extractWhatsappNotes(selectedItem));
        setMedicalStaffNotes(selectedItem.medicalStaffNotes || selectedItem.overallNotes || displayWhatsappReviewNotes(selectedItem) || '');
        setClientVisibleAdminNote(selectedItem.clientVisibleAdminNote || '');
        setClientVisibleAdminNoteSource(selectedItem.clientVisibleAdminNote || '');
        setClientVisibleAdminNoteStatus('');
        setFileReviews((selectedItem.fileReviews || []).map((review: NonNullable<MedicalReviewRequest['fileReviews']>[number]) => ({
          ...sanitizeFileReviewDraft(review),
          decision: normalizeMedicalReviewDecision(review.decision) || '',
        })));
      } else {
        setReviewContext(null);
        setHistory([]);
        setRelatedArtifacts([]);
        setAccessLinks([]);
      }
    } catch (error) {
      console.error('Error loading review requests:', error);
      setRequests([]);
      setSelected(null);
      setReviewContext(null);
      setHistory([]);
      setRelatedArtifacts([]);
      setAccessLinks([]);
    } finally {
      setLoading(false);
    }
  }, [routeId, isAdvisorReviewRoute, canManageAccessLinks, isMagicReviewSession]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  // PPVC-621/PPVC-643: a questionnaire whose source language differs from
  // the reviewing advisor's preferred review language should have that
  // translation generated automatically the moment the advisor views it, if
  // one wasn't already produced at submission time (e.g. the auto-trigger
  // failed, or this is a legacy record from before that existed). Only fires
  // when no translation into the advisor's language has ever been attempted
  // -- a 'failed' or 'translating' status is left alone here so a broken
  // translation doesn't get silently retried (and billed) on every page
  // view; that's a manual "Retry" action.
  useEffect(() => {
    const artifact = reviewContext?.artifacts?.questionnaire?.[0];
    const questionnaire = reviewContext?.questionnaires?.[0];
    const artifactId = artifact?._id;
    if (!artifactId || findReviewerTranslation(artifact, reviewerLanguage)) {
      setQuestionnaireTranslationStatus('idle');
      return;
    }
    const sourceLanguage = String(questionnaire?.language || (artifact.data as any)?.sourceLanguage || 'en').toLowerCase();
    if (sourceLanguage === reviewerLanguage) {
      setQuestionnaireTranslationStatus('idle');
      return;
    }
    let active = true;
    setQuestionnaireTranslationStatus('generating');
    medicalArtifactsApi.generateReviewerTranslation(artifactId, reviewerLanguage)
      .then((response) => {
        if (!active) return;
        setQuestionnaireTranslationStatus('idle');
        setReviewContext((current) => current ? {
          ...current,
          artifacts: {
            ...current.artifacts,
            questionnaire: (current.artifacts?.questionnaire || []).map((item) => item._id === artifactId ? response.data : item),
            all: (current.artifacts?.all || []).map((item) => item._id === artifactId ? response.data : item),
          },
        } : current);
      })
      .catch(() => { if (active) setQuestionnaireTranslationStatus('error'); });
    return () => { active = false; };
  }, [reviewContext?.artifacts?.questionnaire?.[0]?._id, reviewerLanguage, Boolean(findReviewerTranslation(reviewContext?.artifacts?.questionnaire?.[0], reviewerLanguage))]);

  const retryQuestionnaireTranslation = async () => {
    const artifact = reviewContext?.artifacts?.questionnaire?.[0];
    const questionnaire = reviewContext?.questionnaires?.[0];
    if (!artifact?._id) return;
    const sourceLanguage = String(questionnaire?.language || (artifact.data as any)?.sourceLanguage || artifact.translation?.sourceLanguage || '').toLowerCase();
    if (!sourceLanguage || sourceLanguage === reviewerLanguage) return;
    setQuestionnaireTranslationStatus('generating');
    try {
      const response = await medicalArtifactsApi.generateReviewerTranslation(artifact._id, reviewerLanguage, true);
      setQuestionnaireTranslationStatus('idle');
      setReviewContext((current) => current ? {
        ...current,
        artifacts: {
          ...current.artifacts,
          questionnaire: (current.artifacts?.questionnaire || []).map((item) => item._id === artifact._id ? response.data : item),
          all: (current.artifacts?.all || []).map((item) => item._id === artifact._id ? response.data : item),
        },
      } : current);
    } catch {
      setQuestionnaireTranslationStatus('error');
    }
  };

  const retreatOptions = useMemo(() => requestRetreatOptions(requests).map(option => ({
    ...option,
    searchText: [option.label, ...requests.filter(request => requestRetreatId(request) === option.value).map(request => getRetreatSearchText(request.retreatId))].join(' ').toLowerCase(),
  })), [requests]);

  const filteredRequests = useMemo(() => {
    const requestSearch = requestSearchFilter.trim().toLowerCase();
    const filtered = requests.filter((request) => {
      if (statusFilter !== 'all' && normalizeReviewStatus(request.status) !== statusFilter) return false;
      if (pendingOnly && !isPendingReview(request)) return false;
      if (!requestMatchesTypeFilter(request, typeFilter)) return false;
      if (retreatFilter && requestRetreatId(request) !== retreatFilter) return false;
      if (requestSearch) {
        const text = [
          request.display_id,
          request._id,
          request.requestType,
          request.status,
          request.source,
          request.documentStage,
          request.documentType,
          request.reviewDecision,
          request.assignedTo,
          request.assignedToEmail,
          getClientSearchText(request.clientId),
          getRetreatSearchText(request.retreatId),
          ...(request.artifactIds || []).map((artifact) => typeof artifact === 'string' ? artifact : [
            artifact._id,
            artifact.display_id,
            artifact.title,
            artifact.artifactType,
            artifact.documentStage,
            artifact.documentType,
          ].filter(Boolean).join(' ')),
        ].filter(Boolean).join(' ').toLowerCase();
        if (!text.includes(requestSearch)) return false;
      }
      return true;
    });
    return [...filtered].sort((a, b) => compareMedicalReviewStatuses(a.status, b.status)
      || new Date(b.requestedAt || b.createdAt || 0).getTime() - new Date(a.requestedAt || a.createdAt || 0).getTime());
  }, [pendingOnly, requests, requestSearchFilter, retreatFilter, statusFilter, typeFilter]);

  const reviewTimeline = useMemo(() => splitMedicalReviewRequestsByTimeline(selected, history), [history, selected]);
  const associatedRequests = useMemo(
    () => getAssociatedMedicalReviewRequests(selected, history),
    [history, selected],
  );

  const selectedArtifactIds = useMemo(() => {
    return new Set((selected?.artifactIds || []).map((artifact) => getId(artifact)));
  }, [selected]);

  const linkedArtifacts = useMemo(() => {
    if (!selected) return [];
    const populated = (selected.artifactIds || []).filter((artifact): artifact is MedicalArtifact => typeof artifact !== 'string');
    const relatedById = new Map(relatedArtifacts.filter((artifact) => artifact._id).map((artifact) => [artifact._id, artifact]));
    if (populated.length) {
      return populated.map((artifact) => (artifact._id && relatedById.get(artifact._id)) || artifact);
    }
    return relatedArtifacts.filter((artifact) => artifact._id && selectedArtifactIds.has(artifact._id));
  }, [relatedArtifacts, selected, selectedArtifactIds]);

  // PPVC-621: patch a freshly-translated artifact into every place a copy of
  // it is cached -- relatedArtifacts (drives linkedArtifacts, the document
  // preview panes) and reviewContext.artifacts (drives the Client Medical
  // Summary section) -- so both surfaces pick up the translation immediately.
  const applyArtifactTranslation = useCallback((artifactId: string, updatedArtifact: MedicalArtifact) => {
    setRelatedArtifacts((current) => current.map((item) => (item._id === artifactId ? updatedArtifact : item)));
    setReviewContext((current) => {
      if (!current?.artifacts) return current;
      const patch = (list?: MedicalArtifact[]) => (list ? list.map((item) => (item._id === artifactId ? updatedArtifact : item)) : list);
      return {
        ...current,
        artifacts: {
          ...current.artifacts,
          all: patch(current.artifacts.all),
          entryEkg: patch(current.artifacts.entryEkg),
          entryLiver: patch(current.artifacts.entryLiver),
          medications: patch(current.artifacts.medications),
          questionnaire: patch(current.artifacts.questionnaire),
          other: patch(current.artifacts.other),
        },
      };
    });
  }, []);

  // PPVC-621/PPVC-643: auto-generate a translation into the reviewing
  // advisor's preferred language the moment they open a request containing
  // an artifact whose source language differs from it, of any type
  // (medication forms included, not just questionnaires) -- mirrors the
  // dedicated questionnaire effect above but covers every artifact shown in
  // the detail-view document preview. Only fires once per artifact (no
  // translation into that language attempted yet); a failed or in-flight one
  // is left alone here.
  useEffect(() => {
    // linkedArtifacts covers the detail-view document preview; reviewContext's
    // "all" bucket covers the Client Medical Summary section -- a medication
    // artifact can appear in one without the other depending on how it's
    // linked, so both get checked.
    const candidates = new Map<string, MedicalArtifact>();
    [...linkedArtifacts, ...(reviewContext?.artifacts?.all || [])].forEach((artifact) => {
      if (artifact._id) candidates.set(artifact._id, artifact);
    });
    const targets = Array.from(candidates.values()).filter((artifact) => (
      artifact._id
      && !findReviewerTranslation(artifact, reviewerLanguage)
      && !artifactTranslationStatus[artifact._id]
      && getArtifactSourceLanguage(artifact) !== reviewerLanguage
    ));
    if (!targets.length) return;
    let active = true;
    targets.forEach((artifact) => {
      const artifactId = artifact._id as string;
      setArtifactTranslationStatus((prev) => ({ ...prev, [artifactId]: 'generating' }));
      medicalArtifactsApi.generateReviewerTranslation(artifactId, reviewerLanguage)
        .then((response) => {
          if (!active) return;
          setArtifactTranslationStatus((prev) => {
            const next = { ...prev };
            delete next[artifactId];
            return next;
          });
          if (response?.data) applyArtifactTranslation(artifactId, response.data);
        })
        .catch(() => {
          if (active) setArtifactTranslationStatus((prev) => ({ ...prev, [artifactId]: 'error' }));
        });
    });
    return () => { active = false; };
  }, [linkedArtifacts, reviewContext, artifactTranslationStatus, applyArtifactTranslation, reviewerLanguage]);

  const retryArtifactTranslation = async (artifact: MedicalArtifact) => {
    const artifactId = artifact._id;
    if (!artifactId) return;
    const sourceLanguage = getArtifactSourceLanguage(artifact);
    if (sourceLanguage === reviewerLanguage) return;
    setArtifactTranslationStatus((prev) => ({ ...prev, [artifactId]: 'generating' }));
    try {
      const response = await medicalArtifactsApi.generateReviewerTranslation(artifactId, reviewerLanguage, true);
      setArtifactTranslationStatus((prev) => {
        const next = { ...prev };
        delete next[artifactId];
        return next;
      });
      if (response?.data) applyArtifactTranslation(artifactId, response.data);
    } catch {
      setArtifactTranslationStatus((prev) => ({ ...prev, [artifactId]: 'error' }));
    }
  };

  const relatedRecordItems = useMemo(() => {
    if (!selected) return [] as Array<{ id: string; kind: 'artifact' | 'request'; label: string; date?: string | Date; item: MedicalArtifact | MedicalReviewRequest }>;
    const records: Array<{ id: string; kind: 'artifact' | 'request'; label: string; date?: string | Date; item: MedicalArtifact | MedicalReviewRequest }> = [];
    const seen = new Set<string>();
    const requestsForArtifact = [...history, ...associatedRequests].filter((request) => request._id && (request.artifactIds || []).some((artifact) => getId(artifact) && linkedArtifacts.some((linked) => getId(linked) === getId(artifact))));
    linkedArtifacts.forEach((artifact) => {
      const id = String(artifact._id || '');
      if (!id || seen.has(`a:${id}`)) return;
      const linkedRequest = requestsForArtifact.find((request) => (request.artifactIds || []).some((requestArtifact) => getId(requestArtifact) === id));
      if (linkedRequest?._id) {
        if (!seen.has(`r:${linkedRequest._id}`)) {
          seen.add(`r:${linkedRequest._id}`);
          records.push({ id: String(linkedRequest._id), kind: 'request', label: getRequestTypeLabel(linkedRequest.requestType), date: linkedRequest.createdAt || linkedRequest.requestedAt, item: linkedRequest });
        }
        seen.add(`a:${id}`);
        return;
      }
      seen.add(`a:${id}`);
      records.push({ id, kind: 'artifact', label: artifact.documentType || artifact.artifactType || 'Artifact', date: artifact.receivedAt || artifact.createdAt, item: artifact });
    });
    [...history, ...associatedRequests].forEach((request) => {
      const id = String(request._id || '');
      if (!id || id === selected._id || seen.has(`r:${id}`)) return;
      seen.add(`r:${id}`);
      records.push({ id, kind: 'request', label: getRequestTypeLabel(request.requestType), date: request.createdAt || request.requestedAt, item: request });
    });
    return records.sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
  }, [associatedRequests, history, linkedArtifacts, selected]);

  const profileHref = useMemo(() => {
    const clientId = getId(selected?.clientId);
    if (!clientId) return undefined;
    return `${isMedicalRoute ? '/medical/client' : '/admin/medical'}/${clientId}`;
  }, [isMedicalRoute, selected]);

  useEffect(() => {
    if (!isAdminUser) return;
    usersApi.findAll().then((response) => setMedicalAdvisors((response.data || []).filter((entry: any) => entry.role === 'medical_advisor' && entry.isActive !== false))).catch(() => setMedicalAdvisors([]));
  }, [isAdminUser]);

  const handleSelect = (request: MedicalReviewRequest) => {
    setSelected(request);
    setGeneratedAccessUrl('');
    navigate(`${isMedicalRoute ? '/medical/review-requests' : '/admin/medical-review-requests'}/${request._id}`);
  };

  const handleSaveReview = async (options?: { quickApprove?: boolean; redirectAfterSave?: boolean }) => {
    if (!selected?._id) return;
    setValidationError('');
    if (reviewChannel === 'whatsapp') {
      if (!whatsappAdvisorUserId || !whatsappSentAt) { setValidationError('Select the medical advisor and the date sent via WhatsApp.'); return; }
      if (whatsappStatus === 'responded' && (!whatsappRespondedAt || !whatsappDecision)) { setValidationError('Select the response date and the advisor’s result.'); return; }
      try {
        setSavingReview(true);
        // PPVC-1095: a WhatsApp send with no recorded reply is `sent`, not the
        // retired `awaiting_whatsapp` value -- WhatsApp has no "opened" signal,
        // so it stays at `sent` until a decision is recorded.
        const resultStatus = whatsappStatus !== 'responded' ? 'sent' : whatsappDecision === 'OK' ? 'approved' : whatsappDecision === 'NOT OK' ? 'rejected' : whatsappDecision === 'caution' ? 'caution' : whatsappDecision === 'more_info_needed' ? 'needs_resubmission' : whatsappDecision === 'WONT_DO' ? 'wont_do' : 'sent';
        await medicalReviewRequestsApi.update(selected._id, { reviewChannel: 'whatsapp', whatsappStatus, whatsappAdvisorUserId, whatsappSentAt, whatsappRespondedAt: whatsappStatus === 'responded' ? whatsappRespondedAt : undefined, whatsappDecision: whatsappStatus === 'responded' ? whatsappDecision as any : undefined, status: resultStatus as any, reviewDecision: whatsappStatus === 'responded' ? whatsappDecision as any : undefined, reviewedAt: whatsappStatus === 'responded' ? whatsappRespondedAt : undefined, reviewNotes: whatsappStatus === 'responded' ? composeWhatsappReviewNotes(whatsappNotes, whatsappDecision) : undefined });
        await loadRequests();
      } catch (error: any) {
        setValidationError(apiErrorMessage(error, 'Could not save WhatsApp status. Please try again.'));
      } finally { setSavingReview(false); setMessagesRefreshKey(value => value + 1); }
      return;
    }
    if (onBehalfOfAdvisor && delegationReason.trim().length < 3) {
      setValidationError('Enter a reason for recording the decision on behalf of the assigned advisor.');
      return;
    }
    const effectiveDecision = options?.quickApprove ? 'OK' : reviewDecision;
    const effectiveNotes = options?.quickApprove ? (medicalStaffNotes.trim() || 'no comment') : (medicalStaffNotes.trim() || (reviewDecision === 'WONT_DO' && wontDoReason ? `Won't do: ${wontDoReason}` : ''));
    if (!effectiveDecision || effectiveNotes.length < 2) {
      setValidationError('Choose a result and enter at least 2 characters before confirming.');
      reviewDecisionSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (effectiveDecision === 'WONT_DO' && !wontDoReason) {
      setValidationError("Select a reason for Won't do.");
      return;
    }
    if (effectiveDecision === 'WONT_DO' && wontDoReason === 'other' && wontDoNote.trim().length < 2) {
      setValidationError('Explain the Other reason before saving.');
      return;
    }
    const cleanedFileReviews = fileReviews
      .filter((review) => review.fileKey || review.fileName || review.notes || review.decision)
      .map((review) => sanitizeFileReviewDraft(review));
    try {
      setSavingReview(true);
      await medicalReviewRequestsApi.review(selected._id, {
        status: effectiveDecision === 'OK' ? 'approved' : effectiveDecision === 'NOT OK' ? 'rejected' : effectiveDecision === 'caution' ? 'caution' : 'needs_resubmission',
        reviewDecision: effectiveDecision || undefined,
        reviewNotes: effectiveNotes,
        overallNotes: effectiveNotes,
        medicalStaffNotes: effectiveNotes,
        wontDoReason: effectiveDecision === 'WONT_DO' && wontDoReason ? wontDoReason : undefined,
        wontDoNote: effectiveDecision === 'WONT_DO' ? wontDoNote.trim() : undefined,
        fileReviews: cleanedFileReviews as any,
        onBehalfOfAssignedAdvisor: onBehalfOfAdvisor,
        delegationReason: onBehalfOfAdvisor ? delegationReason.trim() : undefined,
      });
      await loadRequests();
      if (isMedicalRoute && !options?.redirectAfterSave) {
        const remainingRequests = requests.filter((request) => request._id !== selected._id && isPendingReview(request));
        setNextReviewPrompt({ remaining: remainingRequests.length, nextId: remainingRequests[0]?._id });
      }
      if (options?.redirectAfterSave) {
        navigate('/medical-dashboard');
      }
    } finally {
      setSavingReview(false);
      setMessagesRefreshKey(value => value + 1);
    }
  };

  const handleGenerateAccessLink = async () => {
    if (!selected?._id) return;
    setAccessLinkBusy(true);
    try {
      const response = await medicalReviewRequestsApi.createAccessLink(selected._id);
      setGeneratedAccessUrl(response.data.url || '');
      const linksResponse = await medicalReviewRequestsApi.getAccessLinks(selected._id);
      setAccessLinks(linksResponse.data || []);
    } catch (error: any) {
      showError(apiErrorMessage(error, 'Unable to generate medical review access link.'));
    } finally {
      setAccessLinkBusy(false);
    }
  };

  const handleResetReview = async () => {
    if (!selected?._id || user?.role !== 'admin') return;
    const reason = window.prompt('Why are you resetting this review result? This will be recorded in the audit log.');
    if (reason === null) return;
    if (reason.trim().length < 3) {
      showError('Enter a reason of at least 3 characters.');
      return;
    }
    if (!window.confirm('Reset this medical review to Pending and remove its current result? The previous result remains in review history and the audit log.')) return;
    try {
      setResettingReview(true);
      await medicalReviewRequestsApi.resetReview(selected._id, reason.trim());
      await loadRequests();
      showSuccess('Review reset to Pending.');
    } catch (error: any) {
      showError(apiErrorMessage(error, 'Unable to reset the medical review.'));
    } finally {
      setResettingReview(false);
    }
  };

  const handleSaveClientVisibleAdminNote = async () => {
    if (!selected?._id || user?.role !== 'admin') return;
    try {
      setSavingClientVisibleAdminNote(true);
      setClientVisibleAdminNoteStatus('');
      const response = await medicalReviewRequestsApi.updateClientVisibleAdminNote(
        selected._id,
        clientVisibleAdminNoteSource,
      );
      setSelected(response.data);
      setClientVisibleAdminNote(response.data.clientVisibleAdminNote || '');
      setClientVisibleAdminNoteStatus(clientVisibleAdminNoteSource.trim() ? 'Client message saved.' : 'Client message removed.');
    } catch (error: any) {
      setClientVisibleAdminNoteStatus(apiErrorMessage(error, 'Unable to save the client message.'));
    } finally {
      setSavingClientVisibleAdminNote(false);
    }
  };

  const handleEmailClientVisibleAdminNote = async () => {
    if (!selected?._id || !clientVisibleAdminNoteSource.trim()) { setClientVisibleAdminNoteStatus('Save a message before emailing it.'); return; }
    try { setEmailingClientVisibleAdminNote(true); await medicalReviewRequestsApi.updateClientVisibleAdminNote(selected._id, clientVisibleAdminNoteSource); const response = await medicalReviewRequestsApi.emailClientVisibleAdminNote(selected._id); setClientVisibleAdminNoteStatus(response.data.message || 'Client message emailed.'); }
    catch (error: any) { setClientVisibleAdminNoteStatus(apiErrorMessage(error, 'Unable to email the client message.')); }
    finally { setEmailingClientVisibleAdminNote(false); setMessagesRefreshKey(value => value + 1); }
  };
  // PPVC-686: resend the localized "submitted for review" email on demand
  // from the MRR detail page, not just the grid.
  const handleNotifySubmission = async () => {
    if (!selected?._id) return;
    try {
      setNotifyingSubmission(true);
      setNotifySubmissionStatus('');
      const response = await medicalReviewRequestsApi.notifySubmission(selected._id);
      setNotifySubmissionStatus(response.data.message || 'Client notified that their document was submitted for review.');
      if (response.data.emailSent) setSelected((current) => current ? { ...current, clientNotificationCount: (current.clientNotificationCount || 0) + 1 } : current);
    } catch (error: any) {
      setNotifySubmissionStatus(apiErrorMessage(error, 'Unable to notify the client.'));
    } finally {
      setNotifyingSubmission(false);
      setMessagesRefreshKey(value => value + 1);
    }
  };
  const handleTranslateClientVisibleAdminNote = async () => {
    if (!selected?._id || !clientVisibleAdminNoteSource.trim()) { setClientVisibleAdminNoteStatus('Save an English message before translating it.'); return; }
    const profileLanguage = String((reviewContext?.client as any)?.language || (typeof selected.clientId === 'object' ? (selected.clientId as any).language : '') || '').toLowerCase();
    const language = profileLanguage.startsWith('pl') || profileLanguage === 'polish' || profileLanguage === 'polski'
      ? 'pl'
      : profileLanguage.startsWith('cs') || profileLanguage.startsWith('cz') || profileLanguage === 'czech' || profileLanguage === 'cesky' || profileLanguage === 'česky' || profileLanguage === 'cestina' || profileLanguage === 'čeština'
        ? 'cs'
        : 'en';
    if (language === 'en') { setClientVisibleAdminNoteStatus('The client profile language is English.'); return; }
    try {
      setTranslatingClientVisibleAdminNote(true);
      await medicalReviewRequestsApi.updateClientVisibleAdminNote(selected._id, clientVisibleAdminNoteSource);
      const response = await medicalReviewRequestsApi.translateClientVisibleAdminNote(selected._id, language);
      const translated = (response.data as any)?.clientVisibleAdminNoteTranslations?.[language]?.text
        || (response.data as any)?.data?.clientVisibleAdminNoteTranslations?.[language]?.text;
      if (!translated) throw new Error('Translation returned no text.');
      setSelected(response.data);
      setClientVisibleAdminNote(translated);
      setClientVisibleAdminNoteStatus(`Translated to ${language === 'pl' ? 'Polish' : 'Czech'} for this client.`);
    } catch (error: any) {
      setClientVisibleAdminNoteStatus(error?.response?.data?.message || error?.message || 'Unable to translate the client message.');
    } finally {
      setTranslatingClientVisibleAdminNote(false);
    }
  };

  const handleRevokeAccessLink = async (accessLinkId: string) => {
    if (!window.confirm('Revoke this medical review access link?')) return;
    setAccessLinkBusy(true);
    try {
      await medicalReviewRequestsApi.revokeAccessLink(accessLinkId);
      if (selected?._id) {
        const linksResponse = await medicalReviewRequestsApi.getAccessLinks(selected._id);
        setAccessLinks(linksResponse.data || []);
      }
      showSuccess('Access link revoked.');
    } catch (error: any) {
      showError(apiErrorMessage(error, 'Unable to revoke access link.'));
    } finally {
      setAccessLinkBusy(false);
    }
  };

  const updateFileReview = (artifact: MedicalArtifact, file: ArtifactFile, patch: Partial<FileReviewDraft>) => {
    const artifactId = artifact._id;
    const fileKey = getArtifactFileKey(file);
    setFileReviews((prev) => {
      const existingIndex = prev.findIndex((review) => review.artifactId === artifactId && review.fileKey === fileKey);
      const nextReview = {
        artifactId,
        fileKey,
        fileName: file.fileName,
        ...(existingIndex >= 0 ? prev[existingIndex] : {}),
        ...patch,
      };
      if (existingIndex < 0) return [...prev, nextReview];
      return prev.map((review, index) => index === existingIndex ? nextReview : review);
    });
  };

  const getFileReview = (artifact: MedicalArtifact, file: ArtifactFile) => {
    const artifactId = artifact._id;
    const fileKey = getArtifactFileKey(file);
    return fileReviews.find((review) => review.artifactId === artifactId && review.fileKey === fileKey) || {};
  };

  const isPreCeremonyReview = useMemo(() => {
    return linkedArtifacts.some((artifact) =>
      artifact.documentStage === 'pre_ceremony'
      && (artifact.artifactType === 'ceremony_ekg' || artifact.artifactType === 'blood_pressure' || artifact.documentType === 'EKG' || artifact.documentType === 'BP')
    );
  }, [linkedArtifacts]);

  const preCeremonyClientColumns = useMemo(() => {
    const clients = new Map<string, { id: string; name: string; artifacts: MedicalArtifact[] }>();
    linkedArtifacts
      .filter((artifact) => artifact.documentStage === 'pre_ceremony')
      .forEach((artifact) => {
        const clientValue = artifact.clientId as any;
        const selectedClient = selected?.clientId as any;
        const clientId = getId(clientValue) || getId(selectedClient) || 'client';
        const clientName = clientValue && typeof clientValue === 'object'
          ? `${clientValue.firstName || ''} ${clientValue.lastName || ''}`.trim() || clientValue.email || `Client ${clientValue.display_id || ''}`.trim()
          : selectedClient && typeof selectedClient === 'object'
            ? `${selectedClient.firstName || ''} ${selectedClient.lastName || ''}`.trim() || selectedClient.email || String(clientId)
            : String(clientId);
        const current = clients.get(clientId) || { id: clientId, name: clientName, artifacts: [] as MedicalArtifact[] };
        current.artifacts.push(artifact);
        clients.set(clientId, current);
      });
    return Array.from(clients.values());
  }, [linkedArtifacts, selected?.clientId]);

  const renderArtifactReviewTarget = (artifact: MedicalArtifact, target: ReturnType<typeof getArtifactReviewTargets>[number]) => {
    const fileReview = getFileReview(artifact, target.file);
    const hasRealFile = !String(target.fileKey).startsWith('artifact:');
    return (
      <div key={`${artifact._id}-${target.fileKey}`} className="rounded-md border border-gray-200 bg-white p-2">
        <div className="text-xs font-semibold text-gray-900">{target.file.fileName || artifact.title}</div>
        <div className="text-[11px] text-gray-500">{formatDateTime(target.file.uploadedAt || artifact.receivedAt)}</div>
        {artifact.textContent && <div className="mt-2 whitespace-pre-wrap rounded bg-gray-50 p-2 text-xs text-gray-700">{artifact.textContent}</div>}
        {artifact.data && Object.keys(artifact.data).length > 0 && (
          <pre className="mt-2 max-h-28 overflow-auto rounded bg-gray-50 p-2 text-[11px] text-gray-600">{JSON.stringify(artifact.data, null, 2)}</pre>
        )}
        {hasRealFile && (
          <ArtifactDocumentPreview
            artifact={artifact}
            file={target.file}
            index={0}
            frame={false}
            targetLanguage={reviewerLanguage}
            isGenerating={Boolean(artifact._id && artifactTranslationStatus[artifact._id] === 'generating')}
            onRetry={() => retryArtifactTranslation(artifact)}
          />
        )}
        {isReadOnlyView ? (
          <div className="mt-2 rounded-md bg-gray-50 p-2 text-xs">
            <div className="font-semibold text-gray-900">{fileReview.decision || 'Not reviewed'}</div>
            <div className="mt-1 whitespace-pre-wrap text-gray-600">{fileReview.notes || 'No comment.'}</div>
          </div>
        ) : (
          <div className="mt-2 space-y-2">
            <div className="grid gap-2 sm:grid-cols-3">
              {decisionOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => option !== 'WONT_DO' && updateFileReview(artifact, target.file, { decision: option })}
                  className={getDecisionButtonClass(option, fileReview.decision === option, 'sm')}
                >
                  {decisionLabels[option]}
                </button>
              ))}
            </div>
            <textarea
              value={fileReview.notes || ''}
              onChange={(event) => updateFileReview(artifact, target.file, { notes: event.target.value })}
              rows={2}
              className="w-full rounded-md border border-gray-300 px-2 py-1 text-xs"
              placeholder="Optional comment"
            />
          </div>
        )}
      </div>
    );
  };

  const renderPreCeremonyMatrix = () => {
    if (!isPreCeremonyReview || !preCeremonyClientColumns.length) return null;
    const sections = [
      {
        key: 'ekg',
        label: 'Pre-Ceremony EKG',
        filter: (artifact: MedicalArtifact) => artifact.artifactType === 'ceremony_ekg' || artifact.documentType === 'EKG',
      },
      {
        key: 'bp',
        label: 'Blood Pressure',
        filter: (artifact: MedicalArtifact) => artifact.artifactType === 'blood_pressure' || artifact.documentType === 'BP',
      },
    ];
    return (
      <div className="rounded-md border border-blue-200 bg-blue-50 p-3">
        <div className="mb-3">
          <div className="text-sm font-semibold text-gray-900">Pre-ceremony combo review</div>
          <div className="text-xs text-gray-600">Each client column shows all EKG and BP entries linked to this request, including repeated captures.</div>
        </div>
        <div className="overflow-x-auto">
          <div
            className="grid min-w-[760px] gap-2"
            style={{ gridTemplateColumns: `180px repeat(${preCeremonyClientColumns.length}, minmax(220px, 1fr))` }}
          >
            <div className="rounded-md bg-white p-2 text-xs font-semibold text-gray-500">Review item</div>
            {preCeremonyClientColumns.map((client) => (
              <div key={client.id} className="rounded-md bg-white p-2 text-sm font-semibold text-gray-900">{client.name}</div>
            ))}
            {sections.map((section) => (
              <React.Fragment key={section.key}>
                <div className="rounded-md bg-white p-2 text-sm font-semibold text-gray-900">{section.label}</div>
                {preCeremonyClientColumns.map((client) => {
                  const artifacts = client.artifacts.filter(section.filter);
                  return (
                    <div key={`${section.key}-${client.id}`} className="space-y-2 rounded-md bg-white/70 p-2">
                      {artifacts.length ? artifacts.map((artifact) => (
                        <div key={artifact._id || `${section.key}-${artifact.title}`} className="space-y-2">
                          <div className="text-xs font-semibold text-blue-800">
                            #{artifact.display_id || '—'} {formatArtifactDocumentMeta(artifact)}
                          </div>
                          {getArtifactReviewTargets(artifact).map((target) => renderArtifactReviewTarget(artifact, target))}
                        </div>
                      )) : <div className="text-xs text-gray-500">No {section.label.toLowerCase()} linked.</div>}
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>
    );
  };

  const getScreeningValue = (screening: any, ...keys: string[]) => {
    const client = reviewContext?.client || {};
    for (const key of keys) {
      const value = screening?.[key] ?? client?.screeningData?.[key] ?? client?.[key];
      if (value !== undefined && value !== null && value !== '') return value;
    }
    return '';
  };

  const getScreeningBooleanDetails = (screening: any, flagKey: string, detailKey: string) => {
    const details = getScreeningValue(screening, detailKey);
    if (details) return details;
    const flag = getScreeningValue(screening, flagKey);
    return flag === true || flag === 'true' || flag === 'yes' || flag === 'Yes' ? 'Yes' : '';
  };

  const formatAlcoholUse = (screening: any) => {
    if (getScreeningValue(screening, 'alcoholSober')) {
      return 'Sober / does not drink alcohol';
    }
    const alcoholUse = getScreeningValue(screening, 'alcoholUse');
    if (!alcoholUse || typeof alcoholUse !== 'object') return '';

    const labels: Record<string, string> = {
      wine: 'Wine',
      beer: 'Beer',
      whiskey: 'Whiskey',
      vodka: 'Vodka',
    };

    return Object.entries(labels)
      .filter(([key]) => Boolean(alcoholUse[key]?.selected))
      .map(([key, label]) => {
        const entry = alcoholUse[key] || {};
        const details = [entry.frequency, entry.amount].filter(Boolean).join(', ');
        return details ? `${label}: ${details}` : label;
      })
      .join('\n');
  };

  const formatNicotine = (screening: any) => {
    const parts = [
      getScreeningValue(screening, 'nicotineCurrent') ? 'Currently smoking / vaping' : '',
      getScreeningValue(screening, 'nicotineWantsToQuit') ? 'Wants to quit' : '',
      getScreeningValue(screening, 'nicotineSince') ? `Smoking since: ${getScreeningValue(screening, 'nicotineSince')}` : '',
      getScreeningValue(screening, 'nicotinePerDay') ? `Per day: ${getScreeningValue(screening, 'nicotinePerDay')}` : '',
      getScreeningValue(screening, 'nicotineNotes'),
    ].filter(Boolean);
    return parts.join('\n');
  };

  const renderReadOnlyScreening = (screening: any) => {
    const fileUrl = getScreeningValue(screening, 'handwritingImageUrl');

    return (
      <div key={screening._id || screening.createdAt || 'screening'} className="space-y-3 text-sm">
        {reviewContext?.client && (
          <div className="rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-700">
            <span className="font-semibold text-gray-900">Client:</span>{' '}
            {reviewContext.client.firstName} {reviewContext.client.lastName}
            {reviewContext.client.display_id ? ` #${reviewContext.client.display_id}` : ''}
          </div>
        )}
        {fileUrl && (
          <a href={String(fileUrl)} target="_blank" rel="noreferrer" className="inline-flex items-center text-xs font-semibold text-blue-700">
            Open screening file
          </a>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          {[
            { label: 'Why seeking iboga', keys: ['whySeekingIboga', 'mainIntent'] },
            { label: 'Medical conditions', keys: ['medicalConditions', 'healthConditions', 'generalConditions'] },
            { label: 'Observations', keys: ['observations', 'generalNotes', 'notes'] },
            { label: 'Anxiety diagnosed since', keys: ['anxietySince'] },
            { label: 'Depression diagnosed since', keys: ['depressionSince'] },
            { label: 'Psychiatrist care', value: getScreeningBooleanDetails(screening, 'psychiatristCare', 'psychiatristCareDetails') },
            { label: 'Heart', keys: ['heartConditions', 'heartCondition'] },
            { label: 'Liver', keys: ['liverConditions', 'liverCondition'] },
            { label: 'Medications', keys: ['currentMedications', 'medications'] },
            { label: 'Blood pressure', keys: ['bloodPressureIssues', 'bloodPressure'] },
            { label: 'Alcohol use', value: formatAlcoholUse(screening) },
            { label: 'Nicotine', value: formatNicotine(screening) },
            { label: 'Drug history', keys: ['drugsHistory', 'addictionHistory'] },
            { label: 'Previous plant medicines', keys: ['previousPlantMedicines'] },
          ].map((item) => {
            const value = item.value !== undefined ? item.value : getScreeningValue(screening, ...(item.keys || []));
            if (!value) return null;
            return (
              <div key={item.label} className="rounded-md bg-gray-50 px-3 py-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{item.label}</div>
                <div className="mt-1 whitespace-pre-wrap text-sm text-gray-900">{String(value)}</div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderArtifactList = (artifacts: MedicalArtifact[] = [], emptyText: string) => {
    if (!artifacts.length) return <div className="text-sm text-gray-500">{emptyText}</div>;
    return (
      <div className="space-y-2">
        {artifacts.map((artifact) => (
          <div key={artifact._id || `${artifact.artifactType}-${artifact.title}`} className="rounded-md border border-gray-200 bg-white p-3 text-sm">
            <div className="font-semibold text-gray-900">#{artifact.display_id || '—'} {getArtifactTypeLabel(artifact.artifactType)}: {artifact.title}</div>
            <div className="text-xs text-gray-500">{formatDateTime(artifact.receivedAt)} • {artifact.files?.length || 0} file(s)</div>
            {artifact.textContent && <div className="mt-2 whitespace-pre-wrap text-gray-700">{artifact.textContent}</div>}
            {artifact.notes && <div className="mt-2 text-gray-600">Notes: {artifact.notes}</div>}
            {!!artifact.files?.length && (
              <div className="mt-2 space-y-3">
                {artifact.files.map((file, index) => {
                  const url = getArtifactFileUrl(file);
                  return (artifact._id && (file.s3Key || file.filePath)) || url ? (
                    <ArtifactDocumentPreview
                      key={`${file.fileName || url}-${index}`}
                      artifact={artifact}
                      file={file}
                      index={index}
                      frame={false}
                      targetLanguage={reviewerLanguage}
                      isGenerating={Boolean(artifact._id && artifactTranslationStatus[artifact._id] === 'generating')}
                      onRetry={() => retryArtifactTranslation(artifact)}
                    />
                  ) : (
                    <span key={`${file.fileName || index}`} className="rounded-md border border-gray-200 px-2 py-1 text-xs text-gray-500">{file.fileName || `File ${index + 1}`}</span>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
    );
  };

  const renderRelatedRequestCard = (item: MedicalReviewRequest, label: string) => (
    <button
      key={item._id}
      type="button"
      onClick={() => handleSelect(item)}
      className="block w-full rounded-md border border-gray-200 bg-white p-3 text-left transition hover:border-blue-300 hover:bg-blue-50"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="font-semibold text-gray-900">
          #{item.display_id || '—'} • Attempt {item.attemptNumber || 1}
        </div>
        <Badge colorClassName={reviewStatusStyle[item.status] || 'bg-gray-100 text-gray-700'}>{item.status}</Badge>
      </div>
      <div className="mt-1 text-xs uppercase tracking-wide text-gray-500">{label}</div>
      <div className="mt-1 text-sm text-gray-600">
        {formatCompactDocumentMeta(item) || getRequestTypeLabel(item.requestType)}
        {item.reviewDecision ? ` • ${formatMedicalReviewDecisionLabel(item.reviewDecision)}` : ''}
      </div>
      <div className="mt-1 text-xs text-gray-500">
        {displayWhatsappReviewNotes(item) || item.medicalStaffNotes || item.overallNotes || 'No notes saved yet.'}
      </div>
    </button>
  );

  const contextSummary = (count: number, empty = 'No records') => count ? `${count} record${count === 1 ? '' : 's'}` : empty;

  const handlePrintMedicalSummary = () => {
    const content = document.getElementById('mrr-medical-summary');
    if (!content) return;
    const popup = window.open('', '_blank', 'noopener,noreferrer');
    if (!popup) {
      showError('Allow pop-ups to print or save the medical summary as PDF.');
      return;
    }
    const styles = Array.from(document.querySelectorAll('link[rel="stylesheet"], style')).map((node) => node.outerHTML).join('');
    popup.document.write(`<!doctype html><html><head><title>Medical Summary - MRR #${selected?.display_id || ''}</title>${styles}<style>body{padding:28px;background:white}.no-print{display:none!important}@media print{body{padding:0}}</style></head><body>${content.outerHTML}</body></html>`);
    popup.document.close();
    popup.focus();
    window.setTimeout(() => popup.print(), 300);
  };

  const handleGenerateMedicalSummary = async () => {
    if (!selected?._id) return;
    setGeneratingMedicalSummary(true);
    try {
      const response = await medicalReviewRequestsApi.generateMedicalSummary(selected._id);
      setGeneratedMedicalSummary(response.data);
    } catch (error: any) {
      showError(apiErrorMessage(error, 'Unable to generate the medical summary.'));
    } finally {
      setGeneratingMedicalSummary(false);
    }
  };

  const renderMedicalSummary = () => {
    const screening = contextScreenings[0];
    const questionnaire = reviewContext?.questionnaires?.[0];
    const medicalRecord = reviewContext?.medicalRecords?.[0];
    const medicationRecords = reviewContext?.medications || [];
    const medicationArtifacts = reviewContext?.artifacts?.medications || [];
    const getMedicationArtifact = (medication: any) =>
      medicationArtifacts.find((artifact) => String(artifact.data?.intakeId || '') === String(medication?._id || ''));
    const bpReadings = reviewContext?.bloodPressureReadings || [];
    const allArtifacts = reviewContext?.artifacts?.all || [];
    const entryEkg = allArtifacts.filter((artifact) => artifact.documentStage === 'entry' && effectiveArtifactType(artifact) === 'ekg');
    const entryLiver = allArtifacts.filter((artifact) => artifact.documentStage === 'entry' && effectiveArtifactType(artifact) === 'liver_panel');
    const preCeremony = allArtifacts.filter((artifact) => artifact.documentStage === 'pre_ceremony');
    const ceremonyData = allArtifacts.filter((artifact) => artifact.documentStage === 'in_ceremony' || artifact.documentStage === 'post_ceremony');
    const questionnaireValues = flattenMedicalValues(questionnaire?.answers || {});
    const questionnaireArtifact = reviewContext?.artifacts?.questionnaire?.[0];
    const questionnaireSourceLanguage = getQuestionnaireSourceLanguage(questionnaire, questionnaireArtifact);
    const questionnaireTranslation = findReviewerTranslation(questionnaireArtifact, reviewerLanguage);
    const questionnaireEnglishValues = (questionnaireTranslation?.items || []).map((item) => ({ label: item.label, value: item.value }));
    const questionnaireTranslationDisplayState = getReviewerTranslationDisplayState(
      questionnaireSourceLanguage,
      reviewerLanguage,
      questionnaireTranslation,
      questionnaireTranslationStatus === 'generating',
    );
    const latestBp = bpReadings[0];
    const generatedOverview = [
      screening ? 'Screening form received.' : 'Screening form not received.',
      questionnaire ? `Questionnaire #${questionnaire.display_id || '—'} received.` : 'Questionnaire not received.',
      medicalRecord ? 'Overall medical record received.' : 'Overall medical record not received.',
      medicationRecords.length ? `${medicationRecords.length} medication form${medicationRecords.length === 1 ? '' : 's'} received.` : 'Medication form not received.',
      entryEkg.length ? `${entryEkg.length} entry EKG record${entryEkg.length === 1 ? '' : 's'} available.` : 'Entry EKG not received.',
      entryLiver.length ? `${entryLiver.length} entry liver record${entryLiver.length === 1 ? '' : 's'} available.` : 'Entry liver panel not received.',
      latestBp ? `Latest BP ${latestBp.systolic}/${latestBp.diastolic}${latestBp.pulse ? `, pulse ${latestBp.pulse}` : ''}, recorded ${formatDateTime(latestBp.recordedAt)}.` : 'No pre-retreat BP readings received.',
      ceremonyData.length ? `${ceremonyData.length} in/post-ceremony medical record${ceremonyData.length === 1 ? '' : 's'} available.` : 'No in-ceremony data received.',
    ];
    const sourceHeader = (source: string, received?: string, id?: string | number) => (
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-gray-500">
        <span className="rounded-full bg-blue-100 px-2 py-1 font-semibold text-blue-800">Source: {source}{id ? ` #${id}` : ''}</span>
        {received && <span>Received {formatDateTime(received)}</span>}
      </div>
    );
    const missing = (label: string) => <div className="rounded-md border border-amber-200 bg-amber-50 px-3 py-3 text-sm font-medium text-amber-900">Not received: {label}</div>;
    const valuesGrid = (values: Array<{ label: string; value: string }>) => (
      <div className="grid gap-2 sm:grid-cols-2">
        {values.map((item, index) => <div key={`${item.label}-${index}`} className="rounded-md bg-gray-50 px-3 py-2"><div className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{item.label}</div><div className="mt-1 whitespace-pre-wrap text-sm text-gray-900">{item.value}</div></div>)}
      </div>
    );
    // PPVC-621/PPVC-643: a questionnaire whose source language differs from
    // the reviewing advisor's preferred review language shows its AI
    // translation alongside the original-language answers -- the original
    // submission stays available and is never replaced by the translation,
    // just shown next to it. Branching lives in
    // getReviewerTranslationDisplayState (MedicalReviewRequestsPage.helpers.ts).
    const questionnaireContent = !questionnaire ? missing('Initial questionnaire') : (
      <>
        {sourceHeader('Initial questionnaire', questionnaire.submitted_at || questionnaire.createdAt, questionnaire.display_id)}
        {!questionnaireValues.length ? (
          <div className="text-sm text-gray-500">The questionnaire record exists but contains no answers.</div>
        ) : questionnaireTranslationDisplayState === 'not_needed' ? (
          valuesGrid(questionnaireValues)
        ) : (
          <div className="space-y-3">
            {questionnaireTranslationDisplayState === 'ready' && questionnaireEnglishValues.length ? (
              <div>
                <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-emerald-100 px-2 py-1 text-[11px] font-bold uppercase text-emerald-900">{getQuestionnaireLanguageLabel(reviewerLanguage)} (AI translation)</div>
                {valuesGrid(questionnaireEnglishValues)}
                <div className="mt-2 text-[11px] text-gray-500">{questionnaireTranslation?.disclaimer || 'AI-generated translation. The original signed submission remains authoritative.'}</div>
              </div>
            ) : questionnaireTranslationDisplayState === 'translating' ? (
              <div className="rounded-md border border-blue-200 bg-blue-50 px-3 py-3 text-sm text-blue-800">Translating to {getQuestionnaireLanguageLabel(reviewerLanguage)}…</div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-900">
                <span>{questionnaireTranslationDisplayState === 'failed' ? `${getQuestionnaireLanguageLabel(reviewerLanguage)} translation failed.` : `No ${getQuestionnaireLanguageLabel(reviewerLanguage)} translation yet.`}</span>
                <button type="button" onClick={retryQuestionnaireTranslation} className="no-print rounded-md bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:opacity-60">
                  {questionnaireTranslationDisplayState === 'failed' ? 'Retry translation' : `Generate ${getQuestionnaireLanguageLabel(reviewerLanguage)} translation`}
                </button>
              </div>
            )}
            <div>
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">Original ({getQuestionnaireLanguageLabel(questionnaireSourceLanguage)})</div>
              {valuesGrid(questionnaireValues)}
            </div>
          </div>
        )}
      </>
    );

    // PPVC-621: same English-translation-first treatment as the questionnaire
    // above, applied to each medication form's linked artifact (matched by
    // artifact.data.intakeId -> medication._id).
    const renderMedicationContent = (medication: any) => {
      const medicationArtifact = getMedicationArtifact(medication);
      const sourceLanguage = getArtifactSourceLanguage(medicationArtifact);
      const isGenerating = Boolean(medicationArtifact?._id && artifactTranslationStatus[medicationArtifact._id] === 'generating');
      const medicationTranslation = findReviewerTranslation(medicationArtifact, reviewerLanguage);
      const translationDisplayState = getReviewerTranslationDisplayState(sourceLanguage, reviewerLanguage, medicationTranslation, isGenerating);
      const translatedValues = (medicationTranslation?.items || []).map((item) => ({ label: item.label, value: formatTranslatedValue(item.value) }));
      return (
        <div key={medication._id} className="rounded-md bg-gray-50 p-3">
          {sourceHeader('Medication form', medication.date_collected || medication.createdAt, medication.display_id)}
          {translationDisplayState === 'ready' && translatedValues.length > 0 && (
            <div className="mb-2">
              <div className="mb-2 inline-flex items-center gap-2 rounded-full bg-emerald-100 px-2 py-1 text-[11px] font-bold uppercase text-emerald-900">{getQuestionnaireLanguageLabel(reviewerLanguage)} (AI translation)</div>
              {valuesGrid(translatedValues)}
              <div className="mt-2 text-[11px] text-gray-500">{medicationTranslation?.disclaimer || 'AI-generated translation. The original signed submission remains authoritative.'}</div>
            </div>
          )}
          {translationDisplayState === 'translating' && (
            <div className="mb-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">Translating to {getQuestionnaireLanguageLabel(reviewerLanguage)}…</div>
          )}
          {translationDisplayState === 'failed' && (
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              <span>{getQuestionnaireLanguageLabel(reviewerLanguage)} translation failed.</span>
              <button type="button" onClick={() => medicationArtifact && retryArtifactTranslation(medicationArtifact)} className="no-print rounded-md bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800">Retry translation</button>
            </div>
          )}
          {medication.admin_notes && <div className="text-sm text-gray-800">Admin notes: {medication.admin_notes}</div>}
          {medication.medstaff_review_notes && <div className="mt-1 text-sm text-gray-800">Medical notes: {medication.medstaff_review_notes}</div>}
          {medication.pdf_file && (
            <a href={getMedicationPdfUrl(medication.pdf_file)} target="_blank" rel="noreferrer" className="no-print mt-2 inline-block text-xs font-semibold text-blue-700">
              {translationDisplayState === 'ready' || translationDisplayState === 'translating' ? `Open original PDF (${getQuestionnaireLanguageLabel(sourceLanguage)})` : 'Open source PDF'}
            </a>
          )}
        </div>
      );
    };

    return <section id="mrr-medical-summary" className="rounded-xl border border-slate-300 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-200 pb-4">
        <div><div className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">Source-backed clinical context</div><h2 className="mt-1 text-xl font-semibold text-gray-950">Client Medical Summary</h2><p className="mt-1 text-sm text-gray-600">Compiled for MRR #{selected?.display_id || '—'} on {new Date().toLocaleString()}. Verify clinical decisions against the linked source records.</p></div>
        <button type="button" onClick={handlePrintMedicalSummary} className="no-print rounded-md border border-gray-300 bg-white px-3 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-50">Print / Save PDF</button>
      </div>

      <div className="mt-4 rounded-lg border border-blue-200 bg-blue-50 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><div className="text-sm font-semibold text-blue-950">Reviewer-language equivalent</div><div className="mt-1 text-xs text-blue-800">Generated from the records below in the advisor's configured review language. The original records remain authoritative.</div></div><button type="button" disabled={generatingMedicalSummary} onClick={handleGenerateMedicalSummary} className="no-print rounded-md bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60">{generatingMedicalSummary ? 'Generating…' : 'Generate reviewer equivalent'}</button></div>
        {generatedMedicalSummary ? <div className="mt-3"><div className="mb-2 inline-flex rounded-full bg-blue-100 px-2 py-1 text-[11px] font-bold uppercase text-blue-900">{generatedMedicalSummary.language || 'English'} equivalent</div><div className="whitespace-pre-wrap rounded-md bg-white/80 p-3 text-sm text-blue-950">{generatedMedicalSummary.summary}</div><div className="mt-2 text-[11px] text-blue-800">Generated {formatDateTime(generatedMedicalSummary.generatedAt)} · {generatedMedicalSummary.generatedBy === 'openai' ? `AI (${generatedMedicalSummary.model || 'OpenAI'})` : 'Source rules fallback'}{generatedMedicalSummary.unavailableReason ? ` · ${generatedMedicalSummary.unavailableReason}` : ''} · Verify against original source files.</div></div> : <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-blue-950">{generatedOverview.map((line) => <li key={line}>{line}</li>)}</ul>}
      </div>

      <div className="mt-4 space-y-3">
        <details className="rounded-md border border-gray-200 p-3" open><summary className="cursor-pointer font-semibold text-gray-900">Screening form</summary><div className="mt-3">{screening ? <>{sourceHeader('Screening form', screening.screeningCompletedDate || screening.updatedAt || screening.createdAt, screening.display_id)}{renderReadOnlyScreening(screening)}</> : missing('Screening form')}</div></details>
        <details className="rounded-md border border-gray-200 p-3" open><summary className="cursor-pointer font-semibold text-gray-900">Questionnaire</summary><div className="mt-3">{questionnaireContent}</div></details>
        <details className="rounded-md border border-gray-200 p-3"><summary className="cursor-pointer font-semibold text-gray-900">Overall medical form / history</summary><div className="mt-3">{medicalRecord ? <>{sourceHeader('Overall medical record', medicalRecord.updatedAt || medicalRecord.createdAt, medicalRecord.display_id)}{valuesGrid([
          { label: 'General notes', value: medicalRecord.generalNotes }, { label: 'Final medical clearance', value: medicalRecord.finalMedicalClearance === true ? 'Yes' : medicalRecord.finalMedicalClearance === false ? 'No' : '' }, { label: 'Clearance notes', value: medicalRecord.medicalClearanceNotes }, { label: 'EKG result', value: medicalRecord.ekgResults }, { label: 'Liver result', value: medicalRecord.liverPanelResults }, { label: 'Blood pressure', value: medicalRecord.bloodPressureSystolic && medicalRecord.bloodPressureDiastolic ? `${medicalRecord.bloodPressureSystolic}/${medicalRecord.bloodPressureDiastolic}` : '' },
        ].filter((item) => item.value))}</> : missing('Overall medical form')}</div></details>
        <details className="rounded-md border border-gray-200 p-3"><summary className="cursor-pointer font-semibold text-gray-900">Medication forms · {medicationRecords.length || 'Not received'}</summary><div className="mt-3 space-y-2">{medicationRecords.length ? medicationRecords.map((medication) => renderMedicationContent(medication)) : missing('Medication form')}</div></details>
        <details className="rounded-md border border-gray-200 p-3" open><summary className="cursor-pointer font-semibold text-gray-900">Entry EKG and liver panel</summary><div className="mt-3 grid gap-3 lg:grid-cols-2"><div><div className="mb-2 text-xs font-bold uppercase text-gray-500">Entry EKG</div>{entryEkg.length ? renderArtifactList(entryEkg, '') : missing('Entry EKG')}</div><div><div className="mb-2 text-xs font-bold uppercase text-gray-500">Entry liver panel</div>{entryLiver.length ? renderArtifactList(entryLiver, '') : missing('Entry liver panel')}</div></div></details>
        <details className="rounded-md border border-gray-200 p-3" open><summary className="cursor-pointer font-semibold text-gray-900">Pre-retreat blood pressures · {bpReadings.length || 'Not received'}</summary><div className="mt-3">{bpReadings.length ? <div className="overflow-x-auto"><table className="min-w-full text-left text-sm"><thead><tr className="border-b text-xs uppercase text-gray-500"><th className="p-2">Recorded</th><th className="p-2">BP</th><th className="p-2">Pulse</th><th className="p-2">Source</th><th className="p-2">Notes</th></tr></thead><tbody>{bpReadings.map((reading) => <tr key={reading._id} className="border-b border-gray-100"><td className="p-2">{formatDateTime(reading.recordedAt)}</td><td className="p-2 font-semibold">{reading.systolic}/{reading.diastolic}</td><td className="p-2">{reading.pulse || '—'}</td><td className="p-2">{reading.source || 'record'}</td><td className="p-2">{reading.notes || '—'}</td></tr>)}</tbody></table></div> : missing('Pre-retreat blood pressure readings')}</div></details>
        <details className="rounded-md border border-gray-200 p-3"><summary className="cursor-pointer font-semibold text-gray-900">Pre-ceremony data · {preCeremony.length || 'Not received'}</summary><div className="mt-3">{preCeremony.length ? renderArtifactList(preCeremony, '') : missing('Pre-ceremony BP / EKG data')}</div></details>
        <details className="rounded-md border border-gray-200 p-3"><summary className="cursor-pointer font-semibold text-gray-900">In- and post-ceremony data · {ceremonyData.length || 'Not received'}</summary><div className="mt-3">{ceremonyData.length ? renderArtifactList(ceremonyData, '') : missing('In-ceremony and post-ceremony data')}</div></details>
        <details className="rounded-md border border-gray-200 p-3"><summary className="cursor-pointer font-semibold text-gray-900">Medical review history · {reviewContext?.reviewHistory?.length || 0}</summary><div className="mt-3 space-y-2">{reviewContext?.reviewHistory?.length ? reviewContext.reviewHistory.map((item) => renderRelatedRequestCard(item, 'Previous medical review')) : <div className="text-sm text-gray-500">No previous medical reviews.</div>}</div></details>
      </div>
    </section>;
  };

  if (loading) {
    return <LoadingSpinner message="Loading medical review requests..." />;
  }

  const isDetailView = Boolean(routeId);
  const isReadOnlyView = Boolean(selected) && !canEditReview;
  const contextScreenings = reviewContext?.screenings?.length
    ? reviewContext.screenings
    : reviewContext?.client?.screeningData
      ? [reviewContext.client.screeningData]
      : [];
  const selectedClientProfileId = getId(selected?.clientId) || getId(reviewContext?.client);
  const selectedClientDisplayId = getMedicalReviewClientDisplayId(selected, reviewContext?.client);
  const selectedClientName = getMedicalReviewClientName(selected, reviewContext?.client);
  const selectedClientAge = (() => {
    const dob = reviewContext?.client?.dateOfBirth || reviewContext?.client?.birthDate || reviewContext?.client?.screeningData?.dateOfBirth;
    if (!dob) return '';
    const date = new Date(dob);
    if (Number.isNaN(date.getTime())) return '';
    const today = new Date();
    let age = today.getFullYear() - date.getFullYear();
    if (today < new Date(today.getFullYear(), date.getMonth(), date.getDate())) age -= 1;
    return age > 0 ? `${age}` : '';
  })();
  const selectedClientGender = medicalReviewGender(
    getId(reviewContext?.client) === selectedClientProfileId ? reviewContext?.client : selected?.clientId,
  );
  const retreatStartDate = (() => {
    const retreat: any = typeof selected?.retreatId === 'object' ? selected.retreatId : (reviewContext as any)?.booking?.retreat;
    const value = retreat?.startDate || retreat?.dateFrom || retreat?.checkInDate;
    return value ? new Date(value).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : '';
  })();
  const isMissingOverallDecision = Boolean(validationError && !reviewDecision);
  const isMissingMedicalStaffNotes = Boolean(validationError && medicalStaffNotes.trim().length < 2);
  const pendingQueueCount = requests.filter((request) => isPendingReview(request)).length;
  const originalArtifactIds = selected
    ? Array.from(new Set([
        getId(selected.medicalArtifactId),
        ...(selected.artifactIds || []).map((artifact) => getId(artifact)),
      ].filter((artifactId): artifactId is string => Boolean(artifactId))))
    : [];
  const artifactRoutePrefix = isMedicalRoute ? '/medical' : '/admin';
  const aiAssessmentArtifact = linkedArtifacts.find((artifact) => artifact.aiAssessment);
  const aiAssessment = aiAssessmentArtifact?.aiAssessment;
  const aiAssessmentPanel = aiAssessment ? (
    <details className="rounded-lg border border-blue-200 bg-blue-50 p-3">
      <summary className="cursor-pointer text-sm font-bold text-blue-950">AI analysis</summary>
      <div className="mt-3 space-y-2 text-sm text-blue-950">
        {!!aiAssessment.extractedValues?.length && <div><div className="font-semibold">Extracted values</div><ul className="mt-1 list-disc pl-5">{aiAssessment.extractedValues.map((item) => <li key={item.label}>{item.label}: {item.value}</li>)}</ul></div>}
        {!!aiAssessment.missingOrUnreadable?.length && <div><div className="font-semibold">Missing or unreadable</div><ul className="mt-1 list-disc pl-5">{aiAssessment.missingOrUnreadable.map((item) => <li key={item}>{item}</li>)}</ul></div>}
        {!!aiAssessment.potentialConcerns?.length && <div><div className="font-semibold text-amber-800">Potential concerns</div><ul className="mt-1 list-disc pl-5 text-amber-800">{aiAssessment.potentialConcerns.map((item) => <li key={item}>{item}</li>)}</ul></div>}
        <div className="border-t border-blue-200 pt-2 text-xs font-bold">Requires medical advisor review{aiAssessment.assessedAt ? ` · ${formatDateTime(aiAssessment.assessedAt)}` : ''}</div>
      </div>
    </details>
  ) : null;
  // PPVC-710: visible count of every client-facing email actually sent for
  // this MRR -- incremented server-side in one place, this is a readout.
  const notifiedCount = selected?.clientNotificationCount || 0;
  const notifiedCountBadge = (
    <span
      title={notifiedCount > 0 ? `Client notified ${notifiedCount} time${notifiedCount === 1 ? '' : 's'}` : 'Client has not been notified yet'}
      className={`inline-flex items-center rounded-full px-2 py-1 text-xs font-semibold ${notifiedCount > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-500'}`}
    >
      Notified {notifiedCount}
    </span>
  );

  const clientVisibleAdminNotePanel = isAdminUser ? (
    <section className="rounded-md border border-indigo-200 bg-indigo-50 p-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200 pb-3"><span className="flex flex-wrap items-center gap-2 text-xs text-indigo-700">{notifiedCountBadge}{notifySubmissionStatus || 'Resend the "submitted for review" email for this MRR.'}</span><button type="button" onClick={() => void handleNotifySubmission()} disabled={notifyingSubmission} className="rounded-md border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50">{notifyingSubmission ? 'Notifying...' : 'Notify client'}</button></div>
      <label htmlFor="mrr-client-visible-admin-note" className="block text-sm font-semibold text-indigo-950">Client-visible admin note</label>
      <p className="mt-1 text-xs leading-relaxed text-indigo-800">This message appears below the client’s submitted medical form in IbogaReady. Medical advisor notes remain private.</p>
      <textarea id="mrr-client-visible-admin-note" value={clientVisibleAdminNote} onChange={(event) => { setClientVisibleAdminNote(event.target.value); setClientVisibleAdminNoteSource(event.target.value); setClientVisibleAdminNoteStatus(''); }} rows={4} maxLength={5000} className="mt-3 w-full rounded-md border border-indigo-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200" placeholder="Write the client-safe explanation here..." />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2"><span className="text-xs text-indigo-700">{clientVisibleAdminNoteStatus || `${clientVisibleAdminNote.length}/5000 characters`}</span><div className="flex flex-wrap gap-2"><button type="button" onClick={handleTranslateClientVisibleAdminNote} disabled={translatingClientVisibleAdminNote || savingClientVisibleAdminNote || !clientVisibleAdminNote.trim()} className="rounded-md border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50">{translatingClientVisibleAdminNote ? 'Translating...' : 'Translate for client'}</button><button type="button" onClick={handleSaveClientVisibleAdminNote} disabled={savingClientVisibleAdminNote} className="rounded-md border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50">{savingClientVisibleAdminNote ? 'Saving...' : 'Save message'}</button><button type="button" onClick={handleEmailClientVisibleAdminNote} disabled={emailingClientVisibleAdminNote || savingClientVisibleAdminNote || !clientVisibleAdminNote.trim()} className="rounded-md bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:opacity-50">{emailingClientVisibleAdminNote ? 'Emailing...' : 'Save & email client'}</button></div></div>
    </section>
  ) : null;
  const navigationRequests = requests;
  const selectedRequestIndex = selected ? navigationRequests.findIndex((request) => request._id === selected._id) : -1;
  const previousRequest = selectedRequestIndex > 0 ? navigationRequests[selectedRequestIndex - 1] : undefined;
  const nextRequest = selectedRequestIndex >= 0 ? navigationRequests[selectedRequestIndex + 1] : undefined;
  const stateReturnPath = (location.state as any)?.returnTo;
  const storedReturnPath = sessionStorage.getItem('medicalReviewReturnPath');
  const returnToPath = [stateReturnPath, storedReturnPath].find((path) => typeof path === 'string' && path.includes('/medical/review-groups/')) || '';
  const reviewListPath = returnToPath || (isMedicalRoute ? '/medical/review-requests' : '/admin/medical-review-requests');
  const preparationBookings = Array.from(new Set([getId((selected as any)?.bookingId), ...linkedArtifacts.map(artifact => getId(artifact.bookingId))].filter(Boolean))) as string[];
  const reviewNav = (request?: MedicalReviewRequest) => request?._id && navigate(`${reviewListPath}/${request._id}`);
  const navigationControls = (className = '') => isDetailView && selected ? (
    <div className={`grid grid-cols-3 gap-2 ${className}`}>
      <button type="button" disabled={!previousRequest} onClick={() => reviewNav(previousRequest)} className="min-h-10 rounded-lg border border-blue-200 bg-blue-50 text-xs font-bold text-blue-700 disabled:opacity-40">← Previous</button>
      <button type="button" onClick={() => navigate(reviewListPath)} className="min-h-10 rounded-lg border border-blue-200 bg-blue-50 text-xs font-bold text-blue-700">↑ List view</button>
      <button type="button" disabled={!nextRequest} onClick={() => reviewNav(nextRequest)} className="min-h-10 rounded-lg border border-blue-200 bg-blue-50 text-xs font-bold text-blue-700 disabled:opacity-40">Next →</button>
    </div>
  ) : null;
  const queuePosition = selectedRequestIndex >= 0 ? `${selectedRequestIndex + 1} of ${navigationRequests.length}` : '';

  const renderAdvisorAccess = () => canManageAccessLinks && selected?._id ? (
    <details id="mrr-advisor-access" ref={advisorAccessRef} className="rounded-md border border-gray-200 bg-white">
      <summary className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm font-semibold text-gray-900">
        <span>Advisor review link access</span>
        <span className="rounded-full bg-gray-100 px-2 py-1 text-[11px] font-semibold text-gray-600">
          {accessLinks.length} link{accessLinks.length === 1 ? '' : 's'}
        </span>
      </summary>
      <div className="border-t border-gray-200 p-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-sm font-semibold text-gray-900">WhatsApp reviewer access</div>
            <div className="text-xs text-gray-500">Magic links open only this medical review and require full login for any other page.</div>
          </div>
          <button
            type="button"
            disabled={accessLinkBusy}
            onClick={handleGenerateAccessLink}
            className="rounded-md bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
          >
            Generate advisor link
          </button>
        </div>
        {generatedAccessUrl && (
          <div className="mt-3 rounded-md border border-blue-200 bg-blue-50 p-2">
            <div className="mb-1 text-xs font-semibold text-blue-900">New access link</div>
            <div className="break-all text-xs text-blue-900">{generatedAccessUrl}</div>
            <MedicalReviewShareMessage request={selected} contextClient={reviewContext?.client} url={generatedAccessUrl}/>
          </div>
        )}
        <div className="mt-3 space-y-2">
          {accessLinks.length ? accessLinks.map((link) => (
            <div key={link._id} className="rounded-md border border-gray-200 bg-gray-50 p-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-gray-900">
                  {link.reviewerName || link.reviewerEmail || 'Assigned reviewer'} · {link.label || 'review'}
                </div>
                <span className="rounded-full bg-white px-2 py-1 font-semibold text-gray-700">{link.status || 'not_accessed'}</span>
              </div>
              <div className="mt-1 grid gap-1 text-gray-600 sm:grid-cols-2">
                <div>Created: {formatDateTime(link.createdAt)}</div>
                <div>First access: {link.firstAccessedAt ? formatDateTime(link.firstAccessedAt) : 'Not accessed yet'}</div>
                <div>
                  Expires: {link.expiresAt
                    ? formatDateTime(link.expiresAt)
                    : 'One hour after first successful access'}
                </div>
                <div>Access count: {link.accessCount || 0}</div>
                <div>First IP: {link.firstAccessIp || '-'}</div>
                <div>Last IP: {link.lastAccessIp || '-'}</div>
              </div>
              {link.url ? (
                <div className="mt-2 rounded-md border border-blue-100 bg-white p-2">
                  <div className="break-all text-[11px] font-medium text-blue-900">{link.url}</div>
                  <MedicalReviewShareMessage request={selected} contextClient={reviewContext?.client} url={link.url}/>
                </div>
              ) : (
                <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-800">
                  This older link was stored as a hash only. Generate a new one if you need to copy it again.
                </div>
              )}
              {!link.revokedAt && (
                <button
                  type="button"
                  disabled={accessLinkBusy}
                  onClick={() => handleRevokeAccessLink(link._id)}
                  className="mt-2 rounded-md border border-red-200 bg-white px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60"
                >
                  Revoke
                </button>
              )}
            </div>
          )) : (
            <div className="text-xs text-gray-500">No WhatsApp access links generated yet.</div>
          )}
        </div>
      </div>
    </details>
  ) : null;

  return (
    <MedicalReviewDownloadContext.Provider value={selected?._id || ''}>
    <div className={`medical-review-page overflow-x-hidden p-0 sm:p-6 ${!isDetailView ? 'mrr-index-page' : ''}`}>
      <Toast toast={toast} onDismiss={dismissToast} />
      {nextReviewPrompt && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/30 px-4" role="dialog" aria-modal="true" aria-label="Review saved">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 text-center shadow-2xl">
            <div className="text-lg font-bold text-gray-900">Review saved</div>
            <div className="mt-2 text-sm text-gray-600">{nextReviewPrompt.remaining} remaining</div>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setNextReviewPrompt(null)} className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-700">Stay here</button>
              <button type="button" disabled={!nextReviewPrompt.nextId} onClick={() => { const nextId = nextReviewPrompt.nextId; setNextReviewPrompt(null); if (nextId) navigate(`${isMedicalRoute ? '/medical/review-requests' : '/admin/medical-review-requests'}/${nextId}`); }} className="flex-1 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Next review</button>
            </div>
          </div>
        </div>
      )}
      {isDetailView && selected ? (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 text-sm">
            <button type="button" onClick={() => navigate(reviewListPath)} className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline">
              ↑ Medical reviews
            </button>
            <div className="flex items-center gap-3">
              {queuePosition && <span className="text-xs font-semibold text-gray-500">{queuePosition}</span>}
              <div className="inline-flex overflow-hidden rounded-lg border border-gray-300">
                <button type="button" disabled={!previousRequest} onClick={() => reviewNav(previousRequest)} className="border-r border-gray-300 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:hover:bg-white">← Previous</button>
                <button type="button" disabled={!nextRequest} onClick={() => reviewNav(nextRequest)} className="bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:hover:bg-white">Next →</button>
              </div>
            </div>
          </div>
          <div className="mb-4 overflow-hidden rounded-xl border border-gray-200 bg-white sm:mb-6">
            <div className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500">Medical Review</p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <h1 className="text-2xl font-extrabold leading-none text-blue-800 sm:text-3xl">{selected.display_id ? `MRR #${selected.display_id}` : 'MRR number not assigned'}</h1>
                  <Badge colorClassName={reviewStatusStyle[selected.status] || 'bg-gray-100 text-gray-700'}>{selected.status}</Badge>
                </div>
                <section aria-label="Review identity" className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-base font-bold text-gray-900">
                    {profileHref ? <a href={profileHref} className="text-blue-800 underline decoration-blue-200 underline-offset-4 hover:text-blue-950">{selectedClientName}</a> : selectedClientName}
                  </span>
                  <span className="text-gray-400">·</span>
                  <span className="text-sm font-semibold text-gray-700">{selectedClientDisplayId && selectedClientProfileId ? <a href={`${isMedicalRoute ? '/medical/client' : '/admin/clients'}/${selectedClientProfileId}`} className="text-blue-800 underline decoration-blue-200 underline-offset-4 hover:text-blue-950">Client ID: {selectedClientDisplayId}</a> : selectedClientDisplayId ? `Client ID: ${selectedClientDisplayId}` : 'Client ID unavailable'}</span>
                  {selectedClientAge && <span className="text-sm text-gray-500">· {selectedClientAge} yo</span>}
                  <span className="text-sm text-gray-700">Gender: {selectedClientGender}</span>
                </section>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-2 py-1 font-semibold text-gray-700"><MedicalDocumentTypeIcon type={selected.requestType} fallbackType={selected.documentType} />{formatCompactDocumentMeta(selected) || getRequestTypeLabel(selected.requestType)}</span>
                  <button type="button" className="mrr-related-inline-toggle" onClick={() => setRelatedRecordsOpen((open) => !open)} aria-expanded={relatedRecordsOpen}><FileText size={13} /> Related reviews <ChevronDown size={12} className={relatedRecordsOpen ? 'rotate-180' : ''} /></button>
                  <span>
                    {selected.createdAt
                      ? `Created ${formatDateTime(selected.createdAt)}`
                      : selected.requestedAt
                        ? `Created ${formatDateTime(selected.requestedAt)}`
                        : 'No created date'}
                  </span>
                  {retreatStartDate && <span>Retreat starts {retreatStartDate}</span>}
                  {originalArtifactIds.map((artifactId, index) => (
                    <button
                      key={artifactId}
                      type="button"
                      onClick={() => navigate(`${artifactRoutePrefix}/medical-artifacts/${artifactId}/edit`)}
                      className="rounded-md border border-blue-200 bg-blue-50 px-2 py-1 font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      {originalArtifactIds.length > 1 ? `Edit original artifact ${index + 1}` : 'Edit original artifact'}
                    </button>
                  ))}
                  {originalArtifactIds.length === 0 && (
                    <span className="rounded-md bg-amber-50 px-2 py-1 font-medium text-amber-800">No original artifact linked</span>
                  )}
                </div>
                <button type="button" className="mrr-related-mobile-toggle mt-3 sm:hidden" onClick={() => document.getElementById('mobile-additional-info')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}>
                  Additional information <ChevronDown size={13} />
                </button>
              </div>
              <div className="flex w-full flex-wrap items-center gap-2 lg:w-auto">
                <MrrWhatsappDownloadButton requestId={selected._id!} requestNumber={selected.display_id} onError={showError} />
                {canManageAccessLinks && selected._id && (
                  <AppleButton variant="secondary" size="sm" aria-controls="mrr-advisor-access" onClick={() => {
                    const access = advisorAccessRef.current;
                    if (!access) return;
                    access.open = true;
                    access.querySelector('summary')?.focus();
                  }} className="rounded-md border border-blue-200 bg-white px-3 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50">
                    Advisor review link
                  </AppleButton>
                )}
                <MedicalReviewFollowUpButton request={selected} onSaved={changes => {
                  setSelected(current => current ? { ...current, ...changes } : current);
                  setRequests(current => current.map(item => item._id === selected._id ? { ...item, ...changes } : item));
                }} />
                {user?.role === 'admin' && <button type="button" onClick={() => navigate(`/admin/medical-review-requests/${selected._id}/edit`)} className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">Edit request</button>}
                {['admin', 'medical_staff'].includes(user?.role || '') && preparationBookings.map(bookingId => <button key={bookingId} type="button" onClick={() => { const artifact = linkedArtifacts.find(item => getId(item.bookingId) === bookingId); const params = new URLSearchParams({ medicalReviewRequestId: selected._id || '', artifactId: artifact?._id || '' }); navigate(`${isMedicalRoute ? '/medical' : '/admin'}/bookings/${bookingId}/medication-stop-plan?${params}`); }} className="rounded-md bg-indigo-700 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-800">Add to Medical Preparation Calendar{preparationBookings.length > 1 ? ` · booking ${bookingId}` : ''}</button>)}
                {['admin','medical_staff'].includes(user?.role||'')&&!preparationBookings.length&&getId(selected.clientId)&&<button type="button" className="rounded-md bg-indigo-700 px-3 py-2 text-sm font-semibold text-white" onClick={()=>navigate(`${isMedicalRoute?'/medical':'/admin'}/medical-preparation?new=1&clientId=${encodeURIComponent(getId(selected.clientId)||'')}&medicalReviewRequestId=${encodeURIComponent(selected._id||'')}`)}>Create potential preparation plan</button>}
                <div className="relative" ref={moreMenuRef}>
                  <button type="button" aria-haspopup="menu" aria-expanded={moreMenuOpen} aria-label="More actions" onClick={() => setMoreMenuOpen((open) => !open)} className="rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">⋯</button>
                  {moreMenuOpen && (
                    <div role="menu" aria-label="More actions" className="absolute right-0 top-full z-20 mt-1 w-56 rounded-md border border-gray-200 bg-white py-1 shadow-lg">
                      <button role="menuitem" type="button" onClick={() => { setCaptureMode((enabled) => !enabled); setMoreMenuOpen(false); }} className="no-print block w-full px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50">{captureMode ? 'Exit full-page mode' : 'Full-page screenshot'}</button>
                      {user?.role === 'admin' && <>
                        <div className="my-1 border-t border-gray-100" />
                        {/* PPVC-1095: there's nothing to reset once no decision has been
                            recorded, regardless of which pre-decision stage (not_sent/sent/
                            pending) the request is sitting in -- use the broad helper. */}
                        <button role="menuitem" type="button" disabled={resettingReview || (!selected.reviewDecision && isPendingMedicalReviewStatus(selected.status))} onClick={() => { void handleResetReview(); setMoreMenuOpen(false); }} className="block w-full px-3 py-2 text-left text-sm font-semibold text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50">{resettingReview ? 'Resetting...' : 'Reset review'}</button>
                      </>}
                    </div>
                  )}
                </div>
              </div>
            </div>
            {canManageAccessLinks && selected._id && (
              <div className="border-t border-gray-100 px-4 py-2 sm:px-5">{renderAdvisorAccess()}</div>
            )}
            {['admin', 'medical_staff'].includes(user?.role || '') && (
              <div className="border-t border-gray-100 px-4 py-2 sm:px-5">
                <MedicalReviewBookingLink key={selected._id} requestId={selected._id!} prefix={isMedicalRoute ? '/medical' : '/admin'} onLinked={async () => {
                  const [fresh, context] = await Promise.all([medicalReviewRequestsApi.getOne(selected._id!), medicalReviewRequestsApi.getContext(selected._id!)]);
                  setSelected(fresh.data); setReviewContext(context.data); setRequests(current => current.map(item => item._id === selected._id ? fresh.data : item));
                  setRelatedArtifacts(context.data?.artifacts?.all || []);
                }} />
              </div>
            )}
          </div>
        </>
      ) : (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-4 sm:mb-6">
          <div className="min-w-0 w-full lg:flex-1">
            <h1 className="text-xl font-semibold leading-tight text-gray-900 sm:text-2xl">Medical Review Requests</h1>
            <p className="text-sm text-gray-600">
              {isMedicalRoute ? 'Queue for review requests. Open Review to change decisions and comments.' : 'Administrative review request queue and history.'}
            </p>
            <p className="mt-1 text-xs text-gray-500 sm:text-sm">
              {pendingQueueCount} request{pendingQueueCount === 1 ? '' : 's'} awaiting review
            </p>
          </div>
          {!isMedicalRoute && (
            <button
              onClick={() => navigate('/admin/medical-review-requests/new')}
              className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
            >
              New Request
            </button>
          )}
        </div>
      )}
        {isDetailView && selected && relatedRecordsOpen && (
          <div id="mrr-related-records" className="mrr-related-bar" role="region" aria-label="Related records">
            <div className="mrr-related-bar-inner">
              <span className="mrr-related-bar-title">Related records</span>
              {relatedRecordItems.length ? relatedRecordItems.map((record) => {
                const item = record.item as any;
                const shortLabel = record.label.replace(/\s+Panel$/i, '').replace(/\s+Review$/i, '');
                return <button key={`${record.kind}-${record.id}`} type="button" className="mrr-related-record" onClick={() => record.kind === 'request' ? handleSelect(item) : navigate(`${artifactRoutePrefix}/medical-artifacts/${record.id}/edit`)} title={`${record.label}${record.date ? ` · ${formatDateTime(record.date)}` : ''}`}>
                  <MedicalDocumentTypeIcon type={record.kind === 'request' ? (record.item as MedicalReviewRequest).requestType : (record.item as MedicalArtifact).artifactType} fallbackType={record.item.documentType} />
                  <span className="mrr-related-record-text"><strong>{shortLabel}</strong><small>{record.date ? formatDateTime(record.date) : 'Date unavailable'}</small></span>
                </button>;
              }) : <span className="mrr-related-empty">No previous or related records.</span>}
            </div>
          </div>
        )}

      {isDetailView && selected && ['admin','medical_staff'].includes(user?.role || '') && <MedicalReviewAssignment key={`assignment-${selected._id}`} request={selected} role={user?.role || ''} advisors={medicalAdvisors} onSaved={r=>{setSelected(r);setRequests(current=>current.map(item=>item._id===r._id?r:item))}}/>}
      {isDetailView && selected && ['admin','medical_staff'].includes(user?.role || '') && <MedicalAdvisorHandoff key={`advisor-handoff-${selected._id}`} request={selected} contextClient={reviewContext?.client} role={user?.role || ''} advisors={medicalAdvisors} onSaved={r=>{setSelected(r);setRequests(current=>current.map(item=>item._id===r._id?r:item))}}/>}

      {!isDetailView && (
        <div className="mb-4 rounded-lg border border-gray-200 bg-white p-3">
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-5">
            <label htmlFor="review-request-type-filter" className="min-w-0 text-sm font-medium text-gray-700">
              Request type
              <select
                id="review-request-type-filter"
                value={typeFilter}
                onChange={(event) => setTypeFilter(event.target.value as MedicalReviewTypeFilter)}
                className="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {medicalReviewTypeFilters.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
            <label htmlFor="review-request-status-filter" className="min-w-0 text-sm font-medium text-gray-700">
              Status
              <select
                id="review-request-status-filter"
                value={statusFilter}
                onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
                className="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              >
                {(['all', ...medicalReviewStatuses] as const).map((status) => (
                  <option key={status} value={status}>{status === 'all' ? 'all' : getMedicalReviewStatusLabel(status)}</option>
                ))}
              </select>
            </label>
            <label className="min-w-0 text-sm font-medium text-gray-700">
              Retreat
              <Select
                id="review-request-retreat-filter"
                allowClear
                aria-label="Retreat"
                className="mt-1 w-full"
                virtual={false}
                showSearch
                filterOption={(input, option) => String(option?.searchText || option?.label || '').includes(input.toLowerCase())}
                placeholder="All retreats"
                value={retreatFilter || undefined}
                options={[{ value: '', label: 'All retreats', searchText: 'all retreats' }, ...retreatOptions]}
                onChange={(value) => setRetreatFilter(value || '')}
              />
            </label>
            <label htmlFor="review-request-search-filter" className="min-w-0 text-sm font-medium text-gray-700">
              Search
              <input
                id="review-request-search-filter"
                value={requestSearchFilter}
                onChange={(event) => setRequestSearchFilter(event.target.value)}
                placeholder="Search client, request, artifact..."
                className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </label>
            <label className="flex items-center gap-2 rounded-md border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700">
              <input
                type="checkbox"
                checked={pendingOnly}
                onChange={(event) => setPendingOnly(event.target.checked)}
                className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
              />
              Pending only
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setTypeFilter('all');
                  setStatusFilter('all');
                  setPendingOnly(false);
                  setRetreatFilter('');
                  setRequestSearchFilter('');
                }}
                className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Clear filters
              </button>
            </div>
          </div>
          <div className="mt-2 text-xs text-gray-500">
            Showing {filteredRequests.length} of {requests.length} review request{requests.length === 1 ? '' : 's'}
          </div>
        </div>
      )}

      <div className={isDetailView ? 'grid min-w-0 grid-cols-1 gap-6' : 'grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]'}>
        {!isDetailView && (
          <div className="rounded-lg border border-gray-200 bg-white">
            <div className="border-b border-gray-200 px-4 py-3 text-sm font-semibold text-gray-900">Queue</div>
            <div className="max-h-[70vh] overflow-auto">
              {filteredRequests.length === 0 ? (
                <div className="p-6 text-sm text-gray-500">No review requests found.</div>
              ) : (
                filteredRequests.map((request) => (
                  <button
                    key={request._id}
                    onClick={() => handleSelect(request)}
                    className={`block w-full border-b border-gray-100 px-4 py-3 text-left hover:bg-gray-50 ${selected?._id === request._id ? 'bg-blue-50' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-gray-900">
                          #{request.display_id || '—'}{' '}
                          {(() => {
                            const client = typeof request.clientId === 'object' ? request.clientId : undefined;
                            const clientId = getId(request.clientId);
                            const clientName = client ? `${client.firstName || ''} ${client.lastName || ''}`.trim() || client.email : 'Client';
                            const href = clientId ? `${isMedicalRoute ? '/medical/client' : '/admin/clients'}/${clientId}` : undefined;
                            return href
                              ? <a href={href} onClick={(event) => event.stopPropagation()} className="text-blue-700 underline decoration-blue-200 underline-offset-2 hover:text-blue-900">{clientName} {client?.display_id ? `(#${client.display_id})` : ''}</a>
                              : <span>{clientName}</span>;
                          })()}
                        </div>
                        <div className="text-xs text-gray-500">
                          {formatCompactDocumentMeta(request) || getRequestTypeLabel(request.requestType)} • Attempt {request.attemptNumber || 1} • {request.source || 'Provider Plus CRM'}
                        </div>
                      </div>
                      <Badge colorClassName={reviewStatusStyle[request.status] || 'bg-gray-100 text-gray-700'}>{request.status}</Badge>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        <div className={isDetailView ? 'min-w-0 bg-white sm:rounded-lg sm:border sm:border-gray-200 sm:p-4' : 'rounded-lg border border-gray-200 bg-white p-4'}>
          {!selected ? (
            <div className="p-4 text-sm text-gray-500">Select a request to review it.</div>
          ) : (
            <>
            {!isReadOnlyView && user?.role === 'admin' && <section className="mb-4 rounded border border-gray-200 p-3 text-sm">
              <p>Recorded under your signed-in account: {user?.email}</p>
              <label className="mt-2 flex items-center gap-2"><input type="checkbox" checked={onBehalfOfAdvisor} onChange={event => setOnBehalfOfAdvisor(event.target.checked)} /> Record on behalf of the assigned advisor{selected.assignedTo ? ` (${selected.assignedTo})` : ''}</label>
              {onBehalfOfAdvisor && <label className="mt-2 block">Reason for delegated approval<textarea value={delegationReason} onChange={event => setDelegationReason(event.target.value)} maxLength={1000} className="mt-1 block w-full rounded border p-2" required /></label>}
              {validationError && <p role="alert" className="mt-2 text-red-700">{validationError}</p>}
            </section>}
              {(user?.role === 'admin' || user?.role === 'medical_staff') && (
                <section className="mb-3 rounded-md border border-purple-200 bg-purple-50 p-3">
                  <p className="mb-2 text-sm text-gray-600">Record a review handled via WhatsApp.</p>
                  {validationError && <p role="alert" className="mb-2 text-sm text-red-700">{validationError}</p>}
                  <label className="flex items-center gap-2 text-sm font-semibold text-gray-900"><input type="checkbox" checked={reviewChannel === 'whatsapp'} onChange={(event) => setReviewChannel(event.target.checked ? 'whatsapp' : 'internal')} /> Handle this review via WhatsApp</label>
                  {reviewChannel === 'whatsapp' && <WhatsappDownloadNames key={selected._id} names={reviewContext?.whatsappDownloadNames} />}
                  {reviewChannel === 'whatsapp' && <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <label className="text-sm">Medical advisor<select value={whatsappAdvisorUserId} onChange={(event) => setWhatsappAdvisorUserId(event.target.value)} className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2"><option value="">Select advisor</option>{medicalAdvisors.map((advisor) => <option key={advisor._id} value={advisor._id}>{[advisor.firstName, advisor.lastName].filter(Boolean).join(' ') || advisor.email}</option>)}</select></label>
                    <label className="text-sm">Date sent<input type="date" value={whatsappSentAt} onChange={(event) => setWhatsappSentAt(event.target.value)} className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2" /></label>
                    <label className="text-sm">WhatsApp status<select value={whatsappStatus} onChange={(event) => setWhatsappStatus(event.target.value as any)} className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2"><option value="awaiting_response">Sent — waiting for answer</option><option value="responded">Advisor answered</option></select></label>
                    {whatsappStatus === 'responded' && <><label className="text-sm">Date approved/answered<input type="date" value={whatsappRespondedAt} onChange={(event) => setWhatsappRespondedAt(event.target.value)} className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2" /></label><label className="text-sm">Advisor result<select value={whatsappDecision} onChange={(event) => setWhatsappDecision(event.target.value)} className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2"><option value="">Select result</option><option value="OK">OK</option><option value="caution">Caution</option><option value="more_info_needed">More information needed</option><option value="NOT OK">Declined</option><option value="WONT_DO">Won’t do</option></select></label><label className="text-sm sm:col-span-2">Notes<textarea value={whatsappNotes} onChange={(event) => setWhatsappNotes(event.target.value)} rows={2} className="mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2" placeholder="What the advisor said over WhatsApp (optional)" /></label></>}
                    <button type="button" onClick={() => handleSaveReview()} disabled={savingReview} className="w-fit rounded-md bg-purple-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{savingReview ? 'Saving...' : 'Save WhatsApp status'}</button>
                  </div>}
                </section>
              )}
            <MedicalReviewAuditTrail request={selected} />
            {isDetailView && (
              <div className="space-y-3 sm:hidden">
                <section className="mrr-mobile-artifact-section overflow-hidden">
                  <div className="mrr-mobile-artifact-strip p-2">
                    {linkedArtifacts.length === 0 ? (
                      <div className="p-3 text-sm text-gray-500">No linked document is available.</div>
                    ) : linkedArtifacts.map((artifact) => (
                      <div key={artifact._id} className="mrr-mobile-artifact-slide min-w-0 space-y-2">
                        <div className="flex items-center gap-2 px-1 text-base font-bold text-blue-900">
                          <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-100 text-blue-700"><FileText size={19} /></span>
                          <span className="sr-only">{getArtifactTypeLabel(artifact.artifactType)}</span>
                        </div>
                        {artifact.textContent && (
                          <div className="whitespace-pre-wrap rounded-md bg-gray-50 p-2 text-xs text-gray-700">{artifact.textContent}</div>
                        )}
                        {artifact.files?.length ? artifact.files.map((file, index) => (
                          <div key={`${file.fileName || file.s3Key || index}`} className="min-w-0 overflow-hidden rounded-md border border-gray-200">
                            <ArtifactDocumentPreview
                              artifact={artifact}
                              file={file}
                              index={index}
                              frame={false}
                              targetLanguage={reviewerLanguage}
                              isGenerating={Boolean(artifact._id && artifactTranslationStatus[artifact._id] === 'generating')}
                              onRetry={() => retryArtifactTranslation(artifact)}
                            />
                          </div>
                        )) : (
                          <div className="rounded-md bg-gray-50 p-2 text-xs text-gray-500">No uploaded picture or PDF.</div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>

                <section
                  ref={reviewDecisionSectionRef}
                  className={`mrr-mobile-review-section ${
                    isMissingOverallDecision || isMissingMedicalStaffNotes ? 'border-red-300' : 'border-gray-200'
                  }`}
                >
                  <div className="mb-2 text-sm font-semibold text-gray-900">Review</div>
                  {isReadOnlyView ? (
                    <div className="rounded-md bg-gray-50 p-3 text-sm">
                      <div className="font-semibold text-gray-900">{formatMedicalReviewDecisionLabel(selected.reviewDecision)}</div>
                      <div className="mt-2 whitespace-pre-wrap text-gray-600">{selected.medicalStaffNotes || selected.overallNotes || displayWhatsappReviewNotes(selected) || 'No medical staff notes.'}</div>
                    </div>
                  ) : (
                    <>
                      <textarea
                        id="mobile-medical-staff-notes"
                        value={medicalStaffNotes}
                        onChange={(event) => {
                          setMedicalStaffNotes(event.target.value);
                          if (validationError && event.target.value.trim().length >= 2) setValidationError('');
                        }}
                        rows={4}
                        minLength={2}
                        className={`w-full rounded-md border px-3 py-2 text-base ${
                          isMissingMedicalStaffNotes ? 'border-red-400 ring-2 ring-red-100' : 'border-gray-300'
                        }`}
                        placeholder="Review notes and recommendations"
                      />
                      <div className="mrr-decision-buttons mt-2">
                        {decisionOptions.map((option) => (
                          <button
                            key={option}
                            type="button"
                            onClick={() => {
                              setReviewDecision(option);
                              if (option === 'OK') setMedicalStaffNotes('OK');
                              else if (option === 'caution') {
                                setMedicalStaffNotes('');
                                window.setTimeout(() => document.getElementById('mobile-medical-staff-notes')?.focus(), 0);
                              }
                              if (validationError && medicalStaffNotes.trim().length >= 2) setValidationError('');
                            }}
                            className={getDecisionButtonClass(option, reviewDecision === option, 'sm')}
                          >
                            {React.createElement(decisionIcons[option] || CircleHelp, { size: 17, strokeWidth: 2.2 })}
                            <span>{decisionLabels[option]}</span>
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => { setReviewDecision(''); setMedicalStaffNotes(''); setValidationError(''); }}
                          className="mrr-clear-decision-button"
                          aria-label="Clear decision"
                          title="Clear decision"
                        >
                          <RotateCcw size={17} strokeWidth={2.2} />
                          <span>Clear</span>
                        </button>
                      </div>
                      {reviewDecision === 'WONT_DO' && (
                        <div className="mt-3 rounded-lg border border-gray-300 bg-gray-50 p-3">
                          <label htmlFor="mobile-wont-do-reason" className="block text-sm font-semibold text-gray-900">Why won’t we do this?</label>
                          <select id="mobile-wont-do-reason" value={wontDoReason} onChange={(e) => setWontDoReason(e.target.value as any)} className="mt-2 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm">
                            <option value="">Select a reason</option><option value="duplicate">Duplicate request</option><option value="not_relevant">Not relevant</option><option value="mistake">Created by mistake</option><option value="no_longer_needed">No longer needed</option><option value="test_request">Test/demo request</option><option value="other">Other (explain below)</option>
                          </select>
                          {wontDoReason === 'other' && <textarea value={wontDoNote} onChange={(e) => setWontDoNote(e.target.value)} rows={2} className="mt-2 w-full rounded-md border border-gray-300 px-3 py-2 text-sm" placeholder="Explain why this will not be done" />}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSaveReview()}
                        disabled={savingReview || !reviewDecision || (reviewDecision !== 'WONT_DO' && medicalStaffNotes.trim().length < 2) || (reviewDecision === 'WONT_DO' && !wontDoReason)}
                        className="mt-2 w-full rounded-md bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {savingReview ? 'Saving...' : 'Save review'}
                      </button>
                    </>
                  )}
                </section>

                {aiAssessmentPanel}
                {clientVisibleAdminNotePanel}

                <details id="mobile-additional-info" className="mrr-mobile-additional-info">
                  <summary className="cursor-pointer py-3 text-sm font-semibold text-gray-900">Additional information</summary>
                  <div className="space-y-3 py-3 text-sm">
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div><span className="text-gray-500">Status</span><div className="font-semibold text-gray-900">{selected.status}</div></div>
                      <div><span className="text-gray-500">Created</span><div className="font-semibold text-gray-900">{formatDateTime(selected.createdAt || selected.requestedAt)}</div></div>
                      <div><span className="text-gray-500">Attempt</span><div className="font-semibold text-gray-900">{selected.attemptNumber || 1}</div></div>
                      <div><span className="text-gray-500">Request</span><div className="font-semibold text-gray-900">MRR #{selected.display_id || '—'}</div></div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {profileHref && (
                        <button type="button" onClick={() => navigate(profileHref)} className="rounded-md border border-gray-300 px-3 py-2 text-xs font-semibold text-gray-700">
                          Full medical profile
                        </button>
                      )}
                      {originalArtifactIds.map((artifactId, index) => (
                        <button key={artifactId} type="button" onClick={() => navigate(`${artifactRoutePrefix}/medical-artifacts/${artifactId}/edit`)} className="rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700">
                          {originalArtifactIds.length > 1 ? `Original artifact ${index + 1}` : 'Original artifact'}
                        </button>
                      ))}
                    </div>
                    {contextScreenings.length > 0 && (
                      <details className="rounded-md border border-gray-200">
                        <summary className="cursor-pointer px-3 py-2 font-semibold text-gray-900">Screening</summary>
                        <div className="border-t border-gray-200 p-3">{renderReadOnlyScreening(contextScreenings[0])}</div>
                      </details>
                    )}
                    {history.length > 0 && (
                      <details className="rounded-md border border-gray-200">
                        <summary className="cursor-pointer px-3 py-2 font-semibold text-gray-900">Previous MRRs ({history.length})</summary>
                        <div className="space-y-2 border-t border-gray-200 p-2">
                          {history.map((item) => renderRelatedRequestCard(item, 'Previous review'))}
                        </div>
                      </details>
                    )}
                    {associatedRequests.length > 0 && (
                      <details className="rounded-md border border-gray-200">
                        <summary className="cursor-pointer px-3 py-2 font-semibold text-gray-900">Associated reviews ({associatedRequests.length})</summary>
                        <div className="space-y-2 border-t border-gray-200 p-2">
                          {associatedRequests.map((item) => renderRelatedRequestCard(item, 'Associated review'))}
                        </div>
                      </details>
                    )}
                  </div>
                </details>
              </div>
            )}
            {isDetailView && (
              <section className="mrr-desktop-canvas hidden sm:block">
                <div className="mrr-canvas-reviewing">Reviewing — Attempt {selected.attemptNumber || 1}</div>
                <div className="mrr-canvas-body">
                  <div className="mrr-canvas-preview">
                    {linkedArtifacts[0]?.files?.[0] ? (
                      <ArtifactDocumentPreview
                        artifact={linkedArtifacts[0]}
                        file={linkedArtifacts[0].files[0]}
                        index={0}
                        frame={false}
                        targetLanguage={reviewerLanguage}
                        isGenerating={Boolean(linkedArtifacts[0]._id && artifactTranslationStatus[linkedArtifacts[0]._id as string] === 'generating')}
                        onRetry={() => retryArtifactTranslation(linkedArtifacts[0])}
                      />
                    ) : linkedArtifacts[0]?.textContent ? <div className="whitespace-pre-wrap p-6 text-sm text-gray-700">{linkedArtifacts[0].textContent}</div> : <div className="mrr-canvas-placeholder">No uploaded document available</div>}
                  </div>
                  <div className="mrr-canvas-thumbnails">{linkedArtifacts.flatMap((artifact) => (artifact.files || []).map((file, index) => <button key={`${artifact._id}-${index}`} type="button" className="mrr-canvas-thumb" onClick={() => document.getElementById(`mrr-artifact-${artifact._id}-${index}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>PG {index + 1}</button>))}</div>
                </div>
                <div ref={reviewDecisionSectionRef} className="mrr-canvas-actions">
                  {isReadOnlyView ? <div className="rounded-md bg-gray-50 p-3 text-sm"><strong>{formatMedicalReviewDecisionLabel(selected.reviewDecision)}</strong><p className="mt-1 whitespace-pre-wrap text-gray-600">{selected.medicalStaffNotes || selected.overallNotes || displayWhatsappReviewNotes(selected) || 'No notes saved.'}</p></div> : <>
                    <textarea id="desktop-medical-staff-notes" value={medicalStaffNotes} onChange={(event) => setMedicalStaffNotes(event.target.value)} rows={3} className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm" placeholder={reviewDecision === 'caution' ? 'Explain the caution and recommended follow-up (required)' : 'Add your review notes here...'} />
                    <div className="mrr-decision-buttons">{decisionOptions.map((option) => <button key={option} type="button" onClick={() => { setReviewDecision(option); if (option === 'OK') setMedicalStaffNotes('OK'); else if (option === 'caution') { setMedicalStaffNotes(''); window.setTimeout(() => document.getElementById('desktop-medical-staff-notes')?.focus(), 0); } }} className={getDecisionButtonClass(option, reviewDecision === option, 'sm')}>{decisionLabels[option]}</button>)}</div>
                    {reviewDecision === 'WONT_DO' && (
                      <div className="mt-3 rounded-lg border border-gray-300 bg-gray-50 p-3">
                        <label htmlFor="desktop-canvas-wont-do-reason" className="block text-sm font-semibold text-gray-900">Why won’t we do this?</label>
                        <select id="desktop-canvas-wont-do-reason" value={wontDoReason} onChange={(e) => setWontDoReason(e.target.value as any)} className="mt-2 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm">
                          <option value="">Select a reason</option><option value="duplicate">Duplicate request</option><option value="not_relevant">Not relevant</option><option value="mistake">Created by mistake</option><option value="no_longer_needed">No longer needed</option><option value="test_request">Test/demo request</option><option value="other">Other (explain below)</option>
                        </select>
                        {wontDoReason === 'other' && <textarea value={wontDoNote} onChange={(e) => setWontDoNote(e.target.value)} rows={2} className="mt-2 w-full rounded-md border border-gray-300 px-3 py-2 text-sm" placeholder="Explain why this will not be done" />}
                      </div>
                    )}
                    <button type="button" onClick={() => handleSaveReview()} disabled={savingReview || !reviewDecision || (reviewDecision !== 'WONT_DO' && medicalStaffNotes.trim().length < 2) || (reviewDecision === 'WONT_DO' && !wontDoReason)} className="w-fit rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{savingReview ? 'Saving...' : 'Save review'}</button>
                  </>}
                </div>
                {aiAssessmentPanel}
                {clientVisibleAdminNotePanel}
              </section>
            )}
            {isDetailView && linkedArtifacts.some((artifact) => artifact.files?.length) && (
              <details className="no-print rounded-md border border-gray-200 bg-white p-3" aria-label="Download review documents">
                <summary className="cursor-pointer text-sm font-semibold text-blue-800">Download review documents</summary>
                <div className="mt-2 space-y-2">{linkedArtifacts.flatMap((artifact) => (artifact.files || []).map((file, index) => (
                  <div key={`${artifact._id}-${index}`} className="flex items-center justify-between gap-3 text-xs">
                    <span className="min-w-0 truncate">{getArtifactTypeLabel(artifact.artifactType)} — {file.fileName || `File ${index + 1}`}</span>
                    <MedicalReviewFileDownload artifactId={artifact._id} fileKey={file.s3Key || file.filePath || ''}/>
                  </div>
                )))}</div>
              </details>
            )}
            <div className={`${isDetailView ? 'hidden mrr-desktop-legacy' : ''} space-y-4 sm:space-y-5`}>
              {!isDetailView && (
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">#{selected.display_id || '—'} Review Request</h2>
                  <div className="text-sm text-gray-600">
                    {selectedClientName}
                    <span className="ml-2">Gender: {selectedClientGender}</span>
                  </div>
                  <div className="mt-1 text-sm font-medium text-gray-900">{formatCompactDocumentMeta(selected) || getRequestTypeLabel(selected.requestType)}</div>
                  <div className="mt-1 text-xs text-gray-500">
                    {selected.createdAt
                      ? `Created ${formatDateTime(selected.createdAt)}`
                      : selected.requestedAt
                        ? `Created ${formatDateTime(selected.requestedAt)}`
                        : 'No created date'}
                  </div>
                </div>
                <Badge colorClassName={reviewStatusStyle[selected.status] || 'bg-gray-100 text-gray-700'}>{selected.status}</Badge>
              </div>
              )}

              {!isDetailView && (
                <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-md border border-gray-200 p-3">
                  <div className="text-xs uppercase tracking-wide text-gray-500">Client Context</div>
                  {profileHref ? (
                    <button type="button" onClick={() => navigate(profileHref)} className="mt-1 text-sm font-semibold text-blue-700 hover:text-blue-900">
                      Open full medical profile
                    </button>
                  ) : (
                    <div className="mt-1 text-sm text-gray-900">No client profile link</div>
                  )}
                </div>
                <div className="rounded-md border border-gray-200 p-3">
                  <div className="text-xs uppercase tracking-wide text-gray-500">Attempt</div>
                  <div className="mt-1 text-sm text-gray-900">{selected.attemptNumber || 1}</div>
                </div>
                </div>
              )}

              {selected && history.length > 0 && (
                <div className="space-y-3">
                  <details className="rounded-md border border-gray-200 bg-white" open={false}>
                    <summary className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm font-semibold text-gray-900">
                      <span>Previous MRRs ({history.length})</span>
                      <span className="text-xs font-medium text-gray-500">Client history</span>
                    </summary>
                    <div className="border-t border-gray-200 p-3">
                      <div className="overflow-hidden rounded-md border border-gray-200">
                        <table className="min-w-full divide-y divide-gray-200 text-sm">
                          <thead className="bg-gray-50 text-left text-xs uppercase tracking-wide text-gray-500">
                            <tr>
                              <th className="px-3 py-2">Request</th>
                              <th className="px-3 py-2">Document</th>
                              <th className="px-3 py-2">Created</th>
                              <th className="px-3 py-2">Decision</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-200 bg-white">
                            {history
                              .slice()
                              .sort((a, b) => {
                                const at = new Date(a.createdAt || a.requestedAt || 0).getTime();
                                const bt = new Date(b.createdAt || b.requestedAt || 0).getTime();
                                return bt - at;
                              })
                              .map((item) => (
                                <tr key={item._id} className="align-top">
                                  <td className="px-3 py-2 font-medium text-gray-900">#{item.display_id || '—'}</td>
                                  <td className="px-3 py-2 text-gray-700">{formatCompactDocumentMeta(item) || getRequestTypeLabel(item.requestType)}</td>
                                  <td className="px-3 py-2 text-gray-600">{formatDateTime(item.createdAt || item.requestedAt)}</td>
                                  <td className="px-3 py-2 text-gray-700">{formatMedicalReviewDecisionLabel(item.reviewDecision)}</td>
                                </tr>
                              ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </details>
                </div>
              )}

              {selected && associatedRequests.length > 0 && (
                <div className="rounded-md border border-gray-200 bg-white p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-gray-900">Associated Medical Reviews ({associatedRequests.length})</div>
                      <div className="text-xs text-gray-500">All other medical review links for this client.</div>
                    </div>
                    <div className="text-xs text-gray-500">Tap any review to switch context.</div>
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                    {associatedRequests.map((item) => (
                      renderRelatedRequestCard(item, 'Associated review')
                    ))}
                  </div>
                </div>
              )}

              {selected && (reviewTimeline.previousRequests.length > 0 || reviewTimeline.followingRequests.length > 0) && (
                <div className="space-y-3">
                  {reviewTimeline.previousRequests.length > 0 && (
                    <details className="rounded-md border border-gray-200 bg-white" open={false}>
                      <summary className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm font-semibold text-gray-900">
                        <span>Previous Medical Reviews ({reviewTimeline.previousRequests.length})</span>
                        <span className="text-xs font-medium text-gray-500">View history</span>
                      </summary>
                      <div className="border-t border-gray-200 p-3 space-y-2">
                        {reviewTimeline.previousRequests.map((item) => renderRelatedRequestCard(item, 'Previous review'))}
                      </div>
                    </details>
                  )}
                  {reviewTimeline.followingRequests.length > 0 && (
                    <details className="rounded-md border border-gray-200 bg-white" open={false}>
                      <summary className="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm font-semibold text-gray-900">
                        <span>Following Requests ({reviewTimeline.followingRequests.length})</span>
                        <span className="text-xs font-medium text-gray-500">View next items</span>
                      </summary>
                      <div className="border-t border-gray-200 p-3 space-y-2">
                        {reviewTimeline.followingRequests.map((item) => renderRelatedRequestCard(item, 'Following request'))}
                      </div>
                    </details>
                  )}
                </div>
              )}

              {!isDetailView && renderAdvisorAccess()}

              {isDetailView && renderMedicalSummary()}

              <div className={isDetailView ? 'space-y-2' : 'rounded-md border border-gray-200 bg-gray-50 p-3'}>
                {!isDetailView && (
                  <div className="mb-3">
                    <div className="text-sm font-semibold text-gray-900">Client medical context</div>
                    <div className="text-xs text-gray-500">Screening, booking medical requirements, medications, and questionnaire information available for this client.</div>
                  </div>
                )}
                <div className="space-y-2">
                  <details className="rounded-md border border-gray-200 bg-white p-3" open>
                    <summary className="cursor-pointer text-sm font-semibold text-gray-900">
                      Screening
                    </summary>
                    <div className="mt-3 space-y-3">
                      {reviewContext?.client && (
                        <div className="rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-700">
                          <span className="font-semibold text-gray-900">Client:</span>{' '}
                          {reviewContext.client.firstName} {reviewContext.client.lastName}
                          {reviewContext.client.display_id ? ` #${reviewContext.client.display_id}` : ''}
                        </div>
                      )}
                      {contextScreenings.length
                        ? contextScreenings.slice(0, 1).map((screening) => renderReadOnlyScreening(screening))
                        : <div className="text-sm text-gray-500">No screening record found.</div>}
                    </div>
                  </details>

                  {!isDetailView && (
                  <>
                  <details className="rounded-md border border-gray-200 bg-white p-3" open>
                    <summary className="cursor-pointer text-sm font-semibold text-gray-900">
                      Entry EKG • {contextSummary((reviewContext?.artifacts?.entryEkg?.length || 0) + (reviewContext?.medicalRecords?.filter((record) => record.ekgFileName || record.ekgStatus !== 'pending').length || 0))}
                    </summary>
                    <div className="mt-3 space-y-3">
                      {renderArtifactList(reviewContext?.artifacts?.entryEkg || [], 'No EKG artifacts found.')}
                      {reviewContext?.medicalRecords?.filter((record) => record.ekgFileName || record.ekgStatus !== 'pending').map((record) => (
                        <div key={`ekg-${record._id}`} className="rounded-md border border-gray-200 bg-white p-3 text-sm">
                          <div className="font-semibold text-gray-900">Legacy EKG record • {record.ekgStatus || 'pending'}</div>
                          <div className="text-xs text-gray-500">Received {formatDateTime(record.ekgReceivedDate)} • {record.ekgFileName || 'No file name'}</div>
                          {record.ekgAdvisorNotes && <div className="mt-2 text-gray-700">Notes: {record.ekgAdvisorNotes}</div>}
                        </div>
                      ))}
                    </div>
                  </details>

                  <details className="rounded-md border border-gray-200 bg-white p-3" open>
                    <summary className="cursor-pointer text-sm font-semibold text-gray-900">
                      Entry Liver Panel • {contextSummary((reviewContext?.artifacts?.entryLiver?.length || 0) + (reviewContext?.medicalRecords?.filter((record) => record.liverPanelFileName || record.liverPanelStatus !== 'pending').length || 0))}
                    </summary>
                    <div className="mt-3 space-y-3">
                      {renderArtifactList(reviewContext?.artifacts?.entryLiver || [], 'No liver panel artifacts found.')}
                      {reviewContext?.medicalRecords?.filter((record) => record.liverPanelFileName || record.liverPanelStatus !== 'pending').map((record) => (
                        <div key={`liver-${record._id}`} className="rounded-md border border-gray-200 bg-white p-3 text-sm">
                          <div className="font-semibold text-gray-900">Legacy liver panel record • {record.liverPanelStatus || 'pending'}</div>
                          <div className="text-xs text-gray-500">Received {formatDateTime(record.liverPanelReceivedDate)} • {record.liverPanelFileName || 'No file name'}</div>
                          {record.liverPanelAdvisorNotes && <div className="mt-2 text-gray-700">Notes: {record.liverPanelAdvisorNotes}</div>}
                        </div>
                      ))}
                    </div>
                  </details>

                  <details className="rounded-md border border-gray-200 bg-white p-3">
                    <summary className="cursor-pointer text-sm font-semibold text-gray-900">
                      Medications • {contextSummary((reviewContext?.medications?.length || 0) + (reviewContext?.artifacts?.medications?.length || 0))}
                    </summary>
                    <div className="mt-3 space-y-3">
                      {renderArtifactList(reviewContext?.artifacts?.medications || [], 'No medication artifacts found.')}
                      {reviewContext?.medications?.length ? reviewContext.medications.map((medication) => (
                        <div key={medication._id} className="rounded-md border border-gray-200 bg-white p-3 text-sm">
                          <div className="font-semibold text-gray-900">Medication record #{medication.display_id || '—'}</div>
                          <div className="text-xs text-gray-500">Collected {formatDateTime(medication.date_collected)}</div>
                          {medication.admin_notes && <div className="mt-2 text-gray-700">Admin notes: {medication.admin_notes}</div>}
                          {medication.medstaff_review_notes && <div className="mt-2 text-gray-700">Medical review: {medication.medstaff_review_notes}</div>}
                          {medication.pdf_file && <a href={getMedicationPdfUrl(medication.pdf_file)} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs font-semibold text-blue-700">Open PDF</a>}
                        </div>
                      )) : <div className="text-sm text-gray-500">No structured medication records found.</div>}
                    </div>
                  </details>

                  <details className="rounded-md border border-gray-200 bg-white p-3">
                    <summary className="cursor-pointer text-sm font-semibold text-gray-900">
                      Questionnaire • {contextSummary(reviewContext?.artifacts?.questionnaire?.length || 0)}
                    </summary>
                    <div className="mt-3">
                      {renderArtifactList(reviewContext?.artifacts?.questionnaire || [], 'No questionnaire artifact found.')}
                    </div>
                  </details>
                  </>
                  )}
                </div>
              </div>

              {renderPreCeremonyMatrix()}

              {!isPreCeremonyReview && (
              <div className={isDetailView ? 'rounded-md border border-gray-200 p-3' : 'rounded-md border border-gray-200 p-3'}>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-gray-900">Files for review</div>
                    {!isDetailView && (
                      <div className="text-xs text-gray-500">These are the stored files included in this medical review request.</div>
                    )}
                  </div>
                  {profileHref && (
                    <button type="button" onClick={() => navigate(profileHref)} className="rounded-md border border-gray-300 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50">
                      Full Profile
                    </button>
                  )}
                </div>
                <div className={`mt-3 space-y-2 ${isDetailView ? '' : 'max-h-72 overflow-auto'}`}>
                  {linkedArtifacts.length === 0 ? (
                    <div className="text-sm text-gray-500">No linked files are available for this request.</div>
                  ) : (
                    linkedArtifacts.map((artifact) => {
                      const client = typeof artifact.clientId === 'string' ? undefined : artifact.clientId as Client;
                      return (
                        <div key={artifact._id} className="rounded-md border border-blue-300 bg-blue-50 p-3 text-sm">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="font-semibold text-gray-900">
                                #{artifact.display_id || '—'} {getArtifactTypeLabel(artifact.artifactType)}: {artifact.title}
                              </div>
                              <div className="text-xs text-gray-500">
                                {client ? `${client.firstName} ${client.lastName}` : 'Client record'} • {artifact.receivedAt ? new Date(artifact.receivedAt).toLocaleString() : 'No received date'}
                              </div>
                              {formatArtifactDocumentMeta(artifact) && (
                                <div className="mt-1 text-xs font-medium text-blue-700">{formatArtifactDocumentMeta(artifact)}</div>
                              )}
                            </div>
                            <span className="rounded-full bg-blue-100 px-2 py-1 text-xs font-semibold text-blue-800">This request</span>
                          </div>
                          {artifact.textContent && <div className="mt-2 whitespace-pre-wrap text-gray-700">{artifact.textContent}</div>}
                          {artifact.notes && <div className="mt-2 text-xs text-gray-600">Notes: {artifact.notes}</div>}
                          {!!artifact.files?.length && (
                            <div className="mt-2 space-y-3">
                              {artifact.files.map((file, index) => {
                                const fileReview = getFileReview(artifact, file);
                                return (
                                  <div key={`${file.fileName || file.s3Key || index}`} className="space-y-3">
                                    <ArtifactDocumentPreview
                              artifact={artifact}
                              file={file}
                              index={index}
                              frame={false}
                              targetLanguage={reviewerLanguage}
                              isGenerating={Boolean(artifact._id && artifactTranslationStatus[artifact._id] === 'generating')}
                              onRetry={() => retryArtifactTranslation(artifact)}
                            />
                                    {isReadOnlyView ? (
                                      <div className="rounded-md border border-gray-200 bg-gray-50 p-3 text-sm">
                                        <div className="font-medium text-gray-900">File decision: {fileReview.decision || 'Not reviewed'}</div>
                                        <div className="mt-1 whitespace-pre-wrap text-gray-600">{fileReview.notes || 'No file notes.'}</div>
                                      </div>
                                    ) : (
                                      <div className="grid gap-3">
                                        <div className="flex flex-wrap gap-2">
                                          {decisionOptions.map((option) => (
                                            <button
                                              key={option}
                                              type="button"
                                              onClick={() => option !== 'WONT_DO' && updateFileReview(artifact, file, { decision: option })}
                                              className={`rounded-full px-3 py-1 text-xs font-semibold ${fileReview.decision === option ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                                            >
                                              {decisionLabels[option]}
                                            </button>
                                          ))}
                                        </div>
                                        <textarea
                                          value={fileReview.notes || ''}
                                          onChange={(event) => updateFileReview(artifact, file, { notes: event.target.value })}
                                          rows={2}
                                          className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                                          placeholder="Optional comment on this file"
                                        />
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                          {!artifact.files?.length && (
                            <div className="mt-2 text-xs text-gray-500">This linked artifact has no uploaded files.</div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
              )}

              {!isDetailView && (
                <div className="rounded-md border border-gray-200 p-3">
                <div className="text-sm font-semibold text-gray-900">Other client medical artifacts</div>
                <div className="mt-3 max-h-44 space-y-2 overflow-auto">
                  {relatedArtifacts.filter((artifact) => !artifact._id || !selectedArtifactIds.has(artifact._id)).length === 0 ? (
                    <div className="text-sm text-gray-500">No additional stored artifacts found for this client.</div>
                  ) : (
                    relatedArtifacts.filter((artifact) => !artifact._id || !selectedArtifactIds.has(artifact._id)).map((artifact) => (
                      <div key={artifact._id} className="rounded-md border border-gray-200 p-3 text-sm">
                        <div className="font-semibold text-gray-900">#{artifact.display_id || '—'} {getArtifactTypeLabel(artifact.artifactType)}: {artifact.title}</div>
                        <div className="text-xs text-gray-500">{[formatArtifactDocumentMeta(artifact), `${artifact.files?.length || 0} file(s)`].filter(Boolean).join(' • ')}</div>
                      </div>
                    ))
                  )}
                </div>
                </div>
              )}

              {!isDetailView && selected.sourceSnapshot && (
                <div className="rounded-md border border-gray-200 p-3">
                  <div className="text-sm font-semibold text-gray-900">Source snapshot</div>
                  <pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap text-xs text-gray-600">{JSON.stringify(selected.sourceSnapshot, null, 2)}</pre>
                </div>
              )}

              <div
                ref={reviewDecisionSectionRef}
                className={`rounded-md border p-3 ${
                  isMissingOverallDecision || isMissingMedicalStaffNotes
                    ? 'border-red-300 bg-red-50/40'
                    : 'border-gray-200'
                }`}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-gray-900">Review decision</div>
                  {!isReadOnlyView && <div className="text-xs font-medium text-red-700">Overall decision and notes are required. File-level review is optional.</div>}
                </div>
                {isReadOnlyView ? (
                  <div className="rounded-md bg-gray-50 p-3 text-sm">
                    <div className="font-semibold text-gray-900">{formatMedicalReviewDecisionLabel(selected.reviewDecision)}</div>
                    <div className="mt-2 whitespace-pre-wrap text-gray-600">{selected.medicalStaffNotes || selected.overallNotes || displayWhatsappReviewNotes(selected) || 'No medical staff notes.'}</div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {decisionOptions.map((option) => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => {
                            setReviewDecision(option);
                            if (validationError && medicalStaffNotes.trim().length >= 2) setValidationError('');
                          }}
                          className={getDecisionButtonClass(option, reviewDecision === option, 'lg')}
                        >
                          {option === 'OK' ? (
                            <ThumbsUp className="mx-auto mb-1 h-4 w-4" />
                          ) : option === 'NOT OK' ? (
                            <ThumbsDown className="mx-auto mb-1 h-4 w-4" />
                          ) : (
                            <AlertTriangle className="mx-auto mb-1 h-4 w-4" />
                          )}
                          {decisionLabels[option]}
                        </button>
                      ))}
                    </div>
                    {reviewDecision === 'WONT_DO' && (
                      <div className="mt-3 rounded-lg border border-gray-300 bg-gray-50 p-3">
                        <label htmlFor="wont-do-reason" className="block text-sm font-semibold text-gray-900">Why won’t we do this?</label>
                        <select id="wont-do-reason" value={wontDoReason} onChange={(e) => setWontDoReason(e.target.value as any)} className="mt-2 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm">
                          <option value="">Select a reason</option><option value="duplicate">Duplicate request</option><option value="not_relevant">Not relevant</option><option value="mistake">Created by mistake</option><option value="no_longer_needed">No longer needed</option><option value="test_request">Test/demo request</option><option value="other">Other (explain below)</option>
                        </select>
                        {wontDoReason === 'other' && <textarea value={wontDoNote} onChange={(e) => setWontDoNote(e.target.value)} rows={2} className="mt-2 w-full rounded-md border border-gray-300 px-3 py-2 text-sm" placeholder="Explain why this will not be done" />}
                      </div>
                    )}
                    {isMissingOverallDecision && (
                      <div className="mt-2 text-xs font-medium text-red-700">Pick one decision before saving.</div>
                    )}
                    {reviewDecision && (
                      <div className="mt-4 rounded-lg border border-gray-200 bg-gray-50 p-3">
                        <label htmlFor="medical-staff-notes" className="block text-sm font-semibold text-gray-900">
                          Note for {decisionLabels[reviewDecision]} <span className="text-red-600">*</span>
                        </label>
                        <textarea
                          id="medical-staff-notes"
                          value={medicalStaffNotes}
                          onChange={(e) => {
                            setMedicalStaffNotes(e.target.value);
                            if (validationError && e.target.value.trim().length >= 2) setValidationError('');
                          }}
                          rows={3}
                          minLength={2}
                          autoFocus
                          className={`mt-2 w-full rounded-md border bg-white px-3 py-2 text-sm ${
                            isMissingMedicalStaffNotes
                              ? 'border-red-400 ring-2 ring-red-100'
                              : 'border-gray-300'
                          }`}
                          placeholder="Enter at least 2 characters"
                        />
                        <div className="mt-1 flex items-center justify-between gap-3">
                          <span className={`text-xs ${medicalStaffNotes.trim().length >= 2 ? 'text-gray-500' : 'font-medium text-red-700'}`}>
                            Minimum 2 characters
                          </span>
                          <button
                            type="button"
                            onClick={() => handleSaveReview()}
                            disabled={savingReview || (reviewDecision !== 'WONT_DO' && medicalStaffNotes.trim().length < 2) || (reviewDecision === 'WONT_DO' && !wontDoReason)}
                            className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {savingReview ? 'Confirming...' : 'Confirm'}
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {user?.role === 'admin' && (
                <section className="rounded-md border border-indigo-200 bg-indigo-50 p-3">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-indigo-200 pb-3">
                    <span className="flex flex-wrap items-center gap-2 text-xs text-indigo-700">{notifiedCountBadge}{notifySubmissionStatus || 'Resend the "submitted for review" email for this MRR.'}</span>
                    <button type="button" onClick={() => void handleNotifySubmission()} disabled={notifyingSubmission} className="rounded-md border border-indigo-300 bg-white px-4 py-2 text-sm font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50">
                      {notifyingSubmission ? 'Notifying...' : 'Notify client'}
                    </button>
                  </div>
                  <label htmlFor="mrr-client-visible-admin-note" className="block text-sm font-semibold text-indigo-950">
                    Client-visible admin note
                  </label>
                  <p className="mt-1 text-xs leading-relaxed text-indigo-800">
                    This is the message shown below the client’s submitted medical form in IbogaReady. The medical advisor’s notes remain private.
                  </p>
                  <textarea
                    id="mrr-client-visible-admin-note"
                    value={clientVisibleAdminNote}
                    onChange={(event) => {
                      setClientVisibleAdminNote(event.target.value);
                      setClientVisibleAdminNoteSource(event.target.value);
                      setClientVisibleAdminNoteStatus('');
                    }}
                    rows={4}
                    maxLength={5000}
                    className="mt-3 w-full rounded-md border border-indigo-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-200"
                    placeholder="Write the client-safe explanation here..."
                  />
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-indigo-700">
                      {clientVisibleAdminNoteStatus || `${clientVisibleAdminNote.length}/5000 characters`}
                    </span>
                    <button
                      type="button"
                      onClick={handleSaveClientVisibleAdminNote}
                      disabled={savingClientVisibleAdminNote}
                      className="rounded-md bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {savingClientVisibleAdminNote ? 'Saving...' : 'Save client message'}
                    </button>
                  </div>
                </section>
              )}

              {validationError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {validationError}
                </div>
              )}

              {navigationControls('mt-3 sm:hidden')}

              <div className="flex items-center justify-between gap-3">
                <div className="text-xs text-gray-500">
                  {selected.requestedAt ? `Requested ${new Date(selected.requestedAt).toLocaleString()}` : 'No request date'}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate(isMedicalRoute ? '/medical/review-requests' : '/admin/medical-review-requests')}
                    className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
                  >
                    Back
                  </button>
                  {isReadOnlyView ? (
                    <button
                      type="button"
                      onClick={() => navigate(`${isMedicalRoute ? '/medical/review-requests' : '/admin/medical-review-requests'}/${selected._id}/edit`)}
                      className="rounded-md bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700"
                    >
                      {isMedicalRoute ? 'Review' : 'Edit Request'}
                    </button>
                  ) : null}
                </div>
              </div>



            </div>
            </>
          )}
        </div>
      </div>
      {selected?._id && <MedicalReviewClientMessages key={selected._id} requestId={selected._id} refreshKey={messagesRefreshKey + notifiedCount} />}
    </div>
    </MedicalReviewDownloadContext.Provider>
  );
};

export default MedicalReviewRequestsPage;
