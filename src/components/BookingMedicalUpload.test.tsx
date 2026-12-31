import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BookingMedicalUpload from './BookingMedicalUpload';
import { bookingFlowApi, bloodPressureReadingsApi, medicalArtifactsApi, medicalReviewRequestsApi } from '../services/api';
import { usersApi } from '../services/usersApi';

jest.mock('../services/api', () => ({
  bookingFlowApi: { getItems: jest.fn(), generateForBooking: jest.fn() },
  bloodPressureReadingsApi: { getByClient: jest.fn(), update: jest.fn(), delete: jest.fn() },
  medicalArtifactsApi: { getForBooking: jest.fn(), getAll: jest.fn(), create: jest.fn(), uploadFiles: jest.fn(), delete: jest.fn() },
  medicalReviewRequestsApi: { createFromArtifact: jest.fn(), getByArtifact: jest.fn(), create: jest.fn() },
}));

jest.mock('../services/usersApi', () => ({
  usersApi: { getAll: jest.fn().mockResolvedValue({ data: [] }) },
}));

describe('BookingMedicalUpload loading state', () => {
  it('does not show missing EKG or liver files while artifact requests are pending', async () => {
    let resolveArtifacts!: (value: any) => void;
    const pendingArtifacts = new Promise((resolve) => { resolveArtifacts = resolve; });

    (bookingFlowApi.getItems as jest.Mock).mockResolvedValue({ data: [] });
    (bloodPressureReadingsApi.getByClient as jest.Mock).mockResolvedValue({ data: [] });
    (usersApi.getAll as jest.Mock).mockResolvedValue({ data: [] });
    (medicalArtifactsApi.getAll as jest.Mock).mockReturnValue(pendingArtifacts);
    (medicalArtifactsApi.getForBooking as jest.Mock).mockReturnValue(pendingArtifacts);
    (medicalReviewRequestsApi.getByArtifact as jest.Mock).mockResolvedValue({ data: [] });

    render(<MemoryRouter><BookingMedicalUpload bookingId="booking-1" bookingNumber="PP-100" clientId="client-1" retreatId="retreat-1" /></MemoryRouter>);

    expect(screen.getByText('Loading EKG files…')).toBeInTheDocument();
    expect(screen.getByText('Loading Liver Panel files…')).toBeInTheDocument();
    expect(screen.queryByText('No EKG file uploaded yet.')).not.toBeInTheDocument();
    expect(screen.queryByText('No Liver Panel file uploaded yet.')).not.toBeInTheDocument();
    expect(screen.queryByText('missing artifact')).not.toBeInTheDocument();

    resolveArtifacts({
      data: [{
        _id: 'artifact-1',
        bookingId: 'booking-1',
        artifactType: 'ekg',
        documentType: 'EKG',
        documentStage: 'entry',
        title: 'Entry EKG',
        files: [{ fileName: 'entry-ekg.pdf', size: 1200 }],
      }],
    });

    await waitFor(() => expect(screen.getByText(/entry-ekg\.pdf/)).toBeInTheDocument());
    expect(screen.queryByText('Loading EKG files…')).not.toBeInTheDocument();
    expect(screen.getByText('No Liver Panel file uploaded yet.')).toBeInTheDocument();
  });
});

it.each([true, false])('entry liver upload uses only the active advisor when review creation is %s', async createReview => {
  jest.clearAllMocks();
  (usersApi.getAll as jest.Mock).mockResolvedValue({ data: [
    { _id: 'advisor', firstName: 'Active', role: 'medical_advisor', isActive: true },
    { _id: 'inactive', firstName: 'Inactive', role: 'medical_advisor', isActive: false },
    { _id: 'staff', role: 'medical_staff', isActive: true },
  ] });
  (bookingFlowApi.getItems as jest.Mock).mockResolvedValue({ data: [] });
  (bloodPressureReadingsApi.getByClient as jest.Mock).mockResolvedValue({ data: [] });
  (medicalArtifactsApi.getForBooking as jest.Mock).mockResolvedValue({ data: [] });
  (medicalArtifactsApi.create as jest.Mock).mockResolvedValue({ data: { _id: 'doc', title: 'Entry liver' } });
  (medicalArtifactsApi.uploadFiles as jest.Mock).mockResolvedValue({ data: {} });
  (medicalReviewRequestsApi.createFromArtifact as jest.Mock).mockResolvedValue({ data: { assignedToUserId: 'advisor' } });
  const done = jest.fn();
  render(<MemoryRouter><BookingMedicalUpload hideRequiredDocumentCards bookingId="b" clientId="c" retreatId="r"
    uploadRequest={{ stage: 'entry', documentType: 'Liver', key: 1 }} onUploadComplete={done} /></MemoryRouter>);
  const advisor = await screen.findByLabelText('Medical advisor (required)');
  await waitFor(() => expect(advisor).toHaveValue('advisor'));
  expect(advisor.querySelectorAll('option')).toHaveLength(2);
  if (!createReview) fireEvent.click(screen.getByLabelText('Create medical review request'));
  fireEvent.change(screen.getByLabelText('Files'), { target: { files: [new File(['test'], 'sample.pdf')] } });
  fireEvent.click(screen.getByRole('button', { name: 'Upload' }));
  await waitFor(() => expect(done).toHaveBeenCalled());
  if (createReview) expect(medicalReviewRequestsApi.createFromArtifact).toHaveBeenCalledWith(
    'doc', 'liver_panel_review', expect.objectContaining({ assignedToUserId: 'advisor' }));
  else expect(medicalReviewRequestsApi.createFromArtifact).not.toHaveBeenCalled();
});
