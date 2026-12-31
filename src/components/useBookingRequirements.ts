import { useEkgRequirement } from './EkgRequirementStatus';
import type { BookingReadinessSource, ResolvedSummaryRequirement } from './bookingNextAction';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { bookingDocumentsApi, bookingFlowApi, medicalArtifactsApi } from '../services/api';
import { BookingDocument, BookingFlowItem, MedicalArtifact, MedicalReviewRequest } from '../types';
import { fetchBookingRequirementSources } from './bookingRequirementsLoader';
import { buildBookingRequirementRows, mergeArtifacts, objectId, RequirementDefinition } from './bookingRequirementRows';

export const reviewTime = (review: MedicalReviewRequest) => new Date(review.reviewedAt || review.requestedAt || review.createdAt || 0).getTime();
export const indexReviews = (reviews: MedicalReviewRequest[]) => {
  const result: Record<string, MedicalReviewRequest[]> = {};
  reviews.forEach(review => Array.from(new Set([...(review.artifactIds || []), review.medicalArtifactId, (review as any).artifactId, ...(review.fileReviews || []).map(file => file.artifactId)].map(objectId).filter(Boolean))).forEach(id => { result[id] = [...(result[id] || []), review].sort((a, b) => reviewTime(b) - reviewTime(a)); }));
  return result;
};
export const relevantArtifact = (artifact: MedicalArtifact, bookingId: string, retreatId?: string) => {
  const artifactBooking = objectId(artifact.bookingId) || objectId(artifact.data?.bookingId);
  if (artifactBooking) return artifactBooking === bookingId;
  const artifactRetreat = objectId(artifact.retreatId) || objectId(artifact.data?.retreatId);
  return artifactRetreat ? Boolean(retreatId) && artifactRetreat === retreatId : true;
};

export const requirementErrorMessage = (cause: any, fallback: string) =>
  cause?.response?.data?.message || cause?.message || fallback;

export const useBookingRequirements = ({ bookingId, clientId, retreatId, refreshKey, onStatusChange, onReadinessChange }: {
  bookingId: string; clientId?: string; retreatId?: string; refreshKey: number;
  onReadinessChange?: (source: BookingReadinessSource) => void;
  onStatusChange?: (status: { missing: number; total: number; unavailable?: number }) => void;
}) => {
  const ekg = useEkgRequirement(bookingId, refreshKey);
  const loadVersion = useRef(0);
  useEffect(() => () => { loadVersion.current += 1; }, []);
  const [resolvedRequirements, setResolvedRequirements] = useState<ResolvedSummaryRequirement[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [items, setItems] = useState<BookingFlowItem[]>([]); const [artifacts, setArtifacts] = useState<MedicalArtifact[]>([]);
  const [libraryArtifacts, setLibraryArtifacts] = useState<MedicalArtifact[]>([]); const [documents, setDocuments] = useState<BookingDocument[]>([]);
  const [libraryDocuments, setLibraryDocuments] = useState<BookingDocument[]>([]); const [reviews, setReviews] = useState<Record<string, MedicalReviewRequest[]>>({});
  const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [linkingRecordId, setLinkingRecordId] = useState('');
  const [libraryDocumentsLoading, setLibraryDocumentsLoading] = useState(false); const [libraryDocumentsLoaded, setLibraryDocumentsLoaded] = useState(false);

  const load = useCallback(async (silent = false) => {
    const version = ++loadVersion.current;
    if (!silent) setLoading(true); setRefreshing(true); setError('');
    try {
      const sources = await fetchBookingRequirementSources(bookingId, clientId);
      if (version !== loadVersion.current) return;
      const allArtifacts = mergeArtifacts([sources.artifacts]);
      setResolvedRequirements(sources.requirements || []); setItems(sources.items); setArtifacts(allArtifacts.filter(artifact => relevantArtifact(artifact, bookingId, retreatId)));
      setLibraryArtifacts(allArtifacts); setDocuments(sources.documents.filter(document => objectId(document.bookingId) === bookingId));
      setLibraryDocuments(sources.documentCandidates || sources.documents); setReviews(indexReviews(sources.reviews));
    } catch (cause: any) { if (version === loadVersion.current) setError(requirementErrorMessage(cause, 'Unable to load booking requirements.')); }
    finally { if (version === loadVersion.current) { if (!silent) setLoading(false); setRefreshing(false); } }
  }, [bookingId, clientId, retreatId]);

  useEffect(() => { onReadinessChange?.({ bookingId, loading: loading || refreshing || ekg.loading, error:error || (!ekg.loading && (!ekg.projection || ekg.projection.state==='unavailable') ? 'EKG status unavailable' : ''), items, requirements: resolvedRequirements.map(r=>/^(entry_)?ekg_received$/.test(r.key||'') ? {...r,state:ekg.projection?.state||'unavailable'} : r) }); }, [bookingId, loading, refreshing, error, items, resolvedRequirements, onReadinessChange, ekg.projection]);
  useEffect(() => { load(); }, [load, refreshKey]);
  const loadDocumentLibrary = useCallback(async () => {
    if (libraryDocumentsLoading || libraryDocumentsLoaded) return;
    setLibraryDocumentsLoading(true);
    try {
      const response = await bookingFlowApi.getBookingRequirementDocumentCandidates(bookingId);
      setLibraryDocuments(response.data || []); setLibraryDocumentsLoaded(true);
    } catch (cause: any) { setError(requirementErrorMessage(cause, 'Unable to load the document library.')); }
    finally { setLibraryDocumentsLoading(false); }
  }, [bookingId, libraryDocumentsLoaded, libraryDocumentsLoading]);
  const rows = useMemo(() => buildBookingRequirementRows(items, artifacts, libraryArtifacts, documents, libraryDocuments, reviews).map(row => row.key !== 'ekg' ? row : {
    ...row, required:ekg.projection?.state!=='waived' && ekg.projection?.required!==false, satisfied:!!ekg.projection?.satisfied, uploaded:!!ekg.projection?.latestEvidence,
    reviewed:!!ekg.projection && ['accepted','caution','declined','correction_needed'].includes(ekg.projection.state),
    canonicalLabel:ekg.loading?'Loading EKG status…':ekg.projection?.label||'Status unavailable', canonicalState:ekg.projection?.state||'unavailable',
    latestArtifact:ekg.projection?.latestEvidence ? libraryArtifacts.find(a=>a._id===ekg.projection!.latestEvidence!.id) : undefined,
    latestReview:ekg.projection?.latestReview && ekg.projection.latestEvidence ? (reviews[ekg.projection.latestEvidence.id]||[]).find(r=>r._id===ekg.projection!.latestReview!.id) : undefined,
  }), [items, artifacts, libraryArtifacts, documents, libraryDocuments, reviews, ekg.projection, ekg.loading]);
  const missing = rows.filter(row => row.required && !row.satisfied && !(row.key==='ekg' && (row as any).canonicalState==='unavailable')).length; const unavailable=rows.filter(row=>row.key==='ekg' && (row as any).canonicalState==='unavailable').length; const total = rows.filter(row => row.required).length;
  useEffect(() => { if (!loading && !ekg.loading && !error) onStatusChange?.({ missing, total, ...(unavailable?{unavailable}: {}) }); }, [error, loading, ekg.loading, missing, onStatusChange, total, unavailable]);

  const link = useCallback(async (definition: RequirementDefinition, kind: 'artifact' | 'document', recordId: string) => {
    const row = rows.find(candidate => candidate.key === definition.key); const flowItem = row?.relatedItems.find(item => item._id) || row?.relatedItems[0];
    setLinkingRecordId(`${kind}:${recordId}`); setError('');
    try {
      if (kind === 'document') {
        // Updating a booking document already reconciles the matching booking-flow
        // requirement on the API. Do not repeat that mutation or make the modal
        // wait for the much larger requirements/library bundle to reload.
        await bookingDocumentsApi.update(recordId, { bookingId });
        void load(true);
        return true;
      }
      await medicalArtifactsApi.update(recordId, { bookingId, retreatId, clientId } as Partial<MedicalArtifact>);
      if (flowItem?._id) await bookingFlowApi.updateItem(flowItem._id, { status: 'received', completedAt: new Date().toISOString(), metadata: { ...(flowItem.metadata || {}), linkedMedicalArtifactId: recordId, linkedMedicalArtifactIds: [recordId], linkedRequirementLibrary: 'medical_artifacts', linkedRequirementKey: definition.key } });
      ekg.reload(); await load(); return true;
    } catch (cause: any) { setError(requirementErrorMessage(cause, 'Unable to link the selected record.')); return false; }
    finally { setLinkingRecordId(''); }
  }, [bookingId, clientId, load, retreatId, rows]);

  return { rows, items, libraryArtifacts, libraryDocuments, libraryDocumentsLoading, loading, error, linkingRecordId, reload: () => { ekg.reload(); return load(); }, loadDocumentLibrary, link };
};
