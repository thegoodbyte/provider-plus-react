import type { Client } from '../types';

export function medicalReviewGender(client?: Client | string | null): string {
  if (!client || typeof client === 'string') return 'Not recorded';
  const value = String(client.gender || client.screeningData?.gender || '').trim().toLowerCase();
  switch (value) {
    case 'female': return 'Female';
    case 'male': return 'Male';
    case 'other': return 'Other';
    case 'prefer-not-to-say': return 'Prefer not to say';
    default: return 'Not recorded';
  }
}
