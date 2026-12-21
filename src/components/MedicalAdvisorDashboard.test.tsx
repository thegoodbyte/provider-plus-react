import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MedicalAdvisorDashboard from './MedicalAdvisorDashboard';
import { medicalReviewRequestsApi } from '../services/api';
import { useAuth } from '../context/AuthContext';

jest.mock('../services/api', () => ({
  medicalReviewRequestsApi: { getQueue: jest.fn() },
}));
jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn() }));

const mock = (fn: unknown) => fn as jest.Mock;

const requests = [
  { _id: 'r1', display_id: 101, status: 'pending', requestType: 'ekg', clientId: { firstName: 'Anna', lastName: 'Test' }, retreatId: { name: 'Spring Retreat' }, requestedAt: '2026-10-01T00:00:00Z' },
  { _id: 'r2', display_id: 102, status: 'approved', requestType: 'blood_pressure', clientId: { firstName: 'Ben', lastName: 'Example' }, retreatId: { name: 'Fall Retreat' }, requestedAt: '2026-10-02T00:00:00Z' },
];

// PPVC-1006: this page previously used an entirely bespoke MedicalAdvisorDashboard.css
// namespace (stat cards, filter tabs, review cards) with no shared kit usage at all.
describe('MedicalAdvisorDashboard (PPVC-1006)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mock(medicalReviewRequestsApi.getQueue).mockResolvedValue({ data: requests });
    mock(useAuth).mockReturnValue({ user: { role: 'admin', firstName: 'Admin' } });
  });

  const renderPage = () => render(<MemoryRouter><MedicalAdvisorDashboard /></MemoryRouter>);

  it('shows stat tiles and the open review inside the shared Card surface', async () => {
    const { container } = renderPage();
    await screen.findByText('Anna Test');
    expect(screen.queryByText('Ben Example')).not.toBeInTheDocument();
    expect(container.querySelectorAll('.border-apple-gray-200.shadow-apple-sm').length).toBeGreaterThan(0);
  });

  it('filters the review list by clicking a stat tile', async () => {
    renderPage();
    await screen.findByText('Anna Test');
    fireEvent.click(screen.getByRole('button', { name: /Approved \/ OK/ }));
    await waitFor(() => expect(screen.queryByText('Anna Test')).not.toBeInTheDocument());
    expect(screen.getByText('Ben Example')).toBeInTheDocument();
  });

  it('shows all unanswered deliveries when the advisor signs in without a usable link', async () => {
    mock(useAuth).mockReturnValue({user:{role:'medical_advisor'}});
    const rows = ['pending','sent','in_review','awaiting_whatsapp','not_sent','pending','sent','pending'].map((status,i) => ({
      ...requests[0], status, display_id: 1608+i, _id: String(i),
      advisorAnswer: i===5 ? {decision:'OK'} : null, reviewDecision: i===6 ? 'OK' : null,
      reviewMethod: i===7 ? 'direct' : 'review_link',
    }));
    mock(medicalReviewRequestsApi.getQueue).mockResolvedValue({data:rows});
    renderPage();
    await screen.findByText('#1608');
    for (const id of [1608,1609,1610,1611]) expect(screen.getByText('#'+id)).toBeVisible();
    for (const id of [1612,1613,1614,1615]) expect(screen.queryByText('#'+id)).toBeNull();
  });

  it('does not claim the advisor is caught up when the queue fails', async () => {
    mock(useAuth).mockReturnValue({user:{role:'medical_advisor'}});
    mock(medicalReviewRequestsApi.getQueue).mockRejectedValueOnce(new Error('offline'));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load');
    expect(screen.queryByText(/caught up/)).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'Refresh'}));
    expect(await screen.findByText('Anna Test')).toBeVisible();
  });

  it('refreshes the queue on demand', async () => {
    renderPage();
    await screen.findByText('Anna Test');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(medicalReviewRequestsApi.getQueue).toHaveBeenCalledTimes(2));
  });

  it('shows an empty state when no reviews match the current filter', async () => {
    mock(medicalReviewRequestsApi.getQueue).mockResolvedValue({ data: [] });
    renderPage();
    expect(await screen.findByText(/No medical review requests match this view\.|You are all caught up/)).toBeInTheDocument();
  });
});
