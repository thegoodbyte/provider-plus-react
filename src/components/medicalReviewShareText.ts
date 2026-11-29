import { MedicalReviewRequest } from '../types';

const reviewTypes: Record<string, string> = {
  ekg: 'EKG', ecg: 'EKG', ekg_review: 'EKG', ceremony_ekg_review: 'EKG',
  liver: 'LIVER', liver_panel: 'LIVER', liver_panel_review: 'LIVER',
  both: 'EKG+LIVER', meds: 'MEDICATIONS', medications: 'MEDICATIONS', medications_review: 'MEDICATIONS',
  bp: 'BP', blood_pressure_review: 'BP', questionnaire: 'QUESTIONNAIRE', questionnaire_review: 'QUESTIONNAIRE',
  food_review: 'FOOD', medical_question: 'QUESTION', general_clearance: 'GENERAL_CLEARANCE',
};
const namePart = (value: unknown): string => typeof value === 'string'
  ? value.normalize('NFC').trim().replace(/[^\p{L}\p{M}\p{N}'’\-]+/gu, '_').replace(/^_+|_+$/g, '') : '';
const idOf = (client: any): string => typeof client === 'string' ? client : String(client?._id || '');

/** Only verified client fields are eligible. An unpopulated ID is never a name. */
export function medicalReviewShareMessage(request: MedicalReviewRequest, url: string, contextClient?: any): string {
  const clientId = idOf(request.clientId);
  const populated = request.clientId && typeof request.clientId === 'object' ? request.clientId : undefined;
  const context = clientId && idOf(contextClient) === clientId ? contextClient : undefined;
  const client: any = [context, populated].find((value: any) => value && (namePart(value.firstName || value.fname) || namePart(value.lastName || value.lname)));
  const first = namePart(client?.firstName || client?.fname), last = namePart(client?.lastName || client?.lname);
  const name = first || last ? `${first || 'UNKNOWN'}.${last || 'UNKNOWN'}` : 'NAME_UNAVAILABLE';
  const number = /^[1-9]\d*$/.test(String(request.display_id || '')) ? String(request.display_id) : 'UNKNOWN';
  const type = reviewTypes[String(request.requestType || '').trim().toLowerCase()] || reviewTypes[String(request.documentType || '').trim().toLowerCase()] || 'REVIEW';
  return `MRR-${number}_${type}_${name}\n${url}`;
}
