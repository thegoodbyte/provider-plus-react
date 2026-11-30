import {parseCalendarDate} from '../utils/dateFormat';
import { bookingFinancialSummary, BookingFinancialSource } from './bookingFinancialSummary';
export function bookingEditorPreview(mode: 'create'|'edit', booking: BookingFinancialSource|null, price: number, currency: string) {
 const ledger = bookingFinancialSummary(booking);
 const paid = mode === 'edit' ? ledger.netPaid : 0;
 const paidCurrency = mode === 'edit' ? booking?.currency || currency : currency;
 const known = mode === 'create' || (paidCurrency === currency && ledger.state !== 'unreconciled');
 return {paid, paidCurrency, known, balance: known ? Math.max(0, Number(price || 0)-paid) : null, overpayment: known ? Math.max(0,paid-Number(price || 0)) : null};
}
export function bookingNights(arrival: string, departure: string): number|null {
 const day=(value:string)=>{const match=/^(\d{4})-(\d{2})-(\d{2})/.exec(value);return match?Date.UTC(+match[1],+match[2]-1,+match[3]):NaN;};
 const a=day(arrival),b=day(departure);return Number.isFinite(a)&&Number.isFinite(b)&&b>=a?Math.round((b-a)/86400000):null;
}
export const bookingEditorMoney=(value:number,currency:string)=>`${new Intl.NumberFormat('en-GB',{maximumFractionDigits:2}).format(value)} ${currency}`;
export const bookingEditorDate=(value:string)=>{
 const date=new Date(value);if(!value||!Number.isFinite(+date))return 'Choose date';
 const day=new Intl.DateTimeFormat('en-GB',{weekday:'short',day:'numeric',month:'short',year:'numeric'}).format(date).replace(',','');
 return `${day} · ${new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit',hour12:false}).format(date)}`;
};
export const bookingEditorShortDate=(value:string)=>{const date=parseCalendarDate(value);return date?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric'}).format(date):'—';};
