import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle } from 'lucide-react';
import { MedicalReviewRequest } from '../types';
import AppleButton from './AppleButton';
import { medicalReviewShareMessage } from './medicalReviewShareText';

// PPVC-1114: same field-preference order already used for retreat search text
// elsewhere in the MRR UI (MedicalReviewRequestsPage.tsx's getRetreatSearchText)
// -- a short code/retreatCode reads naturally as "#JNO-11-06-26", matching how
// retreats are referenced elsewhere in this admin and how their WhatsApp
// groups are actually named, with the full name as a fallback.
const retreatGroupLabel = (retreat: unknown): string => {
  if (!retreat || typeof retreat === 'string') return '';
  const value = retreat as { code?: string; retreatCode?: string; name?: string };
  return value.code || value.retreatCode || value.name || '';
};

export default function MedicalReviewShareMessage({request,url,contextClient,rawCopyLabel='Copy link'}:{request:MedicalReviewRequest;url:string;contextClient?:any;rawCopyLabel?:string}) {
  const text = medicalReviewShareMessage(request,url,contextClient);
  const retreatLabel = retreatGroupLabel(request.retreatId);
  const preview = useRef<HTMLTextAreaElement>(null);
  const [notice,setNotice]=useState(''),[popup,setPopup]=useState(''),[error,setError]=useState('');
  useEffect(()=>{setNotice('');setPopup('');setError('')},[text]);
  useEffect(()=>{
    if (!popup) return;
    const timer = window.setTimeout(()=>setPopup(''), 6000);
    return () => window.clearTimeout(timer);
  },[popup]);
  const copy=async(value:string)=>{
    setNotice('');setPopup('');setError('');
    try {
      await navigator.clipboard.writeText(value);
      if (value===url) { setNotice('Link copied. This does not mark it sent.'); return; }
      setPopup(retreatLabel ? `Paste into the WhatsApp group for retreat #${retreatLabel}.` : 'WhatsApp message copied.');
    }
    catch { setError('Clipboard unavailable. Select and copy the WhatsApp message below.');preview.current?.focus();preview.current?.select(); }
  };
  return <div className="w-full space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      <AppleButton variant="secondary" onClick={()=>void copy(url)}>{rawCopyLabel}</AppleButton>
      <AppleButton variant="secondary" onClick={()=>void copy(text)}>Copy WhatsApp message</AppleButton>
      <a className="text-sm underline" href={'https://wa.me/?text='+encodeURIComponent(text)} target="_blank" rel="noopener noreferrer">Share via WhatsApp</a>
    </div>
    <label className="block text-sm">WhatsApp message<textarea aria-label="WhatsApp message" ref={preview} readOnly rows={3} value={text} onFocus={event=>event.currentTarget.select()} className="mt-1 block w-full resize-y rounded-lg border border-slate-300 bg-white p-2 text-sm"/></label>
    {notice&&<p role="status" className="text-sm">{notice}</p>}
    {popup && (
      <div role="status" className="flex items-start gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm font-medium text-green-800 shadow-sm">
        <CheckCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-green-500" aria-hidden="true" />
        <span>Copied! {popup} <span className="font-normal text-green-700">This does not mark it sent.</span></span>
      </div>
    )}
    {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
  </div>;
}
