import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MedicalReviewRequestsGrid from './MedicalReviewRequestsGrid';
import { medicalReviewRequestsApi, medicalTrackingApi, clientsApi, retreatsApi } from '../services/api';
import { usersApi } from '../services/usersApi';

let mockQueueRole = 'admin';
jest.mock('../context/AuthContext', () => ({ useAuth: () => ({ user: { role: mockQueueRole } }) }));
jest.mock('../services/api', () => ({
  medicalReviewRequestsApi: { getAll: jest.fn(), getOne: jest.fn(), getAccessLinks: jest.fn(), getGroups: jest.fn(), downloadForWhatsapp: jest.fn(), update: jest.fn() },
  medicalTrackingApi: { getAll: jest.fn() }, clientsApi: { getAll: jest.fn() }, retreatsApi: { getAll: jest.fn() },
}));
jest.mock('../services/usersApi', () => ({ usersApi: { getAll: jest.fn() } }));

beforeEach(() => {
  mockQueueRole = 'admin';
  (medicalReviewRequestsApi.getAll as jest.Mock).mockResolvedValue({ data: [
    // PPVC-1095: a WhatsApp send with no recorded reply is `sent` (the retired
    // `awaiting_whatsapp` folds into this value).
    { _id: 'waiting', display_id: 7901, status: 'sent', followUpRequired: true, reviewChannel: 'whatsapp', whatsappStatus: 'awaiting_response', whatsappAdvisorUserId: 'advisor', assignedToUserId: 'other', retreatId: 'retreat', requestType: 'ekg_review' },
    { _id: 'approved', display_id: 7902, status: 'approved', reviewChannel: 'whatsapp', whatsappStatus: 'responded', whatsappDecision: 'OK', retreatId: 'retreat', requestType: 'liver_panel_review' },
    { _id: 'declined', display_id: 7903, status: 'rejected', reviewChannel: 'whatsapp', whatsappStatus: 'responded', whatsappDecision: 'NOT OK', retreatId: 'other-retreat', requestType: 'ekg_review' },
    { _id: 'internal', display_id: 7904, status: 'approved', reviewChannel: 'internal', requestType: 'ekg_review' },
  ] });
  (medicalReviewRequestsApi.getGroups as jest.Mock).mockResolvedValue({ data: [] });
  (medicalTrackingApi.getAll as jest.Mock).mockResolvedValue({ data: [] });
  (clientsApi.getAll as jest.Mock).mockResolvedValue({ data: [] });
  (retreatsApi.getAll as jest.Mock).mockResolvedValue({ data: [{ _id: 'retreat', retreatCode: 'TEST-790' }] });
  (usersApi.getAll as jest.Mock).mockResolvedValue({ data: [{ _id: 'advisor', role: 'medical_advisor', firstName: 'Test', lastName: 'Advisor' }] });
});

async function openWhatsApp() {
  render(<MemoryRouter><MedicalReviewRequestsGrid /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'WhatsApp handled', exact: true }));
}

it('renders blue awaiting-answer counts and results while preserving green answered results', async () => {
  await openWhatsApp();
  for (const badge of [screen.getByText('Awaiting answer'), screen.getByText('1 awaiting answer')]) {
    expect(badge).toHaveClass('bg-blue-100', 'text-blue-800');
    expect(badge).not.toHaveClass('bg-amber-100');
  }
  expect(screen.getByText('OK', { exact: true })).toHaveClass('bg-green-100', 'text-green-800');
  expect(screen.queryByText('#7904')).not.toBeInTheDocument();
});

it.each([['sent', '#7901'], ['approved', '#7902'], ['rejected', '#7903']])('filters WhatsApp rows and group counts by %s', async (status, visibleId) => {
  await openWhatsApp();
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: status } });
  expect(screen.getByText(visibleId)).toBeInTheDocument();
  for (const id of ['#7901', '#7902', '#7903'].filter(id => id !== visibleId)) expect(screen.queryByText(id)).not.toBeInTheDocument();
  expect(screen.getByText('1 handled via WhatsApp')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'all' } });
  expect(screen.getByText('#7901')).toBeInTheDocument();
  expect(screen.getByText('#7902')).toBeInTheDocument();
  expect(screen.getByText('#7903')).toBeInTheDocument();
});

it('combines status and type filters, hides empty groups and explains empty results', async () => {
  await openWhatsApp();
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'approved' } });
  fireEvent.change(screen.getByDisplayValue('All types'), { target: { value: 'ekg' } });
  expect(screen.getByText('No WhatsApp-handled MRRs match the current filters.')).toBeInTheDocument();
  expect(screen.queryByText('TEST-790')).not.toBeInTheDocument();
});

it('uses the WhatsApp advisor and includes awaiting responses in Pending only', async () => {
  await openWhatsApp();
  fireEvent.click(screen.getByLabelText('Pending only'));
  fireEvent.change(screen.getByLabelText('Advisor'), { target: { value: 'advisor' } });
  expect(screen.getByText('#7901')).toBeInTheDocument();
  expect(screen.queryByText('#7902')).not.toBeInTheDocument();
  expect(screen.queryByText('#7903')).not.toBeInTheDocument();
});

// PPVC-936: "All" is the default view, not "Grouped" -- confirms both the
// pressed tab state and that ungrouped rows render without any tab click.
it('defaults to the All view on initial render', async () => {
  render(<MemoryRouter><MedicalReviewRequestsGrid /></MemoryRouter>);
  expect(await screen.findByRole('button', { name: 'All', exact: true })).toHaveClass('bg-blue-600', 'text-white');
  expect(screen.getByRole('button', { name: 'Grouped', exact: true })).not.toHaveClass('bg-blue-600');
  expect(await screen.findByText('#7901')).toBeInTheDocument();
  expect(screen.getByText('#7904')).toBeInTheDocument();
});

it('keeps status filtering in All and Grouped views', async () => {
  render(<MemoryRouter><MedicalReviewRequestsGrid /></MemoryRouter>);
  fireEvent.change(await screen.findByLabelText('Status'), { target: { value: 'approved' } });
  fireEvent.click(screen.getByRole('button', { name: 'Grouped', exact: true }));
  fireEvent.click(screen.getByRole('button', { name: /Potentials & unmatched/ }));
  expect(screen.getByText('#7902')).toBeInTheDocument();
  expect(screen.queryByText('#7901')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'All', exact: true }));
  expect(screen.getAllByText('#7902').length).toBeGreaterThan(0);
  expect(screen.queryByText('#7901')).not.toBeInTheDocument();
});


it('downloads the selected WhatsApp request and keeps failures available for retry', async () => {
  (medicalReviewRequestsApi.downloadForWhatsapp as jest.Mock).mockRejectedValue({ response: { data: { message: 'No downloadable documents are attached to this medical review request.' } } });
  await openWhatsApp();
  fireEvent.click(screen.getByRole('button', { name: 'Download MRR #7901 for WhatsApp' }));
  expect(await screen.findByText('No downloadable documents are attached to this medical review request.')).toBeInTheDocument();
  expect(medicalReviewRequestsApi.downloadForWhatsapp).toHaveBeenCalledWith('waiting');
  expect(screen.getByRole('button', { name: 'Download MRR #7901 for WhatsApp' })).toBeEnabled();
  expect(screen.getByText('#7902')).toBeInTheDocument();
});


it('opens the bookmarked follow-up queue with only flagged MRRs', async () => {
  render(<MemoryRouter initialEntries={['/admin/medical-review-requests?followUp=1']}><MedicalReviewRequestsGrid /></MemoryRouter>);
  const filter = await screen.findByLabelText('Follow-up only');
  expect(filter).toBeChecked();
  expect(screen.getAllByText('#7901').length).toBeGreaterThan(0);
  expect(screen.queryByText('#7902')).not.toBeInTheDocument();
  fireEvent.click(filter);
  expect(screen.getAllByText('#7902').length).toBeGreaterThan(0);
});

it('excludes WhatsApp-handled requests from packet pendingCount yellow badge', async () => {
  (medicalReviewRequestsApi.getAll as jest.Mock).mockResolvedValue({
    data: [
      // PPVC-1095: "not yet sent to either channel" is now just `not_sent`,
      // read directly off `status` instead of reconstructed from the raw
      // delivery fields.
      { _id: 'r1', display_id: 8001, status: 'not_sent', reviewChannel: 'internal', retreatId: 'retreat' },
      { _id: 'r2', display_id: 8002, status: 'sent', reviewChannel: 'whatsapp', whatsappStatus: 'awaiting_response', retreatId: 'retreat' },
    ],
  });
  (medicalReviewRequestsApi.getGroups as jest.Mock).mockResolvedValue({
    data: [
      { _id: 'group-1', title: 'Test Retreat Packet', reviewRequestIds: ['r1', 'r2'], retreatId: 'retreat', endDate: '2026-12-31' },
    ],
  });

  render(<MemoryRouter><MedicalReviewRequestsGrid /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Grouped', exact: true }));
  const badge = await screen.findByTitle('1 pending medical review request');
  expect(badge).toBeInTheDocument();
  expect(badge).toHaveTextContent('1');
});

it('opens the WhatsApp form first and only saves accepted handoff fields on explicit save', async () => {
  (medicalReviewRequestsApi.getAll as jest.Mock).mockResolvedValue({
    data: [
      { _id: 'r1', display_id: 8001, status: 'pending', reviewChannel: 'internal', assignedToUserId: 'advisor', retreatId: 'retreat' },
    ],
  });
  (medicalReviewRequestsApi.getGroups as jest.Mock).mockResolvedValue({
    data: [
      { _id: 'group-1', title: 'Test Retreat Packet', reviewRequestIds: ['r1'], retreatId: 'retreat', endDate: '2026-12-31' },
    ],
  });
  (medicalReviewRequestsApi.update as jest.Mock).mockResolvedValue({ data: { _id: 'r1', status: 'sent' } });

  render(<MemoryRouter><MedicalReviewRequestsGrid /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Grouped', exact: true }));
  const packetHeader = await screen.findByText('Test Retreat Packet');
  fireEvent.click(packetHeader);

  const handleButton = await screen.findByRole('button', { name: 'Handle via WhatsApp' });
  fireEvent.click(handleButton);

  expect(await screen.findByRole('dialog', { name: 'WhatsApp · MRR #8001' })).toBeInTheDocument();
  expect(medicalReviewRequestsApi.update).not.toHaveBeenCalled();
  expect(screen.getByLabelText('Medical advisor')).toHaveValue('advisor');
  fireEvent.click(screen.getByRole('button', { name: 'Save and return to list' }));

  await waitFor(() => expect(medicalReviewRequestsApi.update).toHaveBeenCalledWith('r1', expect.objectContaining({
    reviewChannel: 'whatsapp',
    whatsappStatus: 'awaiting_response',
    status: 'sent',
  })));
  expect((medicalReviewRequestsApi.update as jest.Mock).mock.calls.at(-1)[1]).not.toHaveProperty('advisorDeliveryStatus');
});

it.each(['Cancel', 'Close modal', 'Escape'])('closes an unsaved WhatsApp form using %s without updating the MRR', async action => {
  (medicalReviewRequestsApi.getAll as jest.Mock).mockResolvedValue({data:[{_id:'new-request',display_id:8003,status:'pending',reviewChannel:'internal',assignedToUserId:'advisor',requestType:'ekg_review',clientId:'client'}]});
  (clientsApi.getAll as jest.Mock).mockResolvedValue({data:[{_id:'client',display_id:1264,firstName:'Fixture',lastName:'Client'}]});
  render(<MemoryRouter><MedicalReviewRequestsGrid/></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button',{name:'All',exact:true}));
  fireEvent.click(await screen.findByRole('button',{name:'Handle via WhatsApp'}));
  expect(await screen.findByRole('dialog',{name:'WhatsApp · MRR #8003'})).toHaveTextContent('Fixture Client');
  fireEvent.change(screen.getByLabelText('Medical advisor'),{target:{value:''}});
  if(action==='Escape')fireEvent.keyDown(document,{key:'Escape'});
  else fireEvent.click(screen.getByRole('button',{name:action}));
  await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(medicalReviewRequestsApi.update).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Handle via WhatsApp'}));
  expect(screen.getByLabelText('Medical advisor')).toHaveValue('advisor');
});


it('renders compact aligned queue columns, actual counts and secondary actions without writing on open', async () => {
 (clientsApi.getAll as jest.Mock).mockResolvedValue({data:[{_id:'client',display_id:1349,firstName:'Synthetic',lastName:'Client'}]});
 (medicalReviewRequestsApi.getAll as jest.Mock).mockResolvedValue({data:[
  {_id:'compact',display_id:1520,clientId:'client',retreatId:'retreat',status:'pending',requestType:'medications_review',documentStage:'entry',attemptNumber:1,clientNotificationCount:2,followUpRequired:true,createdAt:'2026-11-21T02:08:00Z',source:'medical-artifacts',assignedToUserId:{_id:'advisor',firstName:'Test',lastName:'Advisor',email:'advisor@example.invalid'},artifactIds:[{receivedAt:'2026-11-19T19:10:00Z',data:{uploadSource:'client_upload'}}]},
  {_id:'answered',display_id:1521,status:'approved',reviewChannel:'whatsapp',whatsappStatus:'responded',requestType:'ekg_review'},
 ]});
 render(<MemoryRouter><MedicalReviewRequestsGrid /></MemoryRouter>);
 const table=await screen.findByRole('table',{name:'Medical review queue',exact:true});
 expect(within(table).getAllByRole('columnheader').map(cell=>cell.textContent)).toEqual(['Case','Client · retreat','Info','Medical advisor','Status','Actions']);
 expect(screen.getByText('1 awaiting review · 1 handled via WhatsApp · 2 total')).toBeInTheDocument();
 const row=screen.getByRole('button',{name:'#1520',exact:true}).closest('[role=row]')!;
 expect(within(row as HTMLElement).getAllByRole('cell')).toHaveLength(6);
 expect(within(row as HTMLElement).getByRole('button',{name:'#1349 Synthetic Client'})).toHaveTextContent('Synthetic Client');
 expect(row).toHaveTextContent('#1349 · TEST-790');
 expect(within(row as HTMLElement).getByLabelText('Notified 2')).toHaveTextContent('2');
 expect(row.querySelectorAll('time')).toHaveLength(0);
 fireEvent.focus(within(row as HTMLElement).getByRole('button',{name:'Show created and artifact-received details'}));
 const infoTooltip=await screen.findByRole('tooltip');
 expect(infoTooltip.querySelectorAll('time')[0]).toHaveAttribute('datetime','2026-11-21T02:08:00.000Z');
 expect(infoTooltip.querySelectorAll('time')[1]).toHaveAttribute('datetime','2026-11-19T19:10:00.000Z');
 expect(infoTooltip).toHaveTextContent('Client via IbogaReady');
 expect(within(row as HTMLElement).getByRole('button',{name:'Open review'})).toHaveTextContent('Review');
 fireEvent.click(within(row as HTMLElement).getByRole('button',{name:'More actions for MRR #1520'}));
 expect(await screen.findByText('Source: medical-artifacts')).toBeInTheDocument();
 expect(screen.getByRole('menuitem',{name:'Edit'})).toBeInTheDocument();
 expect(screen.getByRole('menuitem',{name:'Delete'})).toBeInTheDocument();
 expect(medicalReviewRequestsApi.update).not.toHaveBeenCalled();
});

it('keeps management actions out of the compact advisor queue and its secondary menu', async () => {
 mockQueueRole='medical_advisor';
 render(<MemoryRouter><MedicalReviewRequestsGrid /></MemoryRouter>);
 await screen.findByRole('table',{name:'Medical review queue',exact:true});
 expect(screen.queryByRole('button',{name:'Notify client',exact:true})).not.toBeInTheDocument();
 expect(screen.queryByRole('button',{name:/Flag for follow-up/})).not.toBeInTheDocument();
 expect(screen.queryByRole('button',{name:'Mark sent',exact:true})).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'More actions for MRR #7901'}));
 await screen.findByRole('menu');
 expect(screen.queryByRole('menuitem',{name:'Edit'})).not.toBeInTheDocument();
 expect(screen.queryByRole('menuitem',{name:'Delete'})).not.toBeInTheDocument();
});


it('opens advisor handoff inline from the grid instead of exposing the old direct mark-sent shortcut',async()=>{
 (medicalReviewRequestsApi.getOne as jest.Mock).mockResolvedValue({data:{_id:'waiting',display_id:7901,status:'pending',clientId:{display_id:1333,firstName:'Ewa',lastName:'Franus'},assignedToUserId:{_id:'advisor',firstName:'Test',lastName:'Advisor'}}});
 (medicalReviewRequestsApi.getAccessLinks as jest.Mock).mockResolvedValue({data:[]});
 render(<MemoryRouter><MedicalReviewRequestsGrid /></MemoryRouter>);
 await screen.findByText('#7901');expect(screen.queryByRole('button',{name:'Mark sent',exact:true})).not.toBeInTheDocument();
 fireEvent.click(screen.getAllByRole('button',{name:'Send to medical advisor',exact:true})[0]);
 const dialog=await screen.findByRole('dialog',{name:'Send to medical advisor'});
 await within(dialog).findByText('Ewa Franus · Client #1333');await waitFor(()=>expect(within(dialog).getByRole('button',{name:'Generate review link'})).toBeEnabled());
 expect(within(dialog).getByRole('button',{name:'Mark sent to advisor'})).toBeDisabled();
 fireEvent.click(within(dialog).getByRole('button',{name:'Close modal'}));expect(screen.queryByRole('dialog',{name:'Send to medical advisor'})).not.toBeInTheDocument();
});
