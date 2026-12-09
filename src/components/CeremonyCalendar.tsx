import AppleButton from './AppleButton';
import React, { useMemo, useState } from 'react';
import './Ceremonies.css';
import dayjs from 'dayjs';
import { Ceremony, Retreat } from '../types';
import { formatCalendarDate } from '../utils/dateFormat';

export const ceremonyDayKey = (value: string | Date) => value instanceof Date ? value.toISOString().slice(0,10) : String(value).slice(0,10);
export const ceremonyCalendarDays = (month: string) => {
  const first = dayjs(month + '-01');
  const start = first.subtract((first.day() + 6) % 7, 'day');
  return Array.from({ length: 42 }, (_, i) => start.add(i, 'day').format('YYYY-MM-DD'));
};
export default function CeremonyCalendar({ ceremonies, retreats, onEdit }: { ceremonies: Ceremony[]; retreats: Retreat[]; onEdit: (c: Ceremony) => void }) {
  const [month, setMonth] = useState(dayjs().format('YYYY-MM'));
  const days = useMemo(() => ceremonyCalendarDays(month), [month]);
  const label = (c: Ceremony) => {
    const id = typeof c.retreatId === 'object' ? c.retreatId?._id : c.retreatId;
    const retreat = retreats.find(r => r._id === id);
    return retreat ? retreat.code || retreat.retreatCode || retreat.name : id ? 'Retreat' : 'Standalone';
  };
  return <section aria-label="Ceremony calendar">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <AppleButton type="button" variant="secondary" className="rounded border px-3 py-2" onClick={() => setMonth(dayjs(month+'-01').subtract(1,'month').format('YYYY-MM'))}>Previous month</AppleButton>
      <label className="font-semibold">Calendar month<input aria-label="Calendar month" type="month" className="ml-2 rounded border p-2" value={month} onChange={e => { if (/^\d{4}-\d{2}$/.test(e.target.value)) setMonth(e.target.value); }}/></label>
      <AppleButton type="button" variant="secondary" className="rounded border px-3 py-2" onClick={() => setMonth(dayjs(month+'-01').add(1,'month').format('YYYY-MM'))}>Next month</AppleButton>
    </div>
    <table className="w-full table-fixed border-collapse" aria-label={dayjs(month+'-01').format('MMMM YYYY')}><thead><tr>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => <th key={d} className="p-1 text-xs">{d}</th>)}</tr></thead><tbody>
      {Array.from({ length: 6 }, (_, week) => <tr key={week}>{days.slice(week*7,week*7+7).map(date => <td key={date} className={`h-24 border p-1 align-top ${date.startsWith(month) ? 'bg-white' : 'bg-slate-50 text-slate-400'}`}>
        <span className="text-xs">{Number(date.slice(8))}</span>
        {ceremonies.filter(c => ceremonyDayKey(c.date) === date).sort((a,b) => String(a.startTime || '').localeCompare(String(b.startTime || '')) || a.ceremonyNumber-b.ceremonyNumber).map(c => <AppleButton key={c._id} type="button" variant="secondary" data-status={c.status || 'scheduled'} onClick={() => onEdit(c)} aria-label={`Edit ceremony #${c.ceremonyNumber} on ${formatCalendarDate(date)}, ${c.startTime || 'time not set'}, ${c.status || 'scheduled'}, ${label(c)}`} title={`${label(c)} · ${c.status || 'scheduled'}`} className={`ceremony-calendar-event my-1 block w-full break-words rounded border p-1 text-left text-[11px] leading-tight ${c.status === 'completed' ? 'border-green-300 bg-green-50 text-green-900' : c.status === 'cancelled' ? 'border-slate-300 bg-slate-100 text-slate-600' : 'border-blue-300 bg-blue-50 text-blue-900'}`}>
          <strong>#{c.ceremonyNumber}</strong><span className="block">{c.startTime || '—'}</span><span className="hidden lg:block">{label(c)} · {c.status || 'scheduled'}</span>
        </AppleButton>)}
      </td>)}</tr>)}
    </tbody></table>
    {!ceremonies.some(c => ceremonyDayKey(c.date).startsWith(month)) && <p className="mt-3 text-sm text-slate-600">No ceremonies in this month for the selected scope.</p>}
  </section>;
}
