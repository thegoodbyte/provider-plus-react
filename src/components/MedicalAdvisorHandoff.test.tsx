import {act,render,screen,fireEvent,waitFor}from '@testing-library/react';
import MedicalAdvisorHandoff,{advisorHasResult}from './MedicalAdvisorHandoff';
import {medicalReviewRequestsApi}from '../services/api';
jest.mock('../services/api',()=>({medicalReviewRequestsApi:{updateAdvisorHandoff:jest.fn(),createAccessLink:jest.fn(),getAccessLinks:jest.fn()}}));
jest.mock('./MedicalReviewWhatsAppForm',()=>()=> <div>Canonical WhatsApp reply form</div>);
const request:any={_id:'one',display_id:12,status:'pending',updatedAt:'2026-11-28T12:00:00Z',assignedToUserId:{_id:'advisor',firstName:'Real',lastName:'Advisor',email:'advisor@example.invalid'},advisorResponseMethod:'review_link'};
const activeLink:any={_id:'link',medicalReviewRequestId:'one',reviewerUserId:'advisor',url:'https://review.example.invalid/mrr-12/secret'};
beforeEach(()=>{jest.resetAllMocks();(medicalReviewRequestsApi.getAccessLinks as jest.Mock).mockResolvedValue({data:[]});Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:jest.fn().mockResolvedValue(undefined)}})});
it('copy/share generates only a scoped link and never claims delivery; explicit Mark sent persists response mode',async()=>{
 (medicalReviewRequestsApi.createAccessLink as jest.Mock).mockResolvedValue({data:activeLink});
 const saved=jest.fn();(medicalReviewRequestsApi.updateAdvisorHandoff as jest.Mock).mockResolvedValue({data:{...request,advisorDeliveryStatus:'sent'}});
 render(<MedicalAdvisorHandoff request={request} role="admin" advisors={[]} onSaved={saved}/>);
 await waitFor(()=>expect(screen.getByRole('button',{name:'Generate review link'})).toBeEnabled());fireEvent.click(screen.getByRole('button',{name:'Generate review link'}));await screen.findByRole('button',{name:'Copy review link'});
 fireEvent.click(screen.getByRole('button',{name:'Copy review link'}));await waitFor(()=>expect(navigator.clipboard.writeText).toHaveBeenCalled());
 expect(screen.getByRole('link',{name:'Share via WhatsApp'})).toHaveAttribute('href',expect.stringContaining('wa.me/?text='));expect(medicalReviewRequestsApi.updateAdvisorHandoff).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Mark sent to advisor'}));await waitFor(()=>expect(saved).toHaveBeenCalled());expect(medicalReviewRequestsApi.updateAdvisorHandoff).toHaveBeenCalledWith('one',{action:'mark_sent',responseMethod:'review_link',expectedUpdatedAt:request.updatedAt});
});
it('keeps failed saves truthful and awaiting WhatsApp separate from canonical result',async()=>{
 (medicalReviewRequestsApi.updateAdvisorHandoff as jest.Mock).mockRejectedValue(new Error('offline'));
 (medicalReviewRequestsApi.getAccessLinks as jest.Mock).mockResolvedValue({data:[activeLink]});
 render(<MedicalAdvisorHandoff request={{...request,advisorResponseMethod:'whatsapp_reply'}} role="admin" advisors={[]} onSaved={jest.fn()}/>);
 await waitFor(()=>expect(screen.getByRole('button',{name:'Mark sent to advisor'})).toBeEnabled());fireEvent.click(screen.getByRole('button',{name:'Mark sent to advisor'}));expect(await screen.findByRole('alert')).toBeVisible();expect(screen.getByText('Created / Ready to send')).toBeVisible();
 expect(advisorHasResult({...request,status:'awaiting_whatsapp',whatsappStatus:'awaiting_response'})).toBe(false);
});
it('shows canonical caution/more-info/declined results and locks handoff controls after a result',async()=>{
 render(<MedicalAdvisorHandoff request={{...request,status:'caution',reviewDecision:'caution'}} role="admin" advisors={[]} onSaved={jest.fn()}/>);
 expect(await screen.findByText(/No active review link/)).toBeVisible();expect(screen.getByText('Result received — caution')).toBeVisible();expect(screen.getByRole('combobox')).toBeDisabled();expect(screen.queryByRole('button',{name:'Mark sent to advisor'})).not.toBeInTheDocument();
});
it('offers the existing canonical reply form only after an explicit WhatsApp handoff',()=>{
 render(<MedicalAdvisorHandoff request={{...request,advisorResponseMethod:'whatsapp_reply',advisorDeliveryStatus:'sent'}} role="admin" advisors={[]} onSaved={jest.fn()}/>);
 expect(screen.getByText('Waiting for advisor — WhatsApp reply')).toBeVisible();fireEvent.click(screen.getByRole('button',{name:'Record WhatsApp reply'}));expect(screen.getByText('Canonical WhatsApp reply form')).toBeVisible();
});

it('does not expose a stale generated URL after switching request or assigned advisor during generation',async()=>{
 let resolve:any; (medicalReviewRequestsApi.createAccessLink as jest.Mock).mockImplementation(()=>new Promise(r=>{resolve=r}));
 const {rerender}=render(<MedicalAdvisorHandoff request={request} role="admin" advisors={[]} onSaved={jest.fn()}/>);
 await waitFor(()=>expect(screen.getByRole('button',{name:'Generate review link'})).toBeEnabled());fireEvent.click(screen.getByRole('button',{name:'Generate review link'}));
 rerender(<MedicalAdvisorHandoff request={{...request,_id:'two',display_id:13,assignedToUserId:{_id:'other',firstName:'Other'}}} role="admin" advisors={[]} onSaved={jest.fn()}/>);
 resolve({data:{url:'https://review.example.invalid/mrr-12/stale'}});await waitFor(()=>expect(screen.getByRole('button',{name:'Generate review link'})).toBeEnabled());
 expect(screen.queryByRole('button',{name:'Copy WhatsApp message'})).not.toBeInTheDocument();expect(screen.queryByText('https://review.example.invalid/mrr-12/stale')).not.toBeInTheDocument();
});

it('keeps mark sent disabled for both methods without a valid link and requires saving changed method',async()=>{
 const saved=jest.fn();const {rerender}=render(<MedicalAdvisorHandoff request={request} role="admin" advisors={[]} onSaved={saved}/>);
 await waitFor(()=>expect(screen.getByRole('button',{name:'Generate review link'})).toBeEnabled());
 expect(screen.getByRole('button',{name:'Mark sent to advisor'})).toBeDisabled();
 fireEvent.change(screen.getByRole('combobox'),{target:{value:'whatsapp_reply'}});
 expect(screen.getByRole('button',{name:'Generate review link'})).toBeEnabled();
 (medicalReviewRequestsApi.createAccessLink as jest.Mock).mockResolvedValue({data:activeLink});fireEvent.click(screen.getByRole('button',{name:'Generate review link'}));await screen.findByRole('button',{name:'Copy WhatsApp message'});
 expect(screen.getByRole('button',{name:'Mark sent to advisor'})).toBeDisabled();
 (medicalReviewRequestsApi.updateAdvisorHandoff as jest.Mock).mockResolvedValue({data:{...request,advisorResponseMethod:'whatsapp_reply'}});
 fireEvent.click(screen.getByRole('button',{name:'Save response method'}));await waitFor(()=>expect(saved).toHaveBeenCalledWith(expect.objectContaining({advisorResponseMethod:'whatsapp_reply'})));
 rerender(<MedicalAdvisorHandoff request={{...request,advisorResponseMethod:'whatsapp_reply'}} role="admin" advisors={[]} onSaved={saved}/>);
 expect(screen.getByRole('button',{name:'Mark sent to advisor'})).toBeEnabled();
});

it('does not unlock sent from expired, revoked, sibling or previous-advisor links and permits retry after load failure',async()=>{
 (medicalReviewRequestsApi.getAccessLinks as jest.Mock).mockRejectedValueOnce(new Error('offline')).mockResolvedValue({data:[{...activeLink,expiresAt:'2000-01-01'},{...activeLink,revokedAt:'2026-01-01'},{...activeLink,medicalReviewRequestId:'two'},{...activeLink,reviewerUserId:'other'}]});
 render(<MedicalAdvisorHandoff request={request} role="admin" advisors={[]} onSaved={jest.fn()}/>);
 await screen.findByRole('button',{name:'Retry advisor links'});expect(screen.getByRole('button',{name:'Mark sent to advisor'})).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'Retry advisor links'}));await waitFor(()=>expect(screen.getByRole('button',{name:'Generate review link'})).toBeEnabled());
 expect(screen.getByRole('button',{name:'Mark sent to advisor'})).toBeDisabled();expect(screen.queryByRole('button',{name:'Copy WhatsApp message'})).not.toBeInTheDocument();
});


it('disables sent again when the generated link expires while the popup remains open',async()=>{
 jest.useFakeTimers();
 try {
  (medicalReviewRequestsApi.getAccessLinks as jest.Mock).mockResolvedValue({data:[{...activeLink,expiresAt:new Date(Date.now()+1000).toISOString()}]});
  await act(async()=>{render(<MedicalAdvisorHandoff request={request} role="admin" advisors={[]} onSaved={jest.fn()}/>);});
  expect(screen.getByRole('button',{name:'Mark sent to advisor'})).toBeEnabled();
  act(()=>jest.advanceTimersByTime(1001));
  expect(screen.getByText(/The review link has expired/)).toBeVisible();
  expect(screen.getByRole('button',{name:'Generate review link'})).toBeEnabled();
  expect(screen.getByRole('button',{name:'Mark sent to advisor'})).toBeDisabled();
  expect(screen.queryByRole('button',{name:'Copy review link'})).not.toBeInTheDocument();
 }finally{jest.useRealTimers();}
});

it.each([{advisorAnswer:{decision:'rejected'}},{status:'rejected',reviewDecision:'rejected'},{status:'approved',reviewDecision:'approved'}])('copies an answered review without changing it %j',async result=>{
 (medicalReviewRequestsApi.getAccessLinks as jest.Mock).mockResolvedValue({data:[activeLink]});
 render(<MedicalAdvisorHandoff request={{...request,...result}} role="admin" advisors={[]} onSaved={jest.fn()}/>);
 const field=await screen.findByLabelText('Advisor review link') as HTMLInputElement;
 expect(field.value).toBe(activeLink.url);
 const copy=screen.getByRole('button',{name:'Copy review link'});
 fireEvent.click(copy);
 expect(await screen.findByText('Review link copied.')).toBeVisible();
 expect(navigator.clipboard.writeText).toHaveBeenCalledWith(activeLink.url);
 (navigator.clipboard.writeText as jest.Mock).mockRejectedValueOnce(new Error('blocked'));
 fireEvent.click(copy);
 await screen.findByText(/Copy the selected link manually/);
 expect(field.selectionEnd).toBe(activeLink.url.length);
 expect(field.selectionStart).toBe(0);
 expect(medicalReviewRequestsApi.createAccessLink).not.toHaveBeenCalled();
 expect(medicalReviewRequestsApi.updateAdvisorHandoff).not.toHaveBeenCalled();
});
it('replaces an expired link only on request after a decline',async()=>{
 (medicalReviewRequestsApi.getAccessLinks as jest.Mock).mockResolvedValue({data:[{...activeLink,status:'expired'}]});
 (medicalReviewRequestsApi.createAccessLink as jest.Mock).mockResolvedValue({data:{...activeLink,url:activeLink.url+'2'}});
 render(<MedicalAdvisorHandoff request={{...request,status:'rejected',reviewDecision:'rejected'}} role="admin" advisors={[]} onSaved={jest.fn()}/>);
 await screen.findByText(/review link has expired/);
 expect(screen.queryByLabelText('Advisor review link')).toBeNull();
 expect(medicalReviewRequestsApi.createAccessLink).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Generate review link'}));
 expect(await screen.findByLabelText('Advisor review link')).toHaveValue(activeLink.url+'2');
 expect(medicalReviewRequestsApi.updateAdvisorHandoff).not.toHaveBeenCalled();
});
