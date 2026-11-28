import React, { useEffect, useState } from 'react';
import { scratchpadApi, ScratchpadReceipt } from '../services/api';
import { useFinancePermission } from '../finance/FinanceAccessContext';
import AppleButton from './AppleButton';

export default function ScratchpadRefundMatch({receipt,onComplete}:{receipt:ScratchpadReceipt;onComplete:(row:ScratchpadReceipt)=>void}) {
 const can=useFinancePermission();const [saved,setSaved]=useState(receipt);const pending=saved.reconciliationPending?saved.reconciliation:null;
 const [mode,setMode]=useState('convert'),[search,setSearch]=useState(''),[rows,setRows]=useState<any[]>([]),[chosen,setChosen]=useState(''),[reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let active=true;setLoading(true);setChosen('');setConfirmed(false);const timer=setTimeout(()=>{scratchpadApi.refundCandidates(receipt._id,{mode,search}).then(({data})=>{if(active)setRows(data.payments)}).catch(()=>{if(active)setError('Could not load payments. Change the search to retry.');}).finally(()=>{if(active)setLoading(false)});},200);return()=>{active=false;clearTimeout(timer)}},[receipt._id,mode,search]);
 const id=(v:any)=>typeof v==='object'?v?._id:v;
 return <form className="space-y-4" onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);setError('');try{const {data}=await scratchpadApi.refund(receipt._id,{revision:saved.revision,action:mode,originalPaymentId:chosen,paymentId:chosen,reason,confirm:pending?true:confirmed});onComplete(data)}catch(e:any){try{setSaved((await scratchpadApi.detail(receipt._id)).data)}catch{}setError(e?.response?.data?.message||'Could not finish refund. Retry to resume the confirmed refund.')}finally{setBusy(false)}}}>
  <h3 className="text-lg font-semibold">Record outgoing refund</h3>
  <p>{receipt.amount} {receipt.currency} · {receipt.receivedDate}. This is money returned to the client. The selected original payment determines its client, booking and payment request. No email is sent.</p>
  {pending?<p role="status">Retry the confirmed refund for original payment {pending.originalPaymentId}. Reason: {pending.reason}. Its target and amount are locked.</p>:<fieldset disabled={busy} className="space-y-3">
   <label className="block">Refund action<select className="w-full rounded-lg border p-2" value={mode} onChange={e=>setMode(e.target.value)}><option value="convert">Record a refund against an original payment</option><option value="link">Link an already recorded refund</option></select></label>
   <label className="block">Search payment or client<input className="w-full rounded-lg border p-2" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Payment number, client number or name"/></label>
   <label className="block">{mode==='link'?'Existing refund':'Original payment'}<select aria-label={mode==='link'?'Existing refund':'Original payment'} className="w-full rounded-lg border p-2" required value={chosen} onChange={e=>{setChosen(e.target.value);setConfirmed(false)}}><option value="">{loading?'Loading…':'Select payment'}</option>{rows.map(p=><option key={p._id} value={p._id}>#{p.display_id||p._id} · {p.clientId?.firstName} {p.clientId?.lastName} · Client #{p.clientId?.display_id||id(p.clientId)} · {p.amount} {p.currency}{mode==='convert'?` · ${p.remaining} refundable`:''}{p.bookingId?` · Booking #${p.bookingId.bookingNumber||id(p.bookingId)}`:''}</option>)}</select></label>
   {!loading&&!rows.length&&<p>No matching payments. Try a payment/client number. Only compatible completed monetary payments are offered; split or pending payments need the payment allocation workflow.</p>}
   <label className="block">Refund reason<input required maxLength={500} className="w-full rounded-lg border p-2" value={reason} onChange={e=>setReason(e.target.value)}/></label>
   <label className="flex gap-2"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>I checked the original transaction, client, provider and account and confirm this refund.</label>
  </fieldset>}
  {error&&<p role="alert" className="text-red-700">{error}</p>}
  <AppleButton type="submit" disabled={busy||!can('finance.refund')||(!pending&&(!chosen||!confirmed||!reason.trim()))}>{busy?'Saving…':pending?'Retry confirmed refund':mode==='link'?'Confirm link to existing refund':'Confirm refund'}</AppleButton>
  {!can('finance.refund')&&<p>Refund permission is required to reconcile outgoing money.</p>}
 </form>;
}
