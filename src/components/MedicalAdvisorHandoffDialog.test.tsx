import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import MedicalAdvisorHandoffDialog from './MedicalAdvisorHandoffDialog';
import {medicalReviewRequestsApi} from '../services/api';
jest.mock('../services/api',()=>({medicalReviewRequestsApi:{getOne:jest.fn()}}));
jest.mock('./MedicalAdvisorHandoff',()=>({__esModule:true,default:({request,onSaved}:any)=><button onClick={()=>onSaved({...request,advisorResponseMethod:'whatsapp_reply'})}>Save test method</button>}));
it('loads fresh canonical identity, propagates saved record and retries errors without showing stale controls',async()=>{
 const req={_id:'one',display_id:12,requestType:'ekg',clientId:{display_id:1333,firstName:'Ewa',lastName:'Franus'}};
 (medicalReviewRequestsApi.getOne as jest.Mock).mockRejectedValueOnce(new Error('offline')).mockResolvedValue({data:req});const saved=jest.fn();
 render(<MedicalAdvisorHandoffDialog requestId="one" role="admin" advisors={[]} onSaved={saved} onClose={jest.fn()}/>);
 await screen.findByRole('alert');expect(screen.queryByRole('button',{name:'Save test method'})).not.toBeInTheDocument();fireEvent.click(screen.getByRole('button',{name:'Retry loading MRR'}));
 await screen.findByText('Ewa Franus · Client #1333');expect(medicalReviewRequestsApi.getOne).toHaveBeenLastCalledWith('one',{suppressGlobalError:true});
 fireEvent.click(screen.getByRole('button',{name:'Save test method'}));expect(saved).toHaveBeenCalledWith({...req,advisorResponseMethod:'whatsapp_reply'});
});
it('ignores a late response for a previously opened MRR',async()=>{
 let resolve:any;(medicalReviewRequestsApi.getOne as jest.Mock).mockImplementationOnce(()=>new Promise(r=>{resolve=r})).mockResolvedValue({data:{_id:'two',display_id:13,clientId:{firstName:'Current'}}});
 const props={role:'admin',advisors:[],onSaved:jest.fn(),onClose:jest.fn()};const {rerender}=render(<MedicalAdvisorHandoffDialog requestId="one" {...props}/>);
 rerender(<MedicalAdvisorHandoffDialog requestId="two" {...props}/>);await screen.findByText('Current · Client #—');resolve({data:{_id:'one',display_id:12,clientId:{firstName:'Stale'}}});
 await waitFor(()=>expect(screen.queryByText(/Stale/)).not.toBeInTheDocument());
});
