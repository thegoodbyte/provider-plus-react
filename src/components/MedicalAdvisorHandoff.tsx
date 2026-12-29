import MedicalReviewShareMessage from './MedicalReviewShareMessage';
import React, { useEffect, useRef, useState } from 'react';
import { MedicalReviewRequest } from '../types';
import { User } from '../services/usersApi';
import { medicalReviewRequestsApi } from '../services/api';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import AppleButton from './AppleButton';
import { Card } from './ui';
import MedicalReviewWhatsAppForm from './MedicalReviewWhatsAppForm';
import { recordId, usableAdvisorLink } from './medicalAdvisorLink';
export const advisorHasResult = (request: MedicalReviewRequest) => Boolean(request.reviewDecision && ['approved','rejected','caution','needs_resubmission','completed','wont_do'].includes(request.status));
export default function MedicalAdvisorHandoff({request, role, advisors, onSaved, contextClient, hideMethodControls=false}: {request:MedicalReviewRequest; contextClient?:any; hideMethodControls?:boolean; role:string; advisors:User[]; onSaved:(r:MedicalReviewRequest)=>void}) {
 const initialMethod = request.advisorResponseMethod || (request.reviewChannel === 'whatsapp' ? 'whatsapp_reply' : '');
 const [method,setMethod] = useState<'review_link'|'whatsapp_reply'|''>(initialMethod);
 const [busy,setBusy] = useState(false), [error,setError] = useState(''), [notice,setNotice] = useState(''), [reply,setReply] = useState(false);
 const [links,setLinks] = useState<{owner:string; items:any[]}>({owner:'',items:[]});
 const [loadingLinks,setLoadingLinks] = useState(false), [linkError,setLinkError] = useState(''), [loadAttempt,setLoadAttempt] = useState(0);
 const [,tick] = useState(0);
 const advisor = typeof request.assignedToUserId === 'object' ? request.assignedToUserId : advisors.find(a=>a._id===request.assignedToUserId);
 const result = advisorHasResult(request) || Boolean(request.advisorAnswer), sent = request.advisorDeliveryStatus === 'sent';
 const owner = JSON.stringify([request._id,recordId(request.assignedToUserId)]);
 const ownerRef = useRef(owner); ownerRef.current = owner;
 const link = role === 'admin' && links.owner === owner ? links.items.find(item=>usableAdvisorLink(item,request)) : undefined;
 const url = link?.url || '';
 const expired = !link && links.owner === owner && links.items.some(item =>
   recordId(item.medicalReviewRequestId) === request._id && recordId(item.reviewerUserId) === recordId(request.assignedToUserId)
   && !item.revokedAt && (item.status === 'expired' || (item.expiresAt && +new Date(item.expiresAt) <= Date.now())));
 const dirtyMethod = method !== request.advisorResponseMethod;
 useEffect(() => { setMethod(initialMethod); }, [owner, initialMethod]);
 useEffect(() => {
   let active = true; ownerRef.current = owner; setLinks({owner,items:[]}); setNotice(''); setError(''); setLinkError(''); setBusy(false);
   if(role === 'admin' && request._id) {
     setLoadingLinks(true);
     medicalReviewRequestsApi.getAccessLinks(request._id).then(response=>{
       if(active) setLinks({owner,items:response.data || []});
     }).catch(e=>{if(active)setLinkError(apiErrorMessage(e,'Could not load advisor links. Retry or generate a new link.'));})
       .finally(()=>{if(active)setLoadingLinks(false);});
   } else setLoadingLinks(false);
   return ()=>{active=false; if(ownerRef.current===owner)ownerRef.current='';};
 }, [owner,role,loadAttempt,result]);
 useEffect(()=>{
   if(!link?.expiresAt)return;
   const timer=setTimeout(()=>tick(v=>v+1),Math.min(2147483647,Math.max(0,+new Date(link.expiresAt)-Date.now()+1)));
   return ()=>clearTimeout(timer);
 },[link]);
 const save = async(action:'set_method'|'mark_sent')=>{
   if(!method || busy || (action==='mark_sent' && (!link || dirtyMethod || loadingLinks)))return;
   setBusy(true);setError('');setNotice('');
   try {
     const r=await medicalReviewRequestsApi.updateAdvisorHandoff(request._id!,{action,responseMethod:method,expectedUpdatedAt:request.updatedAt});
     if(ownerRef.current!==owner)return;
     onSaved(r.data);setNotice(action==='mark_sent'?'Sent to advisor recorded.':'Response method saved.');
   } catch(e) {if(ownerRef.current===owner)setError(apiErrorMessage(e,'Handoff could not be saved. Refresh and retry.'));}
   finally {if(ownerRef.current===owner)setBusy(false);}
 };
 const generate = async()=>{
   if(busy || loadingLinks)return;
   setBusy(true);setError('');
   try {
     const r=await medicalReviewRequestsApi.createAccessLink(request._id!);
     if(ownerRef.current!==owner)return;
     if(!usableAdvisorLink(r.data,request))throw new Error('Generated link does not match this MRR and advisor. Reload and retry.');
     setLinks({owner,items:[r.data]});setLinkError('');setNotice(result || sent ? 'New link ready. Share it with the assigned advisor.' : 'Link generated. Send it manually, then mark sent.');
   }catch(e){if(ownerRef.current===owner)setError(apiErrorMessage(e,'Could not generate the review link'));}
   finally{if(ownerRef.current===owner)setBusy(false);}
 };
 return <Card className="my-4"><section id="advisor-handoff" aria-label="Send to medical advisor" className="space-y-3">
   {!hideMethodControls&&<h2 className="text-lg font-semibold">Send to medical advisor</h2>}
   <p>Advisor: {advisor?[advisor.firstName,advisor.lastName].filter(Boolean).join(' ')||advisor.email:'Not assigned — assign an active advisor first'}</p>
   <p role="status">{result?request.advisorAnswer&&!request.reviewDecision?'Advisor replied — awaiting final confirmation':`Result received — ${request.reviewDecision}`:sent?`Waiting for advisor — ${request.advisorResponseMethod==='whatsapp_reply'?'WhatsApp reply':request.advisorResponseMethod==='review_link'?'link response':'choose response method'}`:'Created / Ready to send'}</p>
   {sent&&<p>Sent {request.advisorSentAt?new Date(request.advisorSentAt).toLocaleString():'(date unavailable)'} · {request.advisorSentBy||'Staff'}</p>}
   {!hideMethodControls&&<label className="block">Expected response method<select aria-label="Expected response method" className="mt-1 w-full rounded border p-2" value={method} disabled={busy||result} onChange={e=>setMethod(e.target.value as typeof method)}><option value="">Choose response method</option><option value="review_link">Review link — advisor submits online</option><option value="whatsapp_reply">WhatsApp reply — staff records result</option></select></label>}
   {!result && <p className="text-sm">Either method can be sent through WhatsApp. Sending is manual; copying, opening and downloading do not mark delivery or record a clinical result.</p>}
   <div className="flex flex-wrap gap-2">
     {!hideMethodControls&&<AppleButton variant="secondary" disabled={busy||result||!method||!dirtyMethod||!advisor} onClick={()=>void save('set_method')}>Save response method</AppleButton>}
     <AppleButton variant="secondary" disabled={busy||loadingLinks||role!=='admin'||!advisor} onClick={()=>void generate()}>{url?'Generate another review link':'Generate review link'}</AppleButton>
     {url&&!result&&<MedicalReviewShareMessage request={request} contextClient={contextClient} url={url} rawCopyLabel="Copy review link"/>}
     {role!=='admin'&&<p>Ask an administrator to generate a scoped review link.</p>}
     {!sent&&!result&&<AppleButton disabled={busy||loadingLinks||!method||dirtyMethod||!advisor||!link} onClick={()=>void save('mark_sent')}>Mark sent to advisor</AppleButton>}
     {sent&&!result&&method==='whatsapp_reply'&&role==='admin'&&<AppleButton onClick={()=>setReply(true)}>Record WhatsApp reply</AppleButton>}
   </div>
   {result && url && <ReviewReference key={url} url={url} />}
   {result && !url && !loadingLinks && !expired && !linkError && role === 'admin' && <p>No active review link. Generate one to share this review with the assigned advisor.</p>}
   {expired && role === 'admin' && <p className="rounded-lg bg-amber-50 p-3 text-amber-900">The review link has expired. Generate a new link and share it with the assigned advisor.</p>}
   {link?.expiresAt && <p className="text-sm">Review link expires {new Date(link.expiresAt).toLocaleString()}.</p>}
   {loadingLinks?<p role="status">Checking advisor links…</p>:!link&&!sent&&!result&&<p className="text-sm">Generate an active review link before marking sent to advisor. Save your response method first.</p>}
   {!result&&dirtyMethod&&method&&<p className="text-sm">Save the response method before marking sent.</p>}
   {linkError&&<div><p role="alert">{linkError}</p><AppleButton variant="secondary" disabled={busy} onClick={()=>setLoadAttempt(v=>v+1)}>Retry advisor links</AppleButton></div>}
   {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
   {reply&&<MedicalReviewWhatsAppForm request={request} advisors={advisors} onClose={()=>setReply(false)} onSaved={r=>{onSaved(r);setReply(false)}} workMode={{action:'reply',save:async input=>(await medicalReviewRequestsApi.recordManualWhatsAppReply(request._id!,input)).data}}/>}
 </section></Card>;
}

function ReviewReference({url}: {url: string}) {
  const field = useRef<HTMLInputElement>(null);
  const [feedback, setFeedback] = useState('');
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback('Review link copied.');
    } catch {
      field.current?.focus();
      field.current?.select();
      setFeedback('Clipboard unavailable. Copy the selected link manually.');
    }
  }
  return <div className="space-y-2">
    <label className="block text-sm font-medium">
      Advisor review link
      <input ref={field} readOnly value={url} onFocus={event => event.target.select()}
        className="mt-1 w-full rounded border p-2 text-sm" />
    </label>
    <AppleButton variant="secondary" onClick={() => void copy()}>Copy review link</AppleButton>
    {feedback && <p role="status">{feedback}</p>}
  </div>;
}
