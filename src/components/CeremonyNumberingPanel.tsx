import AppleButton from './AppleButton';
import React, { useEffect, useState } from 'react';
import { ceremoniesApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Ceremony } from '../types';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import { formatCalendarDate } from '../utils/dateFormat';
import { newRequestId } from '../utils/requestId';

export default function CeremonyNumberingPanel({ ceremonies, onReload, onBusyChange }: { ceremonies: Ceremony[]; onReload: () => void; onBusyChange: (busy: boolean) => void }) {
  const { user } = useAuth();
  const [pending, setPending] = useState<any>(null);
  const [open, setOpen] = useState(false);
  const [fromId, setFromId] = useState('');
  const [startNumber, setStartNumber] = useState('');
  const [preview, setPreview] = useState<any>(null);
  const [operationId, setOperationId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const load = async () => {
    try { const { data } = await ceremoniesApi.numberingState(); setPending(data.pending); onBusyChange(Boolean(data.pending)); }
    catch (e) { setError(apiErrorMessage(e, 'Could not load numbering state.')); }
  };
  useEffect(() => { if (user?.role === 'admin') void load(); }, [user?.role, ceremonies]); // refresh after a saved ceremony
  if (user?.role !== 'admin') return null;
  const run = async (action: () => Promise<any>, success: string) => {
    setBusy(true); setError(''); setNotice('');
    try { await action(); setNotice(success); setPreview(null); await load(); onReload(); }
    catch (e) { setError(apiErrorMessage(e, 'Numbering could not finish.')); await load(); }
    finally { setBusy(false); }
  };
  return <section aria-label="Global ceremony numbering" className="mb-4 rounded-lg border border-slate-200 bg-white p-4">
    <AppleButton type="button" variant="secondary" className="font-semibold text-blue-700 underline" onClick={() => setOpen(v => !v)} aria-expanded={open}>Reassign ceremony numbers</AppleButton>
    {error && <p role="alert" className="my-2 text-red-700">{error}</p>}
    {notice && <p role="status" className="my-2 text-green-800">{notice}</p>}
    {pending && <div role="alert" className="mt-3 rounded border border-amber-300 bg-amber-50 p-3">
      <p>A ceremony operation is unfinished. Resume it before making further numbering changes.</p>
      {pending.error && <p>{pending.error}</p>}
      <AppleButton type="button" variant="secondary" className="mt-2 rounded bg-blue-700 px-3 py-2 text-white" disabled={busy} onClick={() => run(() => ceremoniesApi.resumeNumbering(pending.id), 'Ceremony operation finished.')}>Resume ceremony operation</AppleButton>
    </div>}
    {open && !pending && <div className="mt-3 space-y-3">
      <p className="text-sm text-slate-600">Use this after adding earlier ceremonies. The preview includes this and every later ceremony across all retreats and standalone records. IDs, attendance and medical links stay attached to the same ceremony.</p>
      <div className="flex flex-wrap gap-3">
        <label className="min-w-0 flex-1">First ceremony to renumber<select aria-label="First ceremony to renumber" className="mt-1 block w-full rounded border p-2" value={fromId} onChange={e => { setFromId(e.target.value); setPreview(null); }}>
          <option value="">Choose a ceremony</option>{ceremonies.slice().sort((a,b) => String(a.date).localeCompare(String(b.date)) || a.ceremonyNumber-b.ceremonyNumber).map(c => <option key={c._id} value={c._id}>#{c.ceremonyNumber} · {formatCalendarDate(c.date)}</option>)}
        </select></label>
        <label>Starting number<input aria-label="Starting ceremony number" type="number" min="1" className="mt-1 block w-full rounded border p-2" placeholder="After previous ceremony" value={startNumber} onChange={e => { setStartNumber(e.target.value); setPreview(null); }}/></label>
      </div>
      <AppleButton type="button" variant="secondary" className="rounded border border-blue-700 px-3 py-2 text-blue-700" disabled={busy || !fromId} onClick={async () => {
        setBusy(true); setError(''); setNotice('');
        try { const { data } = await ceremoniesApi.previewNumbers({ fromId, ...(startNumber ? { startNumber: Number(startNumber) } : {}) }); setPreview(data); setOperationId(newRequestId()); }
        catch (e) { setError(apiErrorMessage(e, 'Preview could not be created.')); }
        finally { setBusy(false); }
      }}>Preview numbering changes</AppleButton>
      {preview && <div>
        <p className="mb-2">{preview.rows.length} ceremonies in this plan. Nothing changes until you apply.</p>
        <div className="max-h-72 overflow-auto"><table className="w-full text-left text-sm"><thead><tr><th>Date</th><th>Current number</th><th>New number</th></tr></thead><tbody>{preview.rows.map((r: any) => <tr key={r.id}><td className="py-2">{formatCalendarDate(r.date)}</td><td>#{r.oldNumber}</td><td>#{r.newNumber}</td></tr>)}</tbody></table></div>
        <AppleButton type="button" variant="secondary" disabled={busy} className="mt-3 rounded bg-blue-700 px-4 py-2 font-semibold text-white" onClick={() => run(() => ceremoniesApi.applyNumbers({ fromId, startNumber: preview.rows[0].newNumber, snapshotHash: preview.snapshotHash, operationId }), 'Ceremony numbers updated. Historical numbers remain in the audit history.')}>Apply these numbering changes</AppleButton>
      </div>}
    </div>}
  </section>;
}
