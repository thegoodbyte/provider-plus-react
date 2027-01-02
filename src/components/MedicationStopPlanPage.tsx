import { useAuth } from '../context/AuthContext';
import MedicalPreparationCalendar from './MedicalPreparationCalendar';
import PreparationIdentity from './PreparationIdentity';
import {api} from '../services/api';
import React, { useEffect, useState } from 'react';
import { ArrowLeft, CalendarDays, Plus, Save, Trash2 } from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { preparationDate } from '../utils/preparationDate';
import { bookingFlowApi, bookingsApi } from '../services/api';

type Entry = { id?: string; name: string; category: string; action: string; instruction: string; internalNote: string; taperPlan: string; dueDate: string; daysBeforeRetreat: string; monthsBeforeRetreat: string; isBlocking: boolean };
const emptyEntry = (): Entry => ({ name: '', category: 'medication', action: 'stop', instruction: '', internalNote: '', taperPlan: '', dueDate: '', daysBeforeRetreat: '', monthsBeforeRetreat: '', isBlocking: true });

const MedicationStopPlanPage: React.FC = () => {
  const { bookingId = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const readOnly = Boolean(user?.readOnly);
  const canApprove = ['medical_staff', 'medical_advisor'].includes(user?.role);
  const [entries, setEntries] = useState<Entry[]>([emptyEntry()]);
  const [retreatStart, setRetreatStart] = useState('');
  const [context,setContext]=useState<any>(null),[archiveReason,setArchiveReason]=useState('');
  const [view, setView] = useState<'list' | 'calendar'>('list');
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [dirty, setDirty] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [allClear, setAllClear] = useState(false);
  const [allClearNote, setAllClearNote] = useState('');
  const [lifecycle, setLifecycle] = useState('new'); const [overallClientMessage, setOverallClientMessage] = useState(''); const [internalMedicalNote, setInternalMedicalNote] = useState(''); const [remindersPaused, setRemindersPaused] = useState(false); const [source, setSource] = useState(() => { const params = new URLSearchParams(window.location.search); return { medicationFormId: params.get('medicationFormId') || '', artifactId: params.get('artifactId') || '', medicalReviewRequestId: params.get('medicalReviewRequestId') || '' }; });

  useEffect(() => {
    let active = true;
    setLoading(true); setLoadError(''); setRetreatStart(''); setDirty(false); setMessage('');
    bookingsApi.getOneFresh(bookingId).then(({ data }: any) => { if (!active) return; setContext(data); const start = data?.retreatId?.startDate; if (start) { setRetreatStart(preparationDate(new Date(start), { daysBeforeRetreat: 0 }).toISOString().slice(0, 10)); setMonth(preparationDate(new Date(start), { daysBeforeRetreat: 0 }).toISOString().slice(0, 7)); } }).catch(() => active && setMessage('Retreat date unavailable. Reload before using relative dates.'));
    bookingFlowApi.getMedicationStopPlan(bookingId).then(({ data }) => {
      if (!active) return;
      const allClearItem = (data || []).find((item: any) => item.metadata?.medicationStopPlanAllClear && item.status !== 'cancelled');
      setAllClear(Boolean(allClearItem));
      setAllClearNote(allClearItem?.description || '');
      const metadata = (data || [])[0]?.metadata || {}; setLifecycle(metadata.planLifecycle || ((data || []).length ? 'published' : 'new')); setOverallClientMessage(metadata.overallClientMessage || ''); setInternalMedicalNote(metadata.internalMedicalNote || ''); setRemindersPaused(Boolean(metadata.remindersPaused)); setSource(current => ({ medicationFormId: current.medicationFormId || metadata.medicationFormId, artifactId: current.artifactId || metadata.artifactId, medicalReviewRequestId: current.medicalReviewRequestId || metadata.medicalReviewRequestId }));
      const mapped = (data || []).filter((item: any) => !item.metadata?.medicationStopPlanAllClear).map((item: any) => ({
        id: item._id, name: item.title || '', category: item.metadata?.stopCategory || 'medication',
        instruction: item.description || '', internalNote: item.metadata?.internalNote || '', action: item.metadata?.action || 'stop', taperPlan: item.metadata?.taperPlan || '', daysBeforeRetreat: item.metadata?.daysBeforeRetreat == null ? '' : String(item.metadata.daysBeforeRetreat),
        monthsBeforeRetreat: item.metadata?.monthsBeforeRetreat == null ? '' : String(item.metadata.monthsBeforeRetreat),
        dueDate: item.dueDate ? new Date(item.dueDate).toISOString().slice(0, 10) : '', isBlocking: item.isBlocking !== false,
      })).filter((item: Entry) => item.name);
      setEntries(mapped.length ? mapped : [emptyEntry()]);
    }).catch(() => active && setLoadError('Could not load the existing calendar. Reload to avoid overwriting it.')).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [bookingId]);

  const markEdited = () => { setDirty(true); setMessage(''); };
  const nextStep = () => {
    if (readOnly) return 'This preview is read-only. Open a writable session to make changes.';
    if (saving) return 'Updating calendar…';
    if (dirty || lifecycle === 'new') return 'Choose Save draft first. Medical approval is required before you can publish to IR.';
    if (lifecycle === 'draft') return canApprove
      ? 'Review the saved draft and choose Medical approve to enable Publish to IR.'
      : 'Ask medical staff or a medical advisor to approve this draft. Reload after approval to publish to IR.';
    if (lifecycle === 'approved') return 'Medically approved. Choose Publish to IR to share this version with the client.';
    if (lifecycle === 'published') return 'Published to IR. Changes require a new draft and medical approval.';
    return '';
  };

  const update = (index: number, changes: Partial<Entry>) => { markEdited(); setEntries(current => current.map((entry, position) => position === index ? { ...entry, ...changes } : entry)); };
  const save = async () => {
    setSaving(true); setMessage('');
    try {
      if (!allClear && !entries.length) throw new Error('Add a calendar item before saving.');
      for (const entry of allClear ? [] : entries) {
        if (!entry.name.trim() || !entry.instruction.trim()) throw new Error('Each item needs a name and advisor instruction.');
        if ((entry.daysBeforeRetreat !== '' || entry.monthsBeforeRetreat !== '') && !retreatStart) throw new Error('A retreat start date is required for relative dates.');
        preparationDate(new Date(retreatStart), entry);
      }
      const { data } = await bookingFlowApi.saveMedicationStopPlan(bookingId, allClear ? [] : entries, allClear, allClearNote, { overallClientMessage, internalMedicalNote, remindersPaused, ...source });
      if (data?.[0]?.metadata?.planLifecycle !== 'draft') throw new Error('Draft save was not confirmed. Reload to check the calendar.');
      setLifecycle('draft');
      setDirty(false);
      setMessage('Draft saved. It is private until medically approved and explicitly published.');
    } catch (error: any) {
      setMessage(error?.response?.data?.message || error.message || 'Could not save the plan.');
    } finally { setSaving(false); }
  };

  const transition = async (action: 'approved' | 'published') => { setSaving(true); setMessage(''); try { const { data } = action === 'approved' ? await bookingFlowApi.approveMedicationStopPlan(bookingId) : await bookingFlowApi.publishMedicationStopPlan(bookingId); if (data?.[0]?.metadata?.planLifecycle !== action) {
      setMessage('Status change was not confirmed. Reload to check the calendar.');
      return;
    }
    setLifecycle(action); } catch (error: any) { setMessage(error?.response?.data?.message || 'Could not update calendar status.'); } finally { setSaving(false); } };

  return <div className="min-h-screen bg-gradient-to-br from-violet-50 via-white to-sky-50 p-5 md:p-8">
    <div className="mx-auto max-w-5xl">
      <button onClick={() => navigate(-1)} className="mb-4 flex items-center gap-2 text-sm text-slate-600"><ArrowLeft size={16}/> Back to booking</button>
      <header className="mb-6 rounded-2xl border border-violet-200 bg-white/90 p-6 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-violet-600"><CalendarDays size={17}/> Medical advisor tool</div>
        <h1 className="mt-2 text-3xl font-semibold text-slate-900">Medical Preparation Calendar</h1>
        {context&&<><PreparationIdentity client={context.clientId} booking={context} retreat={context.retreatId} prefix={window.location.pathname.startsWith('/medical/')?'/medical':'/admin'}/><a className="text-teal-700 underline" href={`${window.location.pathname.startsWith('/medical/')?'/medical':'/admin'}/medical-preparation?bookingId=${bookingId}`}>View booking preparation items / calendar</a></>}
        <p className="mt-2 text-sm text-slate-600">Build the client’s dated preparation calendar. Each date becomes a booking requirement and receives the configured reminder sequence.</p>
        <div className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Enter only instructions approved by the medical advisor. The system never invents tapering or stopping advice.</div>
        <div className="mt-3 font-semibold">Status: {lifecycle.replace(/_/g, ' ')}</div>
      </header>
      {loadError ? <div role="alert">{loadError}</div> : loading ? <div className="p-10 text-center">Loading plan…</div> : <fieldset disabled={saving || readOnly} className="min-w-0 space-y-4" onChange={event => { if ((event.target as HTMLInputElement).type !== 'month') markEdited(); }}>
        <p>Retreat starts: <strong>{retreatStart || 'Date unavailable'}</strong>. Days and calendar months are different: 17 November minus 30 days is 18 October; minus one month is 17 October.</p>
        {source.medicalReviewRequestId && <p>Linked to medical review request. Enter the advisor’s preparation instructions below.</p>}
        <div className="flex gap-3"><button aria-pressed={view === 'list'} onClick={() => setView('list')}>List view</button><button aria-pressed={view === 'calendar'} onClick={() => setView('calendar')}>Calendar view</button></div>
        {view === 'calendar' && <MedicalPreparationCalendar month={month} onMonthChange={setMonth} items={allClear ? [] : entries.flatMap(entry => { try { return [{ name: entry.name, instruction: entry.instruction, date: preparationDate(new Date(retreatStart), entry).toISOString().slice(0, 10) }]; } catch { return []; } })} />}
        <section className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 md:grid-cols-2"><label className="text-sm">General message shown to client<textarea value={overallClientMessage} onChange={e=>setOverallClientMessage(e.target.value)} className="mt-1 w-full rounded-xl border p-3" /></label><label className="text-sm">Internal medical note — never shown in IR<textarea value={internalMedicalNote} onChange={e=>setInternalMedicalNote(e.target.value)} className="mt-1 w-full rounded-xl border p-3" /></label><label className="flex items-center gap-2"><input type="checkbox" checked={remindersPaused} onChange={e=>setRemindersPaused(e.target.checked)}/> Pause reminders for this booking plan</label></section>
        <section className={`rounded-2xl border p-5 shadow-sm ${allClear ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-white'}`}>
          <div className="flex items-start gap-3"><input id="medication-plan-all-clear" type="checkbox" className="mt-1" checked={allClear} onChange={event => setAllClear(event.target.checked)}/><span><label htmlFor="medication-plan-all-clear" className="block font-semibold text-slate-900">All good — nothing to prepare</label><small className="text-slate-600">Use after medical review confirms that the client has no medication or substance preparation instructions.</small></span></div>
          {allClear && <label className="mt-4 block text-sm text-slate-600">Optional client message<textarea value={allClearNote} onChange={event => setAllClearNote(event.target.value)} rows={2} className="mt-1 w-full rounded-xl border border-emerald-200 bg-white px-3 py-2.5" placeholder="No medication changes are required before your retreat."/></label>}
        </section>
        {view === 'list' && !allClear && entries.map((entry, index) => <section key={index} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between"><strong>Calendar item {index + 1}</strong><button onClick={() => { markEdited(); setEntries(current => current.filter((_, position) => position !== index)); }} className="rounded-lg p-2 text-rose-600"><Trash2 size={17}/></button></div>
          <div className="grid gap-4 md:grid-cols-2">
            <label className="text-sm text-slate-600">Medication or substance<input value={entry.name} onChange={event => update(index, { name: event.target.value })} className="mt-1 w-full rounded-xl border border-sky-200 px-3 py-2.5 outline-none focus:ring-2 focus:ring-sky-200"/></label>
            <label className="text-sm text-slate-600">Stop date<input type="date" value={entry.dueDate} onChange={event => update(index, { dueDate: event.target.value, daysBeforeRetreat: '', monthsBeforeRetreat: '' })} className="mt-1 w-full rounded-xl border border-sky-200 px-3 py-2.5 outline-none focus:ring-2 focus:ring-sky-200"/></label>
            <label className="text-sm text-slate-600">Or days before retreat<input type="number" min="0" value={entry.daysBeforeRetreat} onChange={event => update(index, { daysBeforeRetreat: event.target.value, monthsBeforeRetreat: '', dueDate: '' })} className="mt-1 w-full rounded-xl border border-sky-200 px-3 py-2.5"/></label>
            <label className="text-sm text-slate-600">Or calendar months before retreat<input type="number" min="0" step="1" value={entry.monthsBeforeRetreat} onChange={event => update(index, { monthsBeforeRetreat: event.target.value, daysBeforeRetreat: '', dueDate: '' })} className="mt-1 w-full rounded-xl border p-3"/></label>
            <output className="text-sm">Preparation date: {(() => { try { return preparationDate(new Date(retreatStart), entry).toISOString().slice(0,10); } catch { return 'Set a valid date or retreat offset'; } })()}</output>
            <label className="text-sm text-slate-600">Action<select value={entry.action} onChange={event => update(index, { action: event.target.value })} className="mt-1 w-full rounded-xl border p-2"><option value="last_dose">Last dose on</option><option value="stop">Do not take from</option><option value="reduce">Reduce</option><option value="continue">Continue</option><option value="discuss">Discuss</option><option value="avoid">Avoid</option></select></label>
            <label className="text-sm text-slate-600">Category<select value={entry.category} onChange={event => update(index, { category: event.target.value })} className="mt-1 w-full rounded-xl border border-sky-200 bg-white px-3 py-2.5"><option value="medication">Medication</option><option value="supplement">Supplement</option><option value="drug">Recreational substance</option><option value="alcohol">Alcohol</option><option value="other">Other</option></select></label>
            <label className="flex items-center gap-2 self-end rounded-xl bg-violet-50 px-3 py-3 text-sm"><input type="checkbox" checked={entry.isBlocking} onChange={event => update(index, { isBlocking: event.target.checked })}/> Required for medical clearance</label>
            <label className="text-sm text-slate-600 md:col-span-2">Instruction shown to client<textarea aria-label="Instruction shown to client" required value={entry.instruction} onChange={event => update(index, { instruction: event.target.value })} rows={3} className="mt-1 w-full rounded-xl border border-sky-200 px-3 py-2.5 outline-none focus:ring-2 focus:ring-sky-200"/></label>
            <label className="text-sm text-slate-600 md:col-span-2">Advisor-authored taper / wean-off detail (optional)<textarea value={entry.taperPlan} onChange={event => update(index, { taperPlan: event.target.value })} rows={2} className="mt-1 w-full rounded-xl border border-sky-200 px-3 py-2.5 outline-none focus:ring-2 focus:ring-sky-200"/></label>
            <label className="text-sm text-slate-600 md:col-span-2">Internal note — never shown in IR<textarea value={entry.internalNote} onChange={event => update(index, { internalNote: event.target.value })} rows={2} className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5"/></label>
          </div>
        </section>)}
        <div role="status" className="rounded-xl bg-violet-50 p-4 text-sm text-violet-950">
          {message && <p className="mb-1">{message}</p>}
          <p className="font-semibold">{nextStep()}</p>
        </div>
        <div className="flex flex-wrap justify-between gap-3"><button disabled={allClear} onClick={() => { markEdited(); setView('list'); setEntries(current => [...current, emptyEntry()]); }} className="flex items-center gap-2 rounded-xl border border-violet-300 bg-white px-4 py-2.5 text-sm font-semibold text-violet-700 disabled:opacity-40"><Plus size={17}/> Add calendar item</button><span className="flex flex-wrap gap-2"><button disabled={saving || !dirty} onClick={save} className="rounded-xl bg-slate-700 px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40"><Save size={17} className="inline"/> Save draft</button><button disabled={saving || dirty || !canApprove || lifecycle!=='draft'} onClick={() => void transition('approved')} className="rounded-xl bg-amber-600 px-4 py-2 text-white disabled:opacity-40">Medical approve</button><button disabled={saving || dirty || lifecycle!=='approved'} onClick={() => void transition('published')} className="rounded-xl bg-emerald-700 px-4 py-2 text-white disabled:opacity-40">Publish to IR</button></span></div>
        <details className="rounded-xl border p-4"><summary>Archive booking preparation plan</summary><p>Retains clinical history and cancels pending preparation reminders. Save or discard edits before archiving.</p><label>Reason<input value={archiveReason} onChange={e=>{e.stopPropagation();setArchiveReason(e.target.value);}} className="m-2 rounded border p-2"/></label><button disabled={saving||dirty||!archiveReason.trim()} onClick={async()=>{setSaving(true);try{await api.post(`/medical-preparation/bookings/${bookingId}/archive`,{reason:archiveReason});setMessage('Preparation plan archived. Pending reminders cancelled.');setLifecycle('cancelled');setEntries([]);}catch(e:any){setMessage(e.response?.data?.message||'Unable to archive plan');}finally{setSaving(false);}}}>Archive plan</button></details>
      </fieldset>}
    </div>
  </div>;
};
export default MedicationStopPlanPage;
