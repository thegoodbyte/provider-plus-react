import {medicalReviewShareMessage as message} from './medicalReviewShareText';
const url='https://example.invalid/medical-review-quick-access/mrr-145/scoped-secret';
const row:any={_id:'r',display_id:145,requestType:'ekg_review',clientId:{_id:'c',firstName:'Ewa',lastName:'Franus'},reviewNotes:'PRIVATE CLINICAL NOTE',assignedToUserId:{firstName:'Advisor',lastName:'Person'}};
it.each([['ekg','EKG'],['ekg_review','EKG'],['ceremony_ekg_review','EKG'],['liver','LIVER'],['liver_panel_review','LIVER'],['medications_review','MEDICATIONS'],['both','EKG+LIVER'],['blood_pressure_review','BP'],['questionnaire_review','QUESTIONNAIRE'],['general_clearance','GENERAL_CLEARANCE']])('formats actual review type %s', (requestType,label)=>{expect(message({...row,requestType},url)).toBe(`MRR-145_${label}_Ewa.Franus\n${url}`)});
it('preserves Unicode, compounds and punctuation without allowing injected newlines or delimiters',()=>{expect(message({...row,clientId:{_id:'c',firstName:'  María Jane\n',lastName:'Łącka-O’Neill/\t'}},url)).toBe(`MRR-145_EKG_María_Jane.Łącka-O’Neill\n${url}`)});
it('uses matching context/legacy name fields, rejects another client and never uses a raw ID or advisor name',()=>{
 expect(message({...row,clientId:'c'},url,{_id:'c',fname:'Jan',lname:'Novák'})).toBe(`MRR-145_EKG_Jan.Novák\n${url}`);
 expect(message(row,url,{_id:'other',firstName:'Wrong',lastName:'Client'})).toBe(`MRR-145_EKG_Ewa.Franus\n${url}`);
 expect(message({...row,clientId:'c'},url,{firstName:'Unverified'})).toBe(`MRR-145_EKG_NAME_UNAVAILABLE\n${url}`);
});
it('uses explicit missing-value placeholders and never copies clinical notes or internal object IDs as a number',()=>{expect(message({...row,display_id:undefined,requestType:undefined,clientId:'c'},url)).toBe(`MRR-UNKNOWN_REVIEW_NAME_UNAVAILABLE\n${url}`);expect(message({...row,clientId:{_id:'c',firstName:'Ewa'}},url)).toBe(`MRR-145_EKG_Ewa.UNKNOWN\n${url}`)});
