import {render,screen,fireEvent,waitFor}from '@testing-library/react';
import MedicalAdvisorHandoff,{advisorHasResult}from './MedicalAdvisorHandoff';
import {medicalReviewRequestsApi}from '../services/api';
jest.mock('../services/api',()=>({medicalReviewRequestsApi:{updateAdvisorHandoff:jest.fn(),createAccessLink:jest.fn()}}));
jest.mock('./MedicalReviewWhatsAppForm',()=>()=> <div>Canonical WhatsApp reply form</div>);
const request:any={_id:'one',display_id:12,status:'pending',updatedAt:'2026-11-28T12:00:00Z',assignedToUserId:{_id:'advisor',firstName:'Real',lastName:'Advisor',email:'advisor@example.invalid'},advisorResponseMethod:'review_link'};
beforeEach(()=>{jest.resetAllMocks();Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:jest.fn().mockResolvedValue(undefined)}})});
it('copy/share generates only a scoped link and never claims delivery; explicit Mark sent persists response mode',async()=>{
 (medicalReviewRequestsApi.createAccessLink as jest.Mock).mockResolvedValue({data:{url:'https://review.example.invalid/mrr-12/secret'}});
 const saved=jest.fn();(medicalReviewRequestsApi.updateAdvisorHandoff as jest.Mock).mockResolvedValue({data:{...request,advisorDeliveryStatus:'sent'}});
 render(<MedicalAdvisorHandoff request={request} role="admin" advisors={[]} onSaved={saved}/>);
 fireEvent.click(screen.getByRole('button',{name:'Generate review link'}));await screen.findByRole('button',{name:'Copy review link'});
 fireEvent.click(screen.getByRole('button',{name:'Copy review link'}));await waitFor(()=>expect(navigator.clipboard.writeText).toHaveBeenCalled());
 expect(screen.getByRole('link',{name:'Share via WhatsApp'})).toHaveAttribute('href',expect.stringContaining('wa.me/?text='));expect(medicalReviewRequestsApi.updateAdvisorHandoff).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button',{name:'Mark sent to advisor'}));await waitFor(()=>expect(saved).toHaveBeenCalled());expect(medicalReviewRequestsApi.updateAdvisorHandoff).toHaveBeenCalledWith('one',{action:'mark_sent',responseMethod:'review_link',expectedUpdatedAt:request.updatedAt});
});
it('keeps failed saves truthful and awaiting WhatsApp separate from canonical result',async()=>{
 (medicalReviewRequestsApi.updateAdvisorHandoff as jest.Mock).mockRejectedValue(new Error('offline'));
 render(<MedicalAdvisorHandoff request={{...request,advisorResponseMethod:'whatsapp_reply'}} role="admin" advisors={[]} onSaved={jest.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'Mark sent to advisor'}));expect(await screen.findByRole('alert')).toBeVisible();expect(screen.getByText('Created / Ready to send')).toBeVisible();
 expect(advisorHasResult({...request,status:'awaiting_whatsapp',whatsappStatus:'awaiting_response'})).toBe(false);
});
it('shows canonical caution/more-info/declined results and locks handoff controls after a result',()=>{
 render(<MedicalAdvisorHandoff request={{...request,status:'caution',reviewDecision:'caution'}} role="admin" advisors={[]} onSaved={jest.fn()}/>);
 expect(screen.getByText('Result received — caution')).toBeVisible();expect(screen.getByRole('combobox')).toBeDisabled();expect(screen.queryByRole('button',{name:'Mark sent to advisor'})).not.toBeInTheDocument();
});
it('offers the existing canonical reply form only after an explicit WhatsApp handoff',()=>{
 render(<MedicalAdvisorHandoff request={{...request,advisorResponseMethod:'whatsapp_reply',advisorDeliveryStatus:'sent'}} role="admin" advisors={[]} onSaved={jest.fn()}/>);
 expect(screen.getByText('Waiting for advisor — WhatsApp reply')).toBeVisible();fireEvent.click(screen.getByRole('button',{name:'Record WhatsApp reply'}));expect(screen.getByText('Canonical WhatsApp reply form')).toBeVisible();
});

it('does not expose a stale generated URL after switching request or assigned advisor during generation',async()=>{
 let resolve:any; (medicalReviewRequestsApi.createAccessLink as jest.Mock).mockImplementation(()=>new Promise(r=>{resolve=r}));
 const {rerender}=render(<MedicalAdvisorHandoff request={request} role="admin" advisors={[]} onSaved={jest.fn()}/>);
 fireEvent.click(screen.getByRole('button',{name:'Generate review link'}));
 rerender(<MedicalAdvisorHandoff request={{...request,_id:'two',display_id:13,assignedToUserId:{_id:'other',firstName:'Other'}}} role="admin" advisors={[]} onSaved={jest.fn()}/>);
 resolve({data:{url:'https://review.example.invalid/mrr-12/stale'}});await waitFor(()=>expect(screen.getByRole('button',{name:'Generate review link'})).toBeEnabled());
 expect(screen.queryByRole('button',{name:'Copy WhatsApp message'})).not.toBeInTheDocument();expect(screen.queryByText('https://review.example.invalid/mrr-12/stale')).not.toBeInTheDocument();
});
