jest.mock('./MedicalReviewBookingLink', () => () => null);
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import MedicalReviewRequestsPage from './MedicalReviewRequestsPage';
import { medicalReviewRequestsApi, usersApi } from '../services/api';
import { useAuth } from '../context/AuthContext';

jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn() }));
jest.mock('../services/api', () => ({
  medicalArtifactsApi: {},
  medicalReviewRequestsApi: { update: jest.fn(), review: jest.fn(), getAll: jest.fn(), getQueue: jest.fn(), getContext: jest.fn(), getAccessLinks: jest.fn(), getClientMessages: jest.fn() },
  usersApi: { findAll: jest.fn() },
}));

// PPVC-1095: "Reset review" (an admin-only action in the detail view's "More
// actions" menu) is disabled when there's nothing to reset -- no decision has
// been recorded yet. That gate used to check the literal old status ===
// 'pending' (which, pre-PPVC-1095, was also the creation default, so it
// happened to cover "nothing has happened yet" too). Now that 'pending'
// specifically means "advisor opened the review link", the gate must use the
// BROAD not_sent/sent/pending pre-decision bucket instead, or a freshly
// created (not_sent) or just-delivered (sent) request's Reset review button
// would incorrectly be enabled.
const renderDetailView = async (request: any) => {
  (useAuth as jest.Mock).mockReturnValue({ user: { role: 'admin', email: 'staff@example.invalid' } });
  (medicalReviewRequestsApi.getAll as jest.Mock).mockResolvedValue({ data: [request] });
  (medicalReviewRequestsApi.getContext as jest.Mock).mockResolvedValue({ data: { artifacts: { all: [] } } });
  (medicalReviewRequestsApi.getAccessLinks as jest.Mock).mockResolvedValue({ data: [] });
  (medicalReviewRequestsApi.getClientMessages as jest.Mock).mockResolvedValue({ data: { messages: [], skippedNotifications: [] } });
  (usersApi.findAll as jest.Mock).mockResolvedValue({ data: [] });
  render(<MemoryRouter initialEntries={[`/admin/medical-review-requests/${request._id}`]}><Routes><Route path='/admin/medical-review-requests/:id' element={<MedicalReviewRequestsPage />} /></Routes></MemoryRouter>);
  await screen.findByLabelText('More actions');
  fireEvent.click(screen.getByLabelText('More actions'));
  return screen.findByRole('menuitem', { name: /Reset review/ });
};

it.each(['not_sent', 'sent', 'pending'])('disables Reset review for an undecided %s request', async (status) => {
  const resetButton = await renderDetailView({ _id: `mrr-${status}`, display_id: 1, status, requestType: 'ekg_review', clientId: { _id: 'client', firstName: 'Test', lastName: 'Client' }, artifactIds: [] });
  expect(resetButton).toBeDisabled();
});

it('enables Reset review once a decision has actually been recorded', async () => {
  const resetButton = await renderDetailView({ _id: 'mrr-approved', display_id: 2, status: 'approved', reviewDecision: 'OK', requestType: 'ekg_review', clientId: { _id: 'client', firstName: 'Test', lastName: 'Client' }, artifactIds: [] });
  expect(resetButton).toBeEnabled();
});
