import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import MedicalReviewRequestEditorPage from './MedicalReviewRequestEditorPage';
import { clientsApi, communicationsApi, medicalArtifactsApi, medicalReviewRequestsApi, medicalTrackingApi, retreatsApi } from '../services/api';
import { usersApi } from '../services/usersApi';

let mockUser: any = { role: 'admin' };
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: mockUser }) }));
jest.mock('../services/api', () => ({
  medicalTrackingApi: { getAll: jest.fn() },
  clientsApi: { getAll: jest.fn() },
  retreatsApi: { getAll: jest.fn() },
  medicalArtifactsApi: { getOne: jest.fn(), getAll: jest.fn() },
  medicalReviewRequestsApi: { createGroup: jest.fn(), getGroups: jest.fn(), getNextDisplayId: jest.fn(), getRequestTypes: jest.fn(), getOne: jest.fn(), downloadForWhatsapp: jest.fn() },
  communicationsApi: { getSettings: jest.fn() },
}));
jest.mock('../services/usersApi', () => ({ usersApi: { getAll: jest.fn() } }));

const record: any = {
  _id: 'mrr-1', display_id: 5001, status: 'pending', requestType: 'ekg_review',
  medicalTrackingId: '', clientId: 'client-1', retreatId: '', artifactIds: [],
};

beforeEach(() => {
  mockUser = { role: 'admin' };
  jest.clearAllMocks();
  (medicalTrackingApi.getAll as jest.Mock).mockResolvedValue({ data: [] });
  (clientsApi.getAll as jest.Mock).mockResolvedValue({ data: [{ _id: 'client-1', firstName: 'Test', lastName: 'Client' }] });
  (retreatsApi.getAll as jest.Mock).mockResolvedValue({ data: [] });
  (medicalReviewRequestsApi.getGroups as jest.Mock).mockResolvedValue({ data: [] });
  (medicalReviewRequestsApi.getNextDisplayId as jest.Mock).mockResolvedValue({ data: 5001 });
  (usersApi.getAll as jest.Mock).mockResolvedValue({ data: [] });
  (medicalReviewRequestsApi.getRequestTypes as jest.Mock).mockResolvedValue({ data: [{ key: 'ekg_review', label: 'EKG review' }] });
  (communicationsApi.getSettings as jest.Mock).mockResolvedValue({ data: {} });
  (medicalReviewRequestsApi.getOne as jest.Mock).mockResolvedValue({ data: record });
  (medicalArtifactsApi.getAll as jest.Mock).mockResolvedValue({ data: [] });
});

const mountEdit = () => render(
  <MemoryRouter initialEntries={['/admin/medical-review-requests/mrr-1']}>
    <Routes><Route path="/admin/medical-review-requests/:id" element={<MedicalReviewRequestEditorPage />} /></Routes>
  </MemoryRouter>,
);

it('shows a Download for WhatsApp button for an admin editing an existing request, and triggers the download', async () => {
  (medicalReviewRequestsApi.downloadForWhatsapp as jest.Mock).mockResolvedValue({ data: { url: 'https://cdn.example/mrr-5001.zip', fileName: 'mrr-5001.zip', fileCount: 1 } });
  const assign = jest.fn();
  const originalLocation = window.location;
  Object.defineProperty(window, 'location', { configurable: true, value: { ...originalLocation, assign } });

  mountEdit();
  const button = await screen.findByRole('button', { name: 'Download MRR #5001 for WhatsApp' });
  fireEvent.click(button);

  await waitFor(() => expect(medicalReviewRequestsApi.downloadForWhatsapp).toHaveBeenCalledWith('mrr-1'));
  expect(medicalReviewRequestsApi.getNextDisplayId).not.toHaveBeenCalled();
  await waitFor(() => expect(assign).toHaveBeenCalledWith('https://cdn.example/mrr-5001.zip'));

  Object.defineProperty(window, 'location', { configurable: true, value: originalLocation });
});

it('hides the Download for WhatsApp button when creating a new request (no id yet)', async () => {
  render(
    <MemoryRouter initialEntries={['/admin/medical-review-requests/new']}>
      <Routes><Route path="/admin/medical-review-requests/new" element={<MedicalReviewRequestEditorPage />} /></Routes>
    </MemoryRouter>,
  );
  await screen.findByRole('heading', { name: 'Add Medical Review Request' });
  expect(screen.queryByText('Download for WhatsApp')).not.toBeInTheDocument();
});

it('hides the Download for WhatsApp button for roles that cannot manage requests', async () => {
  mockUser = { role: 'medical_advisor' };
  mountEdit();
  await screen.findByRole('heading', { name: 'Edit Medical Review Request' });
  expect(screen.queryByText('Download for WhatsApp')).not.toBeInTheDocument();
});

it('opens the Link Client Files dialog, and closes it via the Done button', async () => {
  mountEdit();
  await screen.findByRole('heading', { name: 'Edit Medical Review Request' });

  const addMoreFiles = await screen.findByRole('button', { name: 'Add More Files' });
  expect(addMoreFiles).toBeEnabled();
  fireEvent.click(addMoreFiles);

  const dialog = await screen.findByRole('dialog', { name: 'Link Client Files' });
  expect(within(dialog).getByText('No medical artifacts found for this client.')).toBeInTheDocument();

  fireEvent.click(within(dialog).getByRole('button', { name: 'Done' }));
  expect(screen.queryByRole('dialog', { name: 'Link Client Files' })).not.toBeInTheDocument();
});

describe('creating a packet in a new request', () => {
  const packet = { _id: 'packet', retreatId: 'trip', title: 'Spring', groupType: 'retreat', reviewerUserId: 'advisor' };
  const mount = async () => {
    (medicalArtifactsApi.getOne as jest.Mock).mockResolvedValue({ data: {
      _id: 'file', title: 'EKG report', artifactType: 'ekg', clientId: 'client-1', retreatId: 'trip',
    } });
    (retreatsApi.getAll as jest.Mock).mockResolvedValue({ data: [{ _id: 'trip', code: 'Spring', endDate: '2099-04-03T00:00:00Z' }] });
    (usersApi.getAll as jest.Mock).mockResolvedValue({ data: [{ _id: 'advisor', firstName: 'Alex', role: 'medical_advisor' }] });
    render(<MemoryRouter initialEntries={['/new?artifactId=file']}><MedicalReviewRequestEditorPage /></MemoryRouter>);
    await screen.findByLabelText(/Medical Review Packet/);
  };
  const open = () => {
    fireEvent.click(screen.getByRole('button', { name: 'Create packet' }));
    return within(screen.getByRole('dialog', { name: 'Create retreat packet' }));
  };

  it('preserves the draft on cancel and keeps other options on successful creation', async () => {
    mockUser = { role: 'medical_staff' };
    (medicalReviewRequestsApi.getGroups as jest.Mock).mockResolvedValue({ data: [{ _id: 'other', title: 'Other', retreatId: 'other' }] });
    (medicalReviewRequestsApi.createGroup as jest.Mock).mockResolvedValue({ data: packet });
    await mount();
    const select = screen.getByLabelText(/Medical Review Packet/);
    fireEvent.change(select, { target: { value: 'other' } });
    fireEvent.click(screen.getByRole('button', { name: /Alex/ }));
    const dialog = open();
    expect(dialog.getByLabelText('Packet reviewer')).toHaveValue('advisor');
    fireEvent.click(dialog.getByText('Cancel'));
    expect(select).toHaveValue('other');
    expect(medicalReviewRequestsApi.createGroup).not.toHaveBeenCalled();
    fireEvent.click(open().getByText('Create packet'));
    await waitFor(() => expect(select).toHaveValue('packet'));
    expect(medicalReviewRequestsApi.createGroup).toHaveBeenCalledWith({
      retreatId: 'trip', title: 'Spring', groupType: 'retreat', reviewerUserId: 'advisor', endDate: '2099-04-03', reviewRequestIds: [],
    });
    expect(screen.getByRole('option', { name: 'Other' })).toBeInTheDocument();
    expect(screen.getByText('Create Request')).toBeEnabled();
  });

  it('recovers a lost response on retry without creating another packet', async () => {
    (medicalReviewRequestsApi.createGroup as jest.Mock).mockRejectedValueOnce(new Error('timeout'));
    await mount();
    const dialog = open();
    const submit = dialog.getByText('Create packet');
    expect(submit).toBeDisabled();
    fireEvent.change(dialog.getByLabelText('Packet reviewer'), { target: { value: 'advisor' } });
    fireEvent.click(submit);
    await dialog.findByRole('alert');
    (medicalReviewRequestsApi.getGroups as jest.Mock).mockResolvedValue({ data: [packet] });
    fireEvent.click(dialog.getByText('Create packet'));
    await waitFor(() => expect(screen.getByLabelText(/Medical Review Packet/)).toHaveValue('packet'));
    expect(medicalReviewRequestsApi.createGroup).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Create Request')).toBeEnabled();
  });

  it('hides creation when the retreat already has a packet', async () => {
    (medicalReviewRequestsApi.getGroups as jest.Mock).mockResolvedValue({ data: [packet] });
    await mount();
    expect(screen.queryByText('Create packet')).not.toBeInTheDocument();
  });

  it('does not offer creation to advisors', async () => {
    mockUser = { role: 'medical_advisor' };
    await mount();
    expect(screen.queryByText('Create packet')).not.toBeInTheDocument();
  });
});
