import type { MedicalArtifact } from '../types';

type Classification = Pick<MedicalArtifact, 'artifactType' | 'documentStage' | 'documentType'>;

// Older edits changed documentType alone. Only resolve the two entry tests.
export function effectiveArtifactType(item: Classification) {
  if (item.documentStage && item.documentStage !== 'entry') return item.artifactType;
  if (item.artifactType && !['ekg', 'liver_panel'].includes(item.artifactType)) return item.artifactType;
  if (item.documentType === 'Liver') return 'liver_panel';
  if (item.documentType === 'EKG') return 'ekg';
  return item.artifactType;
}

export function reviewTypeMismatch(item: Classification, requestType?: string) {
  const type = effectiveArtifactType(item);
  if (type === 'liver_panel' && requestType === 'ekg_review') return 'Current document: Liver Panel. Original review: EKG.';
  if (type === 'ekg' && requestType === 'liver_panel_review') return 'Current document: EKG. Original review: Liver Panel.';
  return '';
}
