import React, { useEffect, useRef, useState } from 'react';
import { MedicalReviewRequest } from '../types';
import AppleButton from './AppleButton';
import { medicalReviewShareMessage } from './medicalReviewShareText';

export default function MedicalReviewShareMessage({request,url,contextClient,rawCopyLabel='Copy link'}:{request:MedicalReviewRequest;url:string;contextClient?:any;rawCopyLabel?:string}) {
  const text = medicalReviewShareMessage(request,url,contextClient);
  const preview = useRef<HTMLTextAreaElement>(null);
  const [notice,setNotice]=useState(''),[error,setError]=useState('');
  useEffect(()=>{setNotice('');setError('')},[text]);
  const copy=async(value:string)=>{
    setNotice('');setError('');
    try { await navigator.clipboard.writeText(value);setNotice(value===url?'Link copied. This does not mark it sent.':'WhatsApp message copied. This does not mark it sent.'); }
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
    {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
  </div>;
}
