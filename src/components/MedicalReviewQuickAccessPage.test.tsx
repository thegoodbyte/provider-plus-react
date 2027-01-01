import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import MedicalReviewQuickAccessPage from './MedicalReviewQuickAccessPage';
import { medicalReviewRequestsApi } from '../services/api';

jest.mock('../services/api', () => ({
  medicalReviewRequestsApi: {
    getQuickAccess: jest.fn(),
    submitQuickAccessDecision: jest.fn(),
  },
}));

jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useParams: () => ({ reviewLabel: 'mrr-1245', token: 'synthetic-token' }),
}));

const api = medicalReviewRequestsApi as jest.Mocked<typeof medicalReviewRequestsApi>;

const request: any = {
  _id: 'request-1',
  display_id: 1245,
  requestType: 'liver_panel_review',
  status: 'pending',
  clientId: { firstName: 'Ewa', lastName: 'Franus' },
  retreatId: { code: 'NOV-29' },
};

const imageArtifacts: any = [
  {
    _id: 'artifact-1',
    title: 'Entry EKG',
    files: [
      { fileName: 'ekg-1.jpg', url: 'https://files.example.invalid/ekg-1.jpg', mimeType: 'image/jpeg' },
      { fileName: 'ekg-2.jpg', url: 'https://files.example.invalid/ekg-2.jpg', mimeType: 'image/jpeg' },
      { fileName: 'ekg-3.jpg', url: 'https://files.example.invalid/ekg-3.jpg', mimeType: 'image/jpeg' },
    ],
  },
];

const getSubmitButton = () => screen.getByRole('button', { name: /Choose a decision|Submit review|Submitting/ });

describe('MedicalReviewQuickAccessPage', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('loads the record and renders client, request type, retreat and status', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request, artifacts: imageArtifacts } } as any);
    render(<MedicalReviewQuickAccessPage />);
    expect(await screen.findByText('Ewa Franus')).toBeInTheDocument();
    expect(screen.getByText('Gender: Not recorded')).toBeInTheDocument();
    expect(screen.getAllByText('Liver Panel Review').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Retreat NOV-29').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Awaiting review').length).toBeGreaterThan(0);
    expect(api.getQuickAccess).toHaveBeenCalledWith('1245', 'synthetic-token');
  });

  it('shows a generic error screen instead of the review form when the link is invalid', async () => {
    api.getQuickAccess.mockRejectedValue({ response: { status: 404, data: { message: 'Medical review link is invalid or expired' } } });
    render(<MedicalReviewQuickAccessPage />);
    expect(await screen.findByText("This link can't be opened")).toBeInTheDocument();
    expect(screen.getByText('Medical review link is invalid or expired')).toBeInTheDocument();
    const recovery = screen.getByRole('link', {name:'Open my pending reviews'});
    expect(recovery).toHaveAttribute('href', '/medical/medical-dashboard');
    expect(recovery).toHaveAttribute('referrerpolicy', 'no-referrer');
    expect(screen.queryByText('No decision yet')).not.toBeInTheDocument();
  });

  it('renders the empty-documents state when there are no artifacts', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request, artifacts: [] } } as any);
    render(<MedicalReviewQuickAccessPage />);
    expect(await screen.findByText('No documents are attached to this request.')).toBeInTheDocument();
  });

  it('renders all 5 decision options with icon, label and description, each selectable', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request, artifacts: [] } } as any);
    render(<MedicalReviewQuickAccessPage />);
    await screen.findByText('Your decision');

    const expected: Array<[string, string]> = [
      ['OK', 'Approved — clear to proceed'],
      ['Caution', 'Approved with conditions'],
      ['Declined', 'Not safe to attend'],
      ['Need more info', 'Ask client for more documents'],
      ['Will not do', 'Pass to another advisor'],
    ];
    expected.forEach(([label, description]) => {
      expect(screen.getByText(label)).toBeInTheDocument();
      expect(screen.getByText(description)).toBeInTheDocument();
    });

    const okButton = screen.getByText('OK').closest('button') as HTMLElement;
    fireEvent.click(okButton);
    expect(okButton).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps the footer button inert as "Choose a decision" until a decision is picked, then requires notes', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request, artifacts: [] } } as any);
    render(<MedicalReviewQuickAccessPage />);
    expect(await screen.findByText('No decision yet')).toBeInTheDocument();

    fireEvent.click(screen.getByText('OK').closest('button') as HTMLElement);
    expect(await screen.findByText('OK selected')).toBeInTheDocument();
    const submit = getSubmitButton();
    expect(submit).toHaveTextContent('Submit review');
    expect(submit).toBeDisabled();

    const notes = screen.getByLabelText('Notes');
    notes.scrollIntoView = jest.fn();
    fireEvent.click(screen.getByRole('button', { name: 'Add notes' }));
    expect(notes).toHaveFocus();
    expect(notes.scrollIntoView).toHaveBeenCalledWith({ block: 'center' });
    fireEvent.change(notes, { target: { value: 'A' } });
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Looks fine' } });
    expect(submit).toBeEnabled();
  });

  it('submits a normal decision with reviewDecision and medicalStaffNotes only, then shows the confirmation screen', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request, artifacts: [] } } as any);
    api.submitQuickAccessDecision.mockResolvedValue({ data: { ...request, reviewDecision: 'caution' } } as any);
    render(<MedicalReviewQuickAccessPage />);
    fireEvent.click(await screen.findByText('Caution').then((el) => el.closest('button') as HTMLElement));
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Mild elevation, monitor' } });
    fireEvent.click(getSubmitButton());
    await waitFor(() => expect(api.submitQuickAccessDecision).toHaveBeenCalledWith('1245', 'synthetic-token', {
      reviewDecision: 'caution', medicalStaffNotes: 'Mild elevation, monitor',
    }));
    expect(await screen.findByText('Thank you')).toBeInTheDocument();
    expect(screen.getByText('Your answer has been recorded for administrator confirmation.')).toBeInTheDocument();
  });

  it('reveals the WONT_DO reason field only when Will not do is selected, requiring a note only for "other"', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request, artifacts: [] } } as any);
    render(<MedicalReviewQuickAccessPage />);
    await screen.findByText('Your decision');
    expect(screen.queryByLabelText('Why are you passing this along?')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Will not do').closest('button') as HTMLElement);
    const reasonSelect = await screen.findByLabelText('Why are you passing this along?');
    const submit = getSubmitButton();
    expect(submit).toBeDisabled();

    fireEvent.change(reasonSelect, { target: { value: 'not_relevant' } });
    expect(submit).toBeEnabled();
    expect(screen.queryByLabelText('Explain why this will not be done')).not.toBeInTheDocument();

    fireEvent.change(reasonSelect, { target: { value: 'other' } });
    expect(submit).toBeDisabled();
    const noteField = screen.getByLabelText('Explain why this will not be done');
    fireEvent.change(noteField, { target: { value: 'A' } });
    expect(submit).toBeDisabled();
    fireEvent.change(noteField, { target: { value: 'Pass to Dr. Nowak' } });
    expect(submit).toBeEnabled();
  });

  it('submits WONT_DO with wontDoReason/wontDoNote plus medicalStaffNotes', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request, artifacts: [] } } as any);
    api.submitQuickAccessDecision.mockResolvedValue({ data: { ...request, reviewDecision: 'WONT_DO' } } as any);
    render(<MedicalReviewQuickAccessPage />);
    fireEvent.click(await screen.findByText('Will not do').then((el) => el.closest('button') as HTMLElement));
    fireEvent.change(screen.getByLabelText('Why are you passing this along?'), { target: { value: 'other' } });
    fireEvent.change(screen.getByLabelText('Explain why this will not be done'), { target: { value: 'Pass to Dr. Nowak, out of my scope' } });
    fireEvent.click(getSubmitButton());
    await waitFor(() => expect(api.submitQuickAccessDecision).toHaveBeenCalledWith('1245', 'synthetic-token', {
      reviewDecision: 'WONT_DO',
      medicalStaffNotes: "Won't do: other",
      wontDoReason: 'other',
      wontDoNote: 'Pass to Dr. Nowak, out of my scope',
    }));
    expect(await screen.findByText('Thank you')).toBeInTheDocument();
  });

  it('shows a distinct message when the link is no longer valid for the reviewer', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request, artifacts: [] } } as any);
    api.submitQuickAccessDecision.mockRejectedValue({ response: { status: 403, data: { message: 'Forbidden' } } });
    render(<MedicalReviewQuickAccessPage />);
    fireEvent.click(await screen.findByText('Declined').then((el) => el.closest('button') as HTMLElement));
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'Needs escalation' } });
    fireEvent.click(getSubmitButton());
    expect(await screen.findByText(/no longer valid for the assigned reviewer/)).toBeInTheDocument();
    expect(screen.queryByText('Thank you')).not.toBeInTheDocument();
  });

  it('renders multiple image files with working prev/next navigation and thumbnail selection', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request, artifacts: imageArtifacts } } as any);
    render(<MedicalReviewQuickAccessPage />);
    expect(await screen.findByText('1 of 3 images')).toBeInTheDocument();
    expect(screen.getByText('ekg-1.jpg')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Next file'));
    expect(await screen.findByText('2 of 3 images')).toBeInTheDocument();
    expect(screen.getByText('ekg-2.jpg')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Previous file'));
    expect(await screen.findByText('1 of 3 images')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Show ekg-3.jpg'));
    expect(await screen.findByText('3 of 3 images')).toBeInTheDocument();
    expect(screen.getByText('ekg-3.jpg')).toBeInTheDocument();
  });

  it('opens and closes the "Tap to enlarge" lightbox', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request, artifacts: imageArtifacts } } as any);
    render(<MedicalReviewQuickAccessPage />);
    fireEvent.click(await screen.findByText('Tap to enlarge'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByAltText('ekg-1.jpg')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Close enlarged image'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  // PPVC-1091 regression coverage
  it('closes the lightbox via the Escape key', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request, artifacts: imageArtifacts } } as any);
    render(<MedicalReviewQuickAccessPage />);
    fireEvent.click(await screen.findByText('Tap to enlarge'));
    await screen.findByRole('dialog');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes the lightbox by tapping the enlarged image itself, not just the small close button', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request, artifacts: imageArtifacts } } as any);
    render(<MedicalReviewQuickAccessPage />);
    fireEvent.click(await screen.findByText('Tap to enlarge'));
    const dialog = await screen.findByRole('dialog');

    fireEvent.click(within(dialog).getByAltText('ekg-1.jpg'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('deselects a decision when clicking it again, and shows a Reset selection control', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request, artifacts: [] } } as any);
    render(<MedicalReviewQuickAccessPage />);
    await screen.findByText('Your decision');
    expect(screen.queryByText('Reset selection')).not.toBeInTheDocument();

    const okButton = screen.getByText('OK').closest('button') as HTMLElement;
    fireEvent.click(okButton);
    expect(okButton).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByText('OK selected')).toBeInTheDocument();
    expect(screen.getByText('Reset selection')).toBeInTheDocument();

    fireEvent.click(okButton);
    expect(okButton).toHaveAttribute('aria-pressed', 'false');
    expect(await screen.findByText('No decision yet')).toBeInTheDocument();
    expect(screen.queryByText('Reset selection')).not.toBeInTheDocument();
  });

  it('Reset selection clears the decision, notes, and any WONT_DO sub-fields', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request, artifacts: [] } } as any);
    render(<MedicalReviewQuickAccessPage />);
    fireEvent.click(await screen.findByText('Will not do').then((el) => el.closest('button') as HTMLElement));
    fireEvent.change(screen.getByLabelText('Why are you passing this along?'), { target: { value: 'other' } });
    fireEvent.change(screen.getByLabelText('Explain why this will not be done'), { target: { value: 'Pass to Dr. Nowak' } });

    fireEvent.click(screen.getByText('Reset selection'));
    expect(await screen.findByText('No decision yet')).toBeInTheDocument();
    expect(screen.queryByLabelText('Why are you passing this along?')).not.toBeInTheDocument();

    // Picking WONT_DO again afterward must not carry over the old reason/note.
    fireEvent.click(screen.getByText('Will not do').closest('button') as HTMLElement);
    expect((screen.getByLabelText('Why are you passing this along?') as HTMLSelectElement).value).toBe('');
  });

  it('switching from WONT_DO to a different decision clears the WONT_DO sub-fields without a separate reset', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request, artifacts: [] } } as any);
    render(<MedicalReviewQuickAccessPage />);
    fireEvent.click(await screen.findByText('Will not do').then((el) => el.closest('button') as HTMLElement));
    fireEvent.change(screen.getByLabelText('Why are you passing this along?'), { target: { value: 'other' } });
    fireEvent.change(screen.getByLabelText('Explain why this will not be done'), { target: { value: 'Pass to Dr. Nowak' } });

    fireEvent.click(screen.getByText('OK').closest('button') as HTMLElement);
    expect(screen.queryByLabelText('Why are you passing this along?')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Will not do').closest('button') as HTMLElement);
    expect((screen.getByLabelText('Why are you passing this along?') as HTMLSelectElement).value).toBe('');
  });

  // PPVC-1109: the link is stable/reusable, so reopening it after the advisor
  // already answered must never look identical to an unreviewed request --
  // that's what drove an advisor to resubmit reviews she'd already done.
  it('shows the previously recorded answer instead of a blank form when advisorAnswer already exists', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request: {
      ...request,
      advisorAnswer: { decision: 'caution', notes: 'Mild elevation, monitor', answeredAt: '2026-11-05T10:00:00.000Z', answeredBy: 'Saeeda Lakhani', actorUserId: 'advisor-1' },
    }, artifacts: [] } } as any);
    render(<MedicalReviewQuickAccessPage />);

    expect(await screen.findByText('You already reviewed this')).toBeInTheDocument();
    expect(screen.getByText('Caution')).toBeInTheDocument();
    expect(screen.getByText('Mild elevation, monitor')).toBeInTheDocument();
    expect(screen.getByText(/It is awaiting administrator confirmation\./)).toBeInTheDocument();
    expect(screen.getByText(/Already submitted/)).toBeInTheDocument();

    // No form, no submit button, and no resubmission possible.
    expect(screen.queryByText('Your decision')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('Notes')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Submit review|Choose a decision/ })).not.toBeInTheDocument();
    expect(api.submitQuickAccessDecision).not.toHaveBeenCalled();
  });

  it('shows a WONT_DO reason/note in the already-answered summary', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request: {
      ...request,
      advisorAnswer: { decision: 'WONT_DO', notes: "Won't do: other", wontDoReason: 'other', wontDoNote: 'Pass to Dr. Nowak', answeredAt: '2026-11-05T10:00:00.000Z', answeredBy: 'Saeeda Lakhani', actorUserId: 'advisor-1' },
    }, artifacts: [] } } as any);
    render(<MedicalReviewQuickAccessPage />);

    await screen.findByText('You already reviewed this');
    expect(screen.getByText('Will not do')).toBeInTheDocument();
    expect(screen.getByText('Reason: Other (explain below)')).toBeInTheDocument();
    expect(screen.getByText('Pass to Dr. Nowak')).toBeInTheDocument();
  });

  it('tells the advisor staff has finalized the review once reviewDecision is set', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request: {
      ...request,
      reviewDecision: 'caution',
      advisorAnswer: { decision: 'caution', notes: 'Mild elevation, monitor', answeredAt: '2026-11-05T10:00:00.000Z', answeredBy: 'Saeeda Lakhani', actorUserId: 'advisor-1' },
    }, artifacts: [] } } as any);
    render(<MedicalReviewQuickAccessPage />);

    await screen.findByText('You already reviewed this');
    expect(screen.getByText(/Staff has finalized this review\./)).toBeInTheDocument();
  });

  it('offers a "Back to images" link on the decision card to scroll back to the viewer', async () => {
    api.getQuickAccess.mockResolvedValue({ data: { request, artifacts: imageArtifacts } } as any);
    Element.prototype.scrollIntoView = jest.fn();
    render(<MedicalReviewQuickAccessPage />);
    await screen.findByText('Your decision');

    const backLink = screen.getByText('↑ Back to images');
    fireEvent.click(backLink);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
  });
});
