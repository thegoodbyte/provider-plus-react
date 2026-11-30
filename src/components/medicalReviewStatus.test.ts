import {
  getMedicalReviewStatusLabel,
  getMedicalReviewStatusPresentation,
  compareMedicalReviewStatuses,
  isAdvisorEngagedMedicalReviewStatus,
  isFinalMedicalReviewStatus,
  isPendingMedicalReviewStatus,
  medicalReviewStatuses,
  medicalReviewStatusPriority,
  normalizeMedicalReviewStatus,
} from './medicalReviewStatus';

describe('medical review status policy', () => {
  it('normalizes API status values before comparing them', () => {
    expect(normalizeMedicalReviewStatus(' Pending ')).toBe('pending');
    expect(isPendingMedicalReviewStatus('IN_REVIEW')).toBe(true);
    expect(isPendingMedicalReviewStatus('approved')).toBe(false);
  });

  // PPVC-1095: isPendingMedicalReviewStatus is now the BROAD "not yet decided"
  // bucket -- not_sent/sent/pending (plus legacy in_review), used for gates like
  // "is there anything to reset/reassign". isAdvisorEngagedMedicalReviewStatus
  // is the NARROW companion -- exactly `pending` -- used for gates that need to
  // know the advisor is actively engaged right now (e.g. can they submit a
  // decision through the review-link route).
  describe('PPVC-1095: pre-decision lifecycle (not_sent -> sent -> pending)', () => {
    it('treats not_sent, sent and pending as the broad pre-decision bucket', () => {
      expect(isPendingMedicalReviewStatus('not_sent')).toBe(true);
      expect(isPendingMedicalReviewStatus('sent')).toBe(true);
      expect(isPendingMedicalReviewStatus('pending')).toBe(true);
      expect(isPendingMedicalReviewStatus('in_review')).toBe(true); // legacy/defensive
      expect(isPendingMedicalReviewStatus('approved')).toBe(false);
      expect(isPendingMedicalReviewStatus('wont_do')).toBe(false);
    });

    it('only treats the narrow "pending" status as advisor-engaged', () => {
      expect(isAdvisorEngagedMedicalReviewStatus('pending')).toBe(true);
      expect(isAdvisorEngagedMedicalReviewStatus('not_sent')).toBe(false);
      expect(isAdvisorEngagedMedicalReviewStatus('sent')).toBe(false);
      expect(isAdvisorEngagedMedicalReviewStatus('in_review')).toBe(false);
    });

    it('treats the six decision statuses, and only those, as final', () => {
      expect(isFinalMedicalReviewStatus('approved')).toBe(true);
      expect(isFinalMedicalReviewStatus('rejected')).toBe(true);
      expect(isFinalMedicalReviewStatus('caution')).toBe(true);
      expect(isFinalMedicalReviewStatus('needs_resubmission')).toBe(true);
      expect(isFinalMedicalReviewStatus('wont_do')).toBe(true);
      expect(isFinalMedicalReviewStatus('completed')).toBe(true);
      expect(isFinalMedicalReviewStatus('not_sent')).toBe(false);
      expect(isFinalMedicalReviewStatus('sent')).toBe(false);
      expect(isFinalMedicalReviewStatus('pending')).toBe(false);
    });

    it('exposes the reconciled, canonical filter option set (used by every admin status dropdown)', () => {
      expect(medicalReviewStatuses).toEqual([
        'not_sent', 'sent', 'pending', 'caution', 'needs_resubmission', 'approved', 'rejected', 'wont_do', 'completed',
      ]);
    });

    it('gives not_sent, sent and wont_do their own distinct badges', () => {
      const notSent = getMedicalReviewStatusPresentation('not_sent');
      const sent = getMedicalReviewStatusPresentation('sent');
      const pending = getMedicalReviewStatusPresentation('pending');
      const wontDo = getMedicalReviewStatusPresentation('wont_do');
      expect(notSent.badgeClass).toContain('gray');
      expect(sent.badgeClass).not.toBe(notSent.badgeClass);
      expect(sent.badgeClass).not.toBe(pending.badgeClass);
      expect(wontDo.badgeClass).not.toBe(getMedicalReviewStatusPresentation('completed').badgeClass);
      expect(wontDo).not.toMatchObject({ badgeClass: 'bg-gray-100 text-gray-700', rowClass: 'bg-white' }); // not the unknown-value fallback
    });

    it('does not crash on the retired awaiting_whatsapp value and gives it a sensible, non-fallback badge', () => {
      expect(() => getMedicalReviewStatusPresentation('awaiting_whatsapp')).not.toThrow();
      const presentation = getMedicalReviewStatusPresentation('awaiting_whatsapp');
      expect(presentation).not.toMatchObject({ badgeClass: 'bg-gray-100 text-gray-700', rowClass: 'bg-white' });
      expect(isPendingMedicalReviewStatus('awaiting_whatsapp')).toBe(false); // not a value new filters should primarily target
    });

    it('labels pending to reinforce the new "advisor opened it" meaning', () => {
      expect(getMedicalReviewStatusLabel('pending')).toMatch(/opened/i);
      expect(getMedicalReviewStatusLabel('not_sent')).toBe('Not sent');
      expect(getMedicalReviewStatusLabel('wont_do')).toMatch(/won.t do/i);
    });
  });

  it('orders the pre-decision lifecycle before completed decisions', () => {
    const statuses = ['completed', 'approved', 'not_sent', 'sent', 'pending', 'caution', 'in_review'];
    expect(statuses.sort((a, b) => medicalReviewStatusPriority(a) - medicalReviewStatusPriority(b)))
      .toEqual(['not_sent', 'sent', 'pending', 'in_review', 'caution', 'approved', 'completed']);
  });

  it('provides a comparator that places pending reviews first', () => {
    const reviews = [{ status: 'approved' }, { status: 'in_review' }, { status: 'pending' }];
    expect(reviews.sort((a, b) => compareMedicalReviewStatuses(a.status, b.status)).map((item) => item.status))
      .toEqual(['pending', 'in_review', 'approved']);
  });

  it('keeps pending blue and caution amber', () => {
    expect(getMedicalReviewStatusPresentation('pending').badgeClass).toContain('blue');
    expect(getMedicalReviewStatusPresentation('caution').badgeClass).toContain('amber');
    expect(getMedicalReviewStatusPresentation('pending').badgeClass)
      .not.toBe(getMedicalReviewStatusPresentation('caution').badgeClass);
  });

  it('uses a safe neutral presentation for unknown values', () => {
    expect(getMedicalReviewStatusPresentation('unexpected')).toMatchObject({
      badgeClass: 'bg-gray-100 text-gray-700',
      rowClass: 'bg-white',
      icon: 'clock',
    });
  });
});
