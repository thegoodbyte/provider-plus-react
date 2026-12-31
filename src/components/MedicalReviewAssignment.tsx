import React, { useState } from 'react';
import { MedicalReviewRequest } from '../types';
import { User } from '../services/usersApi';
import { medicalReviewRequestsApi } from '../services/api';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import AppleButton from './AppleButton';

export function MedicalReviewAssignment({
  request,
  advisors,
  role,
  onSaved,
}: {
  request: MedicalReviewRequest;
  advisors: User[];
  role: string;
  onSaved: (review: MedicalReviewRequest) => void;
}) {
  const [selected, setSelected] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  if (
    !['admin', 'medical_staff'].includes(role) ||
    !request._id ||
    request.assignedToUserId ||
    request.reviewDecision ||
    request.advisorAnswer ||
    request.reviewedAt ||
    !['not_sent', 'sent', 'pending', 'in_review'].includes(request.status)
  )
    return null;

  const choices = advisors.filter(
    (user) => user.role === 'medical_advisor' && user.isActive !== false,
  );
  const id = request._id;
  const save = async () => {
    if (saving || !choices.some((user) => user._id === selected)) return;
    setSaving(true);
    setError('');
    try {
      const { data } = await medicalReviewRequestsApi.assignAdvisor(
        id,
        selected,
        request.updatedAt,
      );
      onSaved(data);
    } catch (e) {
      setError(
        apiErrorMessage(
          e,
          'Could not assign the advisor. Refresh the review and try again.',
        ),
      );
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="my-3 rounded-lg border border-slate-200 bg-white p-3">
      <label htmlFor="review-advisor" className="block text-sm font-semibold">
        Medical advisor
      </label>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select
          id="review-advisor"
          className="min-w-0 max-w-full rounded-lg border border-slate-300 p-2"
          disabled={saving || !choices.length}
          value={selected}
          onChange={(event) => {
            setSelected(event.target.value);
            setError('');
          }}
        >
          <option value="">
            {choices.length
              ? 'Select an advisor'
              : 'No active advisors available'}
          </option>
          {choices.map((user) => (
            <option key={user._id} value={user._id}>
              {[user.firstName, user.lastName].filter(Boolean).join(' ') ||
                user.email}
            </option>
          ))}
        </select>
        <AppleButton
          type="button"
          disabled={saving || !selected}
          onClick={save}
        >
          {saving ? 'Assigning…' : 'Assign advisor'}
        </AppleButton>
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
