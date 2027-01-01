import React, { useState } from 'react';
import { medicalReviewRequestsApi } from '../services/api';
import type { User } from '../services/usersApi';
import type { MedicalReviewGroup, Retreat } from '../types';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import AppleButton from './AppleButton';
import { groupMatchesRetreat } from './MedicalReviewRequestEditorPage.helpers';
import { Modal } from './ui';

interface Props {
  retreatId: string;
  retreat?: Retreat;
  reviewers: User[];
  reviewerId: string;
  onClose: () => void;
  onSelect: (groups: MedicalReviewGroup[], packetId: string, reviewer?: User) => void;
}

export const reviewerName = (user: User) =>
  [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email;

export default function CreateRetreatPacketModal({ retreatId, retreat, reviewers, reviewerId, onClose, onSelect }: Props) {
  const name = retreat?.retreatCode || retreat?.code || retreat?.name || retreatId;
  const [title, setTitle] = useState(name);
  const [endDate, setEndDate] = useState(() => {
    const end = retreat?.endDate || retreat?.dates?.endDate;
    return end instanceof Date ? end.toISOString().slice(0, 10) : String(end || '').slice(0, 10);
  });
  const [advisorId, setAdvisorId] = useState(reviewerId);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const advisor = reviewers.find(user => user._id === advisorId);
  const field = 'mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2';

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving || !advisor || !endDate) return;
    setSaving(true);
    setError('');
    try {
      // A previous attempt may have succeeded even if its response was lost.
      const { data: groups } = await medicalReviewRequestsApi.getGroups();
      const existing = groups.find(group => group.groupType === 'retreat' && groupMatchesRetreat(group, retreatId, retreat));
      if (existing?._id) {
        onSelect(groups, existing._id, reviewers.find(user => user._id === existing.reviewerUserId));
        return;
      }
      const { data: packet } = await medicalReviewRequestsApi.createGroup({
        groupType: 'retreat', retreatId, reviewerUserId: advisorId, endDate,
        title: title.trim() || undefined, reviewRequestIds: [],
      });
      if (!packet?._id) throw new Error('Missing packet ID');
      onSelect([...groups, packet], packet._id, advisor);
    } catch (reason) {
      setError(apiErrorMessage(reason, 'Could not confirm packet creation. Try again to check for an existing packet before saving.'));
      setSaving(false);
    }
  };

  return (
    <Modal open onClose={() => { if (!saving) onClose(); }} title="Create retreat packet"
      footer={<>
        <AppleButton variant="secondary" disabled={saving} onClick={onClose}>Cancel</AppleButton>
        <AppleButton type="submit" form="create-retreat-packet" loading={saving} disabled={saving || !advisor || !endDate}>Create packet</AppleButton>
      </>}>
      <form id="create-retreat-packet" onSubmit={save} className="space-y-4 text-sm">
        <p>Retreat <strong>{name}</strong></p>
        <label className="block">Packet title
          <input className={field} value={title} onChange={event => setTitle(event.target.value)} />
        </label>
        <label className="block">Packet reviewer
          <select className={field} required value={advisorId} disabled={!!reviewerId} onChange={event => setAdvisorId(event.target.value)}>
            <option value="">Select a reviewer</option>
            {reviewers.map(user => <option key={user._id} value={user._id}>{reviewerName(user)}</option>)}
          </select>
        </label>
        {!reviewers.length && <p role="alert">No active medical reviewers are available.</p>}
        <label className="block">Packet end date
          <input type="date" required className={field} value={endDate} onChange={event => setEndDate(event.target.value)} />
        </label>
        <p className="text-gray-600">This selects the packet for your draft. You can review the request before submitting it.</p>
        {error && <p role="alert" className="text-red-700">{error}</p>}
      </form>
    </Modal>
  );
}
