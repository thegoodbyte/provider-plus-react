import { apiErrorMessage } from '../utils/apiErrorMessage';
import { message } from 'antd';
import React, { useEffect, useMemo, useState } from 'react';
import { Check, Eye, FileText, LoaderCircle, Pencil, RefreshCw, Send, Trash2, Upload, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { bloodPressureReadingsApi, bookingFlowApi, medicalArtifactsApi, medicalReviewRequestsApi } from '../services/api';
import { usersApi, User } from '../services/usersApi';
import { BloodPressureReading, BookingFlowItem, MedicalArtifact, MedicalReviewRequest } from '../types';
import AppleButton from './AppleButton';
import { Badge, Card, Modal } from './ui';
import type { BadgeTone } from './ui';
import './BookingMedicalUpload.css';

const STATUS_BADGE_TONE: Record<string, BadgeTone> = {
  'badge-pending': 'warning',
  'badge-received': 'neutral',
  'badge-approved': 'success',
  'badge-rejected': 'critical',
  'badge-caution': 'warning',
  'badge-default': 'neutral',
};

interface BookingMedicalUploadProps {
  bookingId: string;
  bookingNumber?: string | number;
  clientId: string;
  retreatId: string;
  onUploadComplete?: () => void;
  uploadRequest?: {
    stage: NonNullable<MedicalArtifact['documentStage']>;
    documentType?: UploadDocumentType;
    key: number;
  } | null;
  /** The redesigned Medical tab renders its own "Required entry items" cards for EKG/Liver;
   * set this to avoid rendering this component's duplicate grid for the same two documents. */
  hideRequiredDocumentCards?: boolean;
}

type BookingMedicalTestType = 'ekg' | 'liver_panel';
type BookingDocumentType = Extract<MedicalArtifact['documentType'], 'EKG' | 'Liver'>;
type UploadDocumentType = Extract<MedicalArtifact['documentType'], 'EKG' | 'Liver' | 'BP' | 'Medications' | 'additional' | 'other'>;

const uploadDocumentOptions: Array<{ value: UploadDocumentType; label: string }> = [
  { value: 'EKG', label: 'EKG' },
  { value: 'Liver', label: 'Liver panel' },
  { value: 'BP', label: 'Blood pressure' },
  { value: 'Medications', label: 'Medications' },
  { value: 'additional', label: 'Additional medical document' },
  { value: 'other', label: 'Other' },
];

const getArtifactTypeForDocument = (
  documentType: UploadDocumentType,
  stage: NonNullable<MedicalArtifact['documentStage']>
): NonNullable<MedicalArtifact['artifactType']> => {
  if (documentType === 'EKG') return ['pre_ceremony', 'in_ceremony', 'post_ceremony'].includes(stage) ? 'ceremony_ekg' : 'ekg';
  if (documentType === 'Liver') return 'liver_panel';
  if (documentType === 'BP') return 'blood_pressure';
  if (documentType === 'Medications') return 'medications_form';
  return 'other';
};

const medicalTestSections: Array<{
  type: BookingMedicalTestType;
  documentType: BookingDocumentType;
  title: string;
  requestType: MedicalReviewRequest['requestType'];
  description: string;
}> = [
  {
    type: 'ekg',
    documentType: 'EKG',
    title: 'EKG',
    requestType: 'ekg_review',
    description: 'Required EKG result for this booking.',
  },
  {
    type: 'liver_panel',
    documentType: 'Liver',
    title: 'Liver Panel',
    requestType: 'liver_panel_review',
    description: 'Required liver panel test result for this booking.',
  },
];

const getApiErrorMessage = (error: any) => apiErrorMessage(error, 'Could not upload this file.');

const formatDate = (value?: Date | string) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleDateString();
};

const formatBytes = (size?: number) => {
  if (!size) return '-';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
};

const artifactDate = (artifact: MedicalArtifact) =>
  new Date(artifact.receivedAt || artifact.createdAt || 0).getTime();

const hasArtifactFiles = (artifact: MedicalArtifact) => (artifact.files || []).length > 0;

const compareArtifactsForDisplay = (a: MedicalArtifact, b: MedicalArtifact) => {
  const fileScore = Number(hasArtifactFiles(b)) - Number(hasArtifactFiles(a));
  if (fileScore !== 0) return fileScore;
  return artifactDate(b) - artifactDate(a);
};

const reviewDate = (review: MedicalReviewRequest) =>
  new Date(review.reviewedAt || review.requestedAt || review.createdAt || 0).getTime();

const mergeArtifacts = (artifactGroups: MedicalArtifact[][]) => {
  const seen = new Set<string>();
  return artifactGroups.flat().filter((artifact) => {
    const key = artifact._id || `${artifact.artifactType}:${artifact.title}:${artifact.createdAt}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

const getLatestReview = (reviews: MedicalReviewRequest[] = []) =>
  [...reviews].sort((a, b) => reviewDate(b) - reviewDate(a))[0];

const getObjectId = (value: any) => typeof value === 'object' ? value?._id || value?.id : value;

const normalizeText = (value: any) => String(value || '').trim().toLowerCase();

const artifactMatchesBookingNumber = (artifact: MedicalArtifact, bookingNumber?: string | number) => {
  const normalizedBookingNumber = normalizeText(bookingNumber);
  if (!normalizedBookingNumber) return false;

  const searchableValues = [
    artifact.title,
    artifact.description,
    artifact.notes,
    artifact.textContent,
    artifact.data?.bookingNumber,
    artifact.data?.booking_number,
    artifact.data?.bookingNo,
    ...(artifact.tags || []),
  ];

  return searchableValues.some((value) => normalizeText(value).includes(normalizedBookingNumber));
};

const artifactBelongsToBooking = (artifact: MedicalArtifact, bookingId: string, bookingNumber?: string | number) => {
  const artifactBookingId = getObjectId(artifact.bookingId);
  return artifactBookingId === bookingId || artifactMatchesBookingNumber(artifact, bookingNumber);
};

const getReviewDecisionInfo = (review?: MedicalReviewRequest) => {
  const rawDecision = review?.reviewDecision || review?.decision;
  if (!review) return { label: 'No medical review', className: 'badge-pending' };
  if (!rawDecision) return { label: 'No decision', className: 'badge-pending' };
  if (rawDecision === 'OK' || rawDecision === 'approved') return { label: 'OK', className: 'badge-approved' };
  if (rawDecision === 'NOT OK' || rawDecision === 'declined') return { label: 'Declined', className: 'badge-rejected' };
  if (rawDecision === 'caution') return { label: 'Caution', className: 'badge-caution' };
  return { label: String(rawDecision).replace(/_/g, ' '), className: 'badge-default' };
};

export const getFlowReceiptKey = (sectionType: BookingMedicalTestType) =>
  sectionType === 'ekg' ? 'ekg_received' : 'liver_received';

export const getFlowReadinessGroup = (sectionType: BookingMedicalTestType) =>
  sectionType === 'ekg' ? 'ekg' : 'liver';

const artifactMatchesSection = (artifact: MedicalArtifact, section: (typeof medicalTestSections)[number]) =>
  artifact.artifactType === section.type ||
  (artifact.documentStage === 'entry' && artifact.documentType === section.documentType);

const getArtifactResultText = (artifact?: MedicalArtifact) => {
  const dataResult = artifact?.data?.resultText;
  if (typeof dataResult === 'string' && dataResult.trim()) return dataResult;
  return artifact?.textContent || artifact?.notes || '';
};

const getReviewBadgeClass = (review?: MedicalReviewRequest) => {
  if (!review) return 'badge-pending';
  if (review.status === 'approved' || review.status === 'completed') return 'badge-approved';
  if (review.status === 'rejected' || review.status === 'needs_resubmission') return 'badge-rejected';
  if (review.status === 'caution') return 'badge-caution';
  if (review.status === 'in_review') return 'badge-received';
  return 'badge-pending';
};

const getReviewLabel = (review?: MedicalReviewRequest) => {
  if (!review) return 'Review required';
  if (review.status === 'completed') return review.reviewDecision || 'completed';
  return review.status.replace(/_/g, ' ');
};

const BookingMedicalUpload: React.FC<BookingMedicalUploadProps> = ({
  bookingId,
  bookingNumber,
  clientId,
  retreatId,
  onUploadComplete,
  uploadRequest,
  hideRequiredDocumentCards,
}) => {
  const navigate = useNavigate();
  const [artifacts, setArtifacts] = useState<MedicalArtifact[]>([]);
  const [flowItems, setFlowItems] = useState<BookingFlowItem[]>([]);
  const [reviewsByArtifact, setReviewsByArtifact] = useState<Record<string, MedicalReviewRequest[]>>({});
  // Start in loading state because effects run after the first paint. Starting false briefly
  // presented empty EKG/liver states before the artifact requests had even begun.
  const [loading, setLoading] = useState(true);
  const [uploadingType, setUploadingType] = useState<NonNullable<MedicalArtifact['artifactType']> | null>(null);
  const [creatingReviewFor, setCreatingReviewFor] = useState<string | null>(null);
  const [markingReceivedType, setMarkingReceivedType] = useState<BookingMedicalTestType | null>(null);
  const [medicalAdvisors, setMedicalAdvisors] = useState<User[]>([]);
  const [advisorSelections, setAdvisorSelections] = useState<Record<BookingMedicalTestType, string>>({
    ekg: '',
    liver_panel: '',
  });
  const [uploadOnly, setUploadOnly] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadDocumentType, setUploadDocumentType] = useState<UploadDocumentType>('additional');
  const [uploadDocumentStage, setUploadDocumentStage] = useState<NonNullable<MedicalArtifact['documentStage']>>('entry');
  const [uploadTitle, setUploadTitle] = useState('');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [bloodPressureReadings, setBloodPressureReadings] = useState<BloodPressureReading[]>([]);
  const [editingReading, setEditingReading] = useState<BloodPressureReading | null>(null);
  const [savingReading, setSavingReading] = useState(false);

  const saveReading = async () => {
    if (!editingReading?._id) return;
    setSavingReading(true);
    try {
      await bloodPressureReadingsApi.update(editingReading._id, editingReading);
      setEditingReading(null);
      const response = await bloodPressureReadingsApi.getByClient(clientId);
      setBloodPressureReadings(response.data || []);
    } catch (readingError: any) {
      setError(readingError?.response?.data?.message || 'Unable to update blood-pressure reading.');
    } finally {
      setSavingReading(false);
    }
  };

  const deleteReading = async (reading: BloodPressureReading) => {
    if (!reading._id || !window.confirm(`Delete the ${reading.systolic}/${reading.diastolic} reading?`)) return;
    try {
      await bloodPressureReadingsApi.delete(reading._id);
      setBloodPressureReadings((items) => items.filter((item) => item._id !== reading._id));
      if (editingReading?._id === reading._id) setEditingReading(null);
    } catch (readingError: any) {
      setError(readingError?.response?.data?.message || 'Unable to delete blood-pressure reading.');
    }
  };

  const loadMedicalArtifacts = async () => {
    setLoading(true);
    setError(null);
    try {
      const itemsResponse = await bookingFlowApi.getItems({ bookingId });
      const readingsResponse = clientId ? await bloodPressureReadingsApi.getByClient(clientId) : { data: [] };
      setBloodPressureReadings(readingsResponse.data || []);
      const loadedFlowItems: BookingFlowItem[] = itemsResponse.data || [];
      setFlowItems(loadedFlowItems);
      const bookingArtifactsResponse = await medicalArtifactsApi.getForBooking(bookingId);
      const medicalArtifacts: MedicalArtifact[] = mergeArtifacts([bookingArtifactsResponse.data || []])
        .filter((artifact) => artifactBelongsToBooking(artifact, bookingId, bookingNumber));
      setArtifacts(medicalArtifacts);

      const reviewEntries = await Promise.all(
        medicalArtifacts
          .filter((artifact) => artifact._id)
          .map(async (artifact) => {
            try {
              const reviewsResponse = await medicalReviewRequestsApi.getByArtifact(artifact._id!);
              return [artifact._id!, reviewsResponse.data || []] as const;
            } catch {
              return [artifact._id!, []] as const;
            }
          })
      );
      setReviewsByArtifact(Object.fromEntries(reviewEntries));
    } catch (loadError: any) {
      setError(loadError?.response?.data?.message || loadError?.message || 'Unable to load booking medical tests.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMedicalArtifacts();
    let active = true;
    setMedicalAdvisors([]);
    setAdvisorSelections({ ekg: '', liver_panel: '' });
    usersApi.getAll()
      .then((response) => {
        if (!active) return;
        const advisors = (response.data || []).filter((user) => user.role === 'medical_advisor' && user.isActive !== false);
        setMedicalAdvisors(advisors);
        if (advisors.length === 1) {
          setAdvisorSelections({ ekg: advisors[0]._id, liver_panel: advisors[0]._id });
        }
      })
      .catch((advisorError) => {
        if (!active) return;
        console.error('Error loading medical advisors:', advisorError);
        setMedicalAdvisors([]);
      });
    return () => { active = false; };
  }, [bookingId, bookingNumber, clientId, retreatId]);

  const artifactsByType = useMemo(() => {
    return medicalTestSections.reduce<Record<BookingMedicalTestType, MedicalArtifact[]>>((acc, section) => {
      acc[section.type] = artifacts
        .filter((artifact) => artifactMatchesSection(artifact, section))
        .sort(compareArtifactsForDisplay);
      return acc;
    }, {
      ekg: [],
      liver_panel: [],
    });
  }, [artifacts]);

  const markBookingFlowReceived = async (sectionType: BookingMedicalTestType, artifact?: MedicalArtifact) => {
    const key = getFlowReceiptKey(sectionType);
    const readinessGroup = getFlowReadinessGroup(sectionType);
    const expectedArtifact = sectionType;

    let items: BookingFlowItem[] = [];
    try {
      const response = await bookingFlowApi.getItems({ bookingId });
      items = response.data || [];
      if (!items.length) {
        await bookingFlowApi.generateForBooking(bookingId);
        const generatedResponse = await bookingFlowApi.getItems({ bookingId });
        items = generatedResponse.data || [];
      }
    } catch (error) {
      console.error('Unable to load booking flow items after medical upload:', error);
      return;
    }

    const item = items.find((candidate) => {
      const template = typeof candidate.templateId === 'object' ? candidate.templateId : undefined;
      const itemReadinessGroup = candidate.metadata?.readinessGroup || template?.readinessGroup;
      const itemExpectedArtifact = candidate.metadata?.expectedArtifact || template?.expectedArtifact;
      return candidate.key === key ||
        itemReadinessGroup === readinessGroup ||
        itemExpectedArtifact === expectedArtifact;
    });

    if (!item?._id) return;

    const receivedAt = new Date().toISOString();
    const response = await bookingFlowApi.updateItem(item._id, {
      status: 'received',
      receivedAt,
      notes: `${sectionType === 'ekg' ? 'EKG' : 'Liver panel'} received from booking upload${artifact?.display_id ? ` (artifact #${artifact.display_id})` : ''}.`,
      metadata: {
        ...(item.metadata || {}),
        receivedArtifactId: artifact?._id,
        receivedArtifactDisplayId: artifact?.display_id,
        receivedFrom: 'booking-medical-upload',
      },
    } as Partial<BookingFlowItem>);
    setFlowItems((current) => current.map((candidate) => candidate._id === item._id
      ? { ...candidate, ...(response.data || {}), status: 'received', receivedAt }
      : candidate));
  };

  const handleMarkReceived = async (section: (typeof medicalTestSections)[number], artifact: MedicalArtifact) => {
    setMarkingReceivedType(section.type);
    setError(null);
    try {
      await markBookingFlowReceived(section.type, artifact);
      onUploadComplete?.();
    } catch (markError: any) {
      setError(markError?.response?.data?.message || markError?.message || `Unable to mark ${section.title} received.`);
    } finally {
      setMarkingReceivedType(null);
    }
  };

  const createReviewRequest = async (artifact: MedicalArtifact, section: (typeof medicalTestSections)[number]) => {
    if (!artifact._id) return undefined;
    const advisorId = advisorSelections[section.type];
    const advisor = medicalAdvisors.find((item) => item._id === advisorId);
    if (!advisor) {
      setError('Select an active medical advisor before creating a review.');
      return;
    }
    setCreatingReviewFor(artifact._id);
    setError(null);
    try {
      const response = await medicalReviewRequestsApi.createFromArtifact(artifact._id, section.requestType, {
        assignedToUserId: advisor._id,
        medicalStaffNotes: `${artifact.title} linked to booking ${bookingNumber || bookingId}.`,
      });
      const assigned = response.data.assignedToUserId;
      if ((typeof assigned === 'string' ? assigned : assigned?._id) !== advisor._id) {
        message.warning('This document already has a review. Open it to check the advisor.');
      }
      await loadMedicalArtifacts();
      return response.data;
    } catch (reviewError: any) {
      message.error('Document saved. ' + apiErrorMessage(reviewError, 'Could not create the review. Check the document before retrying.'));
      return undefined;
    } finally {
      setCreatingReviewFor(null);
    }
  };

  const openUploadModal = (
    documentType: UploadDocumentType = 'additional',
    stage: NonNullable<MedicalArtifact['documentStage']> = 'entry'
  ) => {
    setUploadOnly(false);
    setUploadDocumentType(documentType);
    setUploadDocumentStage(stage);
    setUploadTitle('');
    setSelectedFiles([]);
    setError(null);
    setUploadModalOpen(true);
  };

  useEffect(() => {
    if (!uploadRequest) return;
    openUploadModal(uploadRequest.documentType || (uploadRequest.stage === 'entry' ? 'EKG' : 'additional'), uploadRequest.stage);
  }, [uploadRequest]);

  const artifactType = getArtifactTypeForDocument(uploadDocumentType, uploadDocumentStage);
  const section = uploadDocumentStage === 'entry'
    ? medicalTestSections.find(item => item.type === artifactType)
    : undefined;

  const handleUpload = async () => {
    if (!selectedFiles.length) {
      setError('Choose at least one document to upload.');
      return;
    }

    if (section && !uploadOnly && !medicalAdvisors.some(user => user._id === advisorSelections[section.type])) {
      setError('Select an active medical advisor or uncheck Create medical review request to upload only.');
      return;
    }
    const documentLabel = uploadDocumentOptions.find((item) => item.value === uploadDocumentType)?.label || 'Medical document';
    setUploadingType(artifactType);
    setError(null);
    try {
      const created = await medicalArtifactsApi.create({
        clientId,
        retreatId,
        bookingId,
        artifactType,
        contextType: 'booking',
        documentStage: uploadDocumentStage,
        documentType: uploadDocumentType,
        purpose: section
          ? 'booking_requirement'
          : uploadDocumentStage === 'pre_ceremony'
            ? 'pre_ceremony'
            : ['in_ceremony', 'post_ceremony'].includes(uploadDocumentStage)
              ? 'repeat_test'
              : 'general',
        title: uploadTitle.trim() || `${documentLabel}${bookingNumber ? ` - Booking ${bookingNumber}` : ''}`,
        description: section?.description || `Additional medical document for booking ${bookingNumber || bookingId}.`,
        source: 'admin_upload',
        status: 'stored',
        data: {
          bookingId,
          bookingNumber,
        },
        tags: [section ? 'booking-requirement' : 'additional-medical-document', bookingNumber ? `booking-${bookingNumber}` : ''].filter(Boolean),
      });

      if (created.data._id) {
        let uploadResponse;
        try {
          uploadResponse = await medicalArtifactsApi.uploadFiles(created.data._id, selectedFiles);
        } catch (uploadError) {
          await medicalArtifactsApi.delete(created.data._id).catch((rollbackError) => {
            console.error('Error rolling back empty medical artifact:', rollbackError);
          });
          throw uploadError;
        }
        const uploadedArtifact = uploadResponse.data?.artifact || created.data;
        if (section) {
          if (!uploadOnly) await createReviewRequest(uploadedArtifact, section);
          await markBookingFlowReceived(section.type, uploadedArtifact);
        }
      }

      await loadMedicalArtifacts();
      onUploadComplete?.();
      setUploadModalOpen(false);
      setSelectedFiles([]);
      setUploadTitle('');
    } catch (uploadError: any) {
      setError(getApiErrorMessage(uploadError));
      message.error(getApiErrorMessage(uploadError));
    } finally {
      setUploadingType(null);
    }
  };

  return (
    <div className="booking-medical-upload">
      <div className="booking-documents-header">
        <div>
          <h3>{hideRequiredDocumentCards ? 'Additional medical monitoring' : 'Booking Medical Tests'}</h3>
          <p>{hideRequiredDocumentCards ? 'Blood pressure readings and other tracked documents for this booking.' : 'Each booking requires an EKG and liver panel artifact, plus a linked medical review request.'}</p>
        </div>
        <AppleButton variant="secondary" size="sm" onClick={loadMedicalArtifacts} disabled={loading}>
          <RefreshCw size={16} /> {loading ? 'Loading...' : 'Refresh'}
        </AppleButton>
      </div>

      {error && <div className="alert alert-danger">{error}</div>}

      <section className="mb-5 rounded-xl border border-sky-200 bg-sky-50/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-semibold text-slate-900">Blood Pressure Monitoring</h4>
            <p className="text-sm text-slate-600">Readings submitted by this client through IbogaReady.</p>
          </div>
          <span className="rounded-full bg-white px-3 py-1 text-sm font-medium text-sky-800">
            {bloodPressureReadings.length} reading{bloodPressureReadings.length === 1 ? '' : 's'}
          </span>
        </div>
        {bloodPressureReadings.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">No blood-pressure readings have been submitted yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto rounded-lg border border-sky-100 bg-white">
            <table className="min-w-full text-sm">
              <thead className="bg-sky-50 text-left text-xs uppercase text-slate-500">
                <tr><th className="px-3 py-2">Date and time</th><th className="px-3 py-2">Reading</th><th className="px-3 py-2">Pulse</th><th className="px-3 py-2">Notes</th><th className="px-3 py-2 text-right">Actions</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bloodPressureReadings.map((reading) => {
                  const high = reading.systolic >= 160 || reading.diastolic >= 100;
                  const isEditing = editingReading?._id === reading._id;
                  const activeEdit = isEditing ? editingReading as BloodPressureReading : reading;
                  return (
                    <tr key={reading._id || reading.recordedAt}>
                      <td className="px-3 py-2">{isEditing ? <input type="datetime-local" className="rounded border px-2 py-1" value={new Date(activeEdit.recordedAt).toISOString().slice(0, 16)} onChange={(event) => setEditingReading({ ...activeEdit, recordedAt: new Date(event.target.value).toISOString() })} /> : new Date(reading.recordedAt).toLocaleString()}</td>
                      <td className={`px-3 py-2 font-semibold ${high ? 'text-red-700' : 'text-slate-900'}`}>
                        {isEditing ? <span className="flex items-center gap-1"><input type="number" className="w-16 rounded border px-2 py-1" value={activeEdit.systolic} onChange={(event) => setEditingReading({ ...activeEdit, systolic: Number(event.target.value) })} /><span>/</span><input type="number" className="w-16 rounded border px-2 py-1" value={activeEdit.diastolic} onChange={(event) => setEditingReading({ ...activeEdit, diastolic: Number(event.target.value) })} /></span> : <>{reading.systolic}/{reading.diastolic} mmHg {high ? '— HIGH' : ''}</>}
                      </td>
                      <td className="px-3 py-2">{isEditing ? <input type="number" className="w-16 rounded border px-2 py-1" value={activeEdit.pulse || ''} onChange={(event) => setEditingReading({ ...activeEdit, pulse: event.target.value ? Number(event.target.value) : undefined })} /> : reading.pulse || '—'}</td>
                      <td className="px-3 py-2 text-slate-600">{isEditing ? <input className="min-w-40 rounded border px-2 py-1" value={activeEdit.notes || ''} onChange={(event) => setEditingReading({ ...activeEdit, notes: event.target.value })} /> : reading.notes || '—'}</td>
                      <td className="px-3 py-2"><div className="flex justify-end gap-1">{isEditing ? <><button type="button" className="rounded p-2 text-green-700 hover:bg-green-50" onClick={saveReading} disabled={savingReading} title="Save reading"><Check size={16} /></button><button type="button" className="rounded p-2 text-slate-600 hover:bg-slate-100" onClick={() => setEditingReading(null)} title="Cancel edit"><X size={16} /></button></> : <button type="button" className="rounded p-2 text-blue-700 hover:bg-blue-50" onClick={() => setEditingReading({ ...reading })} title="Edit reading"><Pencil size={16} /></button>}<button type="button" className="rounded p-2 text-red-700 hover:bg-red-50" onClick={() => deleteReading(reading)} title="Delete reading"><Trash2 size={16} /></button></div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {!hideRequiredDocumentCards && <div className="booking-documents-grid">
        {medicalTestSections.map((section) => {
          const sectionArtifacts = artifactsByType[section.type];
          const latestArtifact = sectionArtifacts[0];
          const latestReview = latestArtifact?._id ? getLatestReview(reviewsByArtifact[latestArtifact._id]) : undefined;
          const latestResult = getArtifactResultText(latestArtifact);
          const latestDecision = getReviewDecisionInfo(latestReview);
          const selectedAdvisorId = advisorSelections[section.type] || '';
          const receiptKey = getFlowReceiptKey(section.type);
          const receiptGroup = getFlowReadinessGroup(section.type);
          const receiptItem = flowItems.find((item) => {
            const template = typeof item.templateId === 'object' ? item.templateId : undefined;
            return item.key === receiptKey
              || (item.metadata?.readinessGroup || template?.readinessGroup) === receiptGroup
              || (item.metadata?.expectedArtifact || template?.expectedArtifact) === section.type;
          });
          const isMarkedReceived = !!receiptItem && ['received', 'reviewed', 'approved', 'caution', 'completed'].includes(receiptItem.status);

          return (
            <Card key={section.type} className="booking-document-card">
              <div className="booking-document-card-header">
                <FileText size={20} />
                <div>
                  <h4>{section.title}</h4>
                  <p>{section.description}</p>
                </div>
              </div>

              {latestArtifact && (
                <div className="booking-medical-required-item">
                  <div>
                    <span className="booking-medical-required-label">Booking step</span>
                    {isMarkedReceived ? (
                      <strong>{section.title} received — {formatDate(receiptItem?.receivedAt || receiptItem?.completedAt || receiptItem?.updatedAt)}</strong>
                    ) : (
                      <span>Artifact is linked to this booking and can fulfill the received step.</span>
                    )}
                  </div>
                  {!isMarkedReceived && (
                    <AppleButton variant="secondary" size="sm" type="button" disabled={markingReceivedType === section.type} onClick={() => handleMarkReceived(section, latestArtifact)}>
                      {markingReceivedType === section.type ? 'Marking...' : `Mark ${section.title} received`}
                    </AppleButton>
                  )}
                </div>
              )}

              {loading ? (
                <div className="booking-medical-loading" role="status" aria-live="polite">
                  <LoaderCircle className="booking-medical-loading-spinner" size={20} aria-hidden="true" />
                  <span>Loading {section.title} files…</span>
                </div>
              ) : (
                <div className="booking-medical-status-row">
                  <Badge tone={STATUS_BADGE_TONE[latestArtifact ? 'badge-received' : 'badge-pending']}>
                    {latestArtifact ? 'artifact stored' : 'missing artifact'}
                  </Badge>
                  <Badge tone={STATUS_BADGE_TONE[getReviewBadgeClass(latestReview)]}>
                    {getReviewLabel(latestReview)}
                  </Badge>
                  <Badge tone={STATUS_BADGE_TONE[latestResult ? 'badge-approved' : 'badge-pending']}>
                    {latestResult ? 'results saved' : 'results missing'}
                  </Badge>
                </div>
              )}

              <div className="booking-medical-required-item">
                <div>
                  <span className="booking-medical-required-label">Required entry document</span>
                  <strong>{section.title}</strong>
                </div>
                <div>
                  <span className="booking-medical-required-label">Medical review</span>
                  {loading ? (
                    <span>Loading…</span>
                  ) : latestReview?._id ? (
                    <button
                      type="button"
                      className="booking-medical-inline-link"
                      data-mrr-action="open" onClick={() => navigate(`/medical-review-requests/${latestReview._id}`)}
                    >
                      Review #{latestReview.display_id || latestReview._id}
                    </button>
                  ) : (
                    <span>No review</span>
                  )}
                </div>
                <div>
                  <span className="booking-medical-required-label">Medical advisor</span>
                  {loading ? (
                    <span>Loading…</span>
                  ) : latestReview?._id ? (
                    <span>{!latestReview.assignedToUserId ? 'Unassigned review queue' : typeof latestReview.assignedToUserId === 'object'
                      ? [latestReview.assignedToUserId.firstName, latestReview.assignedToUserId.lastName].filter(Boolean).join(' ') || latestReview.assignedToUserId.email || 'Assigned'
                      : 'Assigned'}</span>
                  ) : (
                    <select
                      value={selectedAdvisorId}
                      onChange={(event) => setAdvisorSelections((current) => ({ ...current, [section.type]: event.target.value }))}
                      className="booking-medical-advisor-select"
                    >
                      <option value="">Select an advisor</option>
                      {medicalAdvisors.map((advisor) => (
                        <option key={advisor._id} value={advisor._id}>
                          {[advisor.firstName, advisor.lastName].filter(Boolean).join(' ') || advisor.email}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div>
                  <span className="booking-medical-required-label">Decision</span>
                  {loading ? <span>Loading…</span> : <Badge tone={STATUS_BADGE_TONE[latestDecision.className]}>{latestDecision.label}</Badge>}
                </div>
              </div>

              <div className="booking-document-files">
                {loading ? (
                  <div className="booking-document-empty booking-document-loading-placeholder" aria-hidden="true">
                    <span className="booking-medical-loading-line" />
                    <span className="booking-medical-loading-line booking-medical-loading-line-short" />
                  </div>
                ) : !latestArtifact ? (
                  <div className="booking-document-empty">No {section.title} file uploaded yet.</div>
                ) : (
                  sectionArtifacts.map((artifact) => {
                    const review = artifact._id ? getLatestReview(reviewsByArtifact[artifact._id]) : undefined;
                    const decision = getReviewDecisionInfo(review);
                    return (
                      <div key={artifact._id} className="booking-document-file-row">
                        <div className="booking-medical-file-heading">
                          <button
                            type="button"
                            className="booking-medical-inline-link"
                            onClick={() => artifact._id && navigate(`/medical-artifacts/${artifact._id}`)}
                          >
                            Artifact #{artifact.display_id || artifact._id}
                          </button>
                          <span>Received: {formatDate(artifact.receivedAt || artifact.createdAt)}</span>
                        </div>
                        <div className="booking-medical-file-title">{artifact.title}</div>
                        <div className="booking-medical-review-line">
                          <span>
                            Medical review:{' '}
                            {review?._id ? (
                              <button
                                type="button"
                                className="booking-medical-inline-link"
                                data-mrr-action="open" onClick={() => navigate(`/medical-review-requests/${review._id}`)}
                              >
                                Review #{review.display_id || review._id}
                              </button>
                            ) : (
                              'No review'
                            )}
                          </span>
                          <Badge tone={STATUS_BADGE_TONE[decision.className]}>{decision.label}</Badge>
                        </div>
                        <div className="booking-document-file-list">
                          {(artifact.files || []).length === 0 ? (
                            <span>No files attached.</span>
                          ) : (
                            (artifact.files || []).map((file, index) => (
                              <span key={`${file.s3Key || file.filePath || file.fileName}-${index}`}>
                                {file.fileName || 'Uploaded file'} ({formatBytes(file.size)})
                              </span>
                            ))
                          )}
                        </div>
                        <div className="booking-medical-actions">
                          {artifact._id && (
                            <AppleButton
                              variant="secondary"
                              size="sm"
                              type="button"
                              onClick={() => navigate(`/medical-artifacts/${artifact._id}`)}
                            >
                              <Eye size={16} /> Artifact
                            </AppleButton>
                          )}
                          {review?._id ? (
                            <AppleButton
                              variant="secondary"
                              size="sm"
                              type="button"
                              data-mrr-action="open" onClick={() => navigate(`/medical-review-requests/${review._id}`)}
                            >
                              <Eye size={16} /> Review #{review.display_id || review._id}
                            </AppleButton>
                          ) : (
                            <AppleButton
                              variant="primary"
                              size="sm"
                              type="button"
                              disabled={!selectedAdvisorId || !artifact._id || creatingReviewFor === artifact._id}
                              data-mrr-action="create" onClick={() => createReviewRequest(artifact, section)}
                            >
                              <Send size={16} /> {creatingReviewFor === artifact._id ? 'Creating...' : 'Create Review'}
                            </AppleButton>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

            </Card>
          );
        })}
      </div>}

      {uploadModalOpen && (
        <Modal
          open={uploadModalOpen}
          onClose={() => setUploadModalOpen(false)}
          title="Upload medical artifact"
          footer={<>
            <AppleButton variant="secondary" type="button" onClick={() => setUploadModalOpen(false)}>Cancel</AppleButton>
            <AppleButton variant="primary" type="button" onClick={handleUpload} disabled={Boolean(uploadingType)}>
              <Upload size={18} /> {uploadingType ? 'Uploading…' : 'Upload'}
            </AppleButton>
          </>}
        >
            <p className="mb-4 text-sm text-apple-gray-600">The client, retreat, and booking are already linked.</p>

            {error && <div className="alert alert-danger mb-4">{error}</div>}

            <div className="space-y-4">
              <div>
                <label htmlFor="booking-medical-document-stage" className="mb-1 block text-sm font-semibold text-slate-700">Stage</label>
                <select
                  id="booking-medical-document-stage"
                  value={uploadDocumentStage}
                  onChange={(event) => setUploadDocumentStage(event.target.value as NonNullable<MedicalArtifact['documentStage']>)}
                  className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3 text-base"
                >
                  <option value="entry">Entry</option>
                  <option value="pre_ceremony">Pre-ceremony</option>
                  <option value="in_ceremony">In-ceremony</option>
                  <option value="post_ceremony">Post-ceremony</option>
                  <option value="other">Other</option>
                  <option value="additional">Additional</option>
                </select>
              </div>

              <div>
                <label htmlFor="booking-medical-document-type" className="mb-1 block text-sm font-semibold text-slate-700">Document type</label>
                <select
                  id="booking-medical-document-type"
                  value={uploadDocumentType}
                  onChange={(event) => setUploadDocumentType(event.target.value as UploadDocumentType)}
                  className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3 text-base"
                >
                  {uploadDocumentOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                </select>
              </div>

              {section && (
                <fieldset disabled={Boolean(uploadingType)} className="space-y-2">
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={!uploadOnly} onChange={event => {
                      setUploadOnly(!event.target.checked);
                      setError(null);
                    }} />
                    Create medical review request
                  </label>
                  {uploadOnly ? <p className="text-sm">Upload only. You can create the review from the saved document later.</p> : (
                    <>
                      <label htmlFor="booking-review-advisor" className="block text-sm font-semibold">Medical advisor (required)</label>
                      <select id="booking-review-advisor" required value={advisorSelections[section.type]}
                        className="min-h-12 w-full rounded-lg border border-slate-300 bg-white px-3 text-base"
                        onChange={event => {
                          const value = event.target.value;
                          setAdvisorSelections(current => ({ ...current, [section.type]: value }));
                          setError(null);
                        }}>
                        <option value="">{medicalAdvisors.length ? 'Select an advisor' : 'No active advisors available'}</option>
                        {medicalAdvisors.map(user => <option key={user._id} value={user._id}>
                          {[user.firstName, user.lastName].filter(Boolean).join(' ') || user.email}
                        </option>)}
                      </select>
                    </>
                  )}
                </fieldset>
              )}
              <div>
                <label htmlFor="booking-medical-upload-title-input" className="mb-1 block text-sm font-semibold text-slate-700">Title (optional)</label>
                <input
                  id="booking-medical-upload-title-input"
                  value={uploadTitle}
                  onChange={(event) => setUploadTitle(event.target.value)}
                  className="min-h-12 w-full rounded-lg border border-slate-300 px-3 text-base"
                  placeholder="Defaults to the document type"
                />
              </div>

              <div>
                <label htmlFor="booking-medical-upload-files" className="mb-1 block text-sm font-semibold text-slate-700">Files</label>
                <input
                  id="booking-medical-upload-files"
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.heic,.heif"
                  multiple
                  capture="environment"
                  onChange={(event) => setSelectedFiles(Array.from(event.target.files || []))}
                  className="block min-h-14 w-full rounded-lg border border-slate-300 bg-slate-50 p-3 text-sm"
                />
                <p className="mt-1 text-xs text-slate-500">PDF or photo. On mobile you can use the camera.</p>
              </div>
            </div>
        </Modal>
      )}
    </div>
  );
};

export default BookingMedicalUpload;
