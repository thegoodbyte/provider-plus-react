import React, { useEffect, useState } from 'react';
import { bookingsApi } from '../services/api';
import { BookingArrivalLogistics, BookingDepartureLogistics } from '../types';
import { MONEY_CURRENCIES } from '../config/moneyCurrencies';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import AppleButton from './AppleButton';

export const logisticsError = (cause: any) => apiErrorMessage(cause, 'Unable to save transport logistics.');

type Props = {
  bookingId: string;
  arrivalLogistics?: BookingArrivalLogistics;
  departureLogistics?: BookingDepartureLogistics;
  onSaved: () => void;
};

const toInputDateTime = (value?: string | Date) => {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
};

// PPVC-1134: airport/station transport logistics. A plain current-state
// form, not a history list -- there is only ever one active arrival/
// departure plan per booking, so Save replaces the whole object.
const BookingLogisticsPanel: React.FC<Props> = ({ bookingId, arrivalLogistics, departureLogistics, onSaved }) => {
  const [arrival, setArrival] = useState<BookingArrivalLogistics>(arrivalLogistics || {});
  const [departure, setDeparture] = useState<BookingDepartureLogistics>(departureLogistics || {});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setArrival(arrivalLogistics || {});
    setDeparture(departureLogistics || {});
    setError('');
    setNotice('');
  }, [bookingId, arrivalLogistics, departureLogistics]);

  const save = async () => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await bookingsApi.update(bookingId, { arrivalLogistics: arrival, departureLogistics: departure });
      setNotice('Transport logistics saved.');
      onSaved();
    } catch (cause) {
      setError(logisticsError(cause));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="detail-section">
      <div className="section-header">
        <h3>Transport logistics</h3>
      </div>

      <div className="logistics-group">
        <h4>Arrival &amp; pickup</h4>
        <label>
          Transport method
          <select
            value={arrival.transportMethod || ''}
            onChange={(e) => setArrival({ ...arrival, transportMethod: (e.target.value || undefined) as BookingArrivalLogistics['transportMethod'] })}
          >
            <option value="">Not set</option>
            <option value="car">Car</option>
            <option value="train">Train</option>
            <option value="airplane">Airplane</option>
          </select>
        </label>
        <label className="logistics-checkbox">
          <input
            type="checkbox"
            checked={Boolean(arrival.needsPickup)}
            onChange={(e) => setArrival({ ...arrival, needsPickup: e.target.checked })}
          />
          Needs a pickup
        </label>
        {arrival.needsPickup && (
          <>
            <label>
              Pickup time
              <input
                type="datetime-local"
                value={toInputDateTime(arrival.pickupTime)}
                onChange={(e) => setArrival({ ...arrival, pickupTime: e.target.value || undefined })}
              />
            </label>
            <label>
              Pickup location
              <input
                type="text"
                value={arrival.pickupLocation || ''}
                placeholder="e.g. Airport"
                onChange={(e) => setArrival({ ...arrival, pickupLocation: e.target.value })}
              />
            </label>
            <label>
              Who is picking them up
              <input
                type="text"
                value={arrival.pickupDriver || ''}
                onChange={(e) => setArrival({ ...arrival, pickupDriver: e.target.value })}
              />
            </label>
            <label>
              How much we pay for the pickup
              <span className="logistics-amount">
                <input
                  type="number"
                  min={0}
                  value={arrival.pickupCostAmount ?? ''}
                  onChange={(e) => setArrival({ ...arrival, pickupCostAmount: e.target.value === '' ? undefined : Number(e.target.value) })}
                />
                <select
                  value={arrival.pickupCostCurrency || ''}
                  onChange={(e) => setArrival({ ...arrival, pickupCostCurrency: (e.target.value || undefined) as BookingArrivalLogistics['pickupCostCurrency'] })}
                >
                  <option value="">Currency</option>
                  {MONEY_CURRENCIES.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
                </select>
              </span>
            </label>
            <label className="logistics-checkbox">
              <input
                type="checkbox"
                checked={Boolean(arrival.clientPaysForPickup)}
                onChange={(e) => setArrival({ ...arrival, clientPaysForPickup: e.target.checked })}
              />
              Client pays for the pickup
            </label>
            {arrival.clientPaysForPickup && (
              <label>
                How much the client pays
                <span className="logistics-amount">
                  <input
                    type="number"
                    min={0}
                    value={arrival.clientPickupPaymentAmount ?? ''}
                    onChange={(e) => setArrival({ ...arrival, clientPickupPaymentAmount: e.target.value === '' ? undefined : Number(e.target.value) })}
                  />
                  <select
                    value={arrival.clientPickupPaymentCurrency || ''}
                    onChange={(e) => setArrival({ ...arrival, clientPickupPaymentCurrency: (e.target.value || undefined) as BookingArrivalLogistics['clientPickupPaymentCurrency'] })}
                  >
                    <option value="">Currency</option>
                    {MONEY_CURRENCIES.map((currency) => <option key={currency} value={currency}>{currency}</option>)}
                  </select>
                </span>
              </label>
            )}
            <label>
              Notes
              <textarea
                rows={2}
                value={arrival.notes || ''}
                placeholder="e.g. Shared pickup for 3 clients; client payment covers the group."
                onChange={(e) => setArrival({ ...arrival, notes: e.target.value })}
              />
            </label>
          </>
        )}
      </div>

      <div className="logistics-group">
        <h4>Departure &amp; drop-off</h4>
        <label>
          Who is dropping them off
          <input
            type="text"
            value={departure.dropOffWho || ''}
            onChange={(e) => setDeparture({ ...departure, dropOffWho: e.target.value })}
          />
        </label>
        <label>
          Drop-off time
          <input
            type="datetime-local"
            value={toInputDateTime(departure.dropOffTime)}
            onChange={(e) => setDeparture({ ...departure, dropOffTime: e.target.value || undefined })}
          />
        </label>
        <label>
          Drop-off location
          <input
            type="text"
            value={departure.dropOffLocation || ''}
            placeholder="e.g. Airport"
            onChange={(e) => setDeparture({ ...departure, dropOffLocation: e.target.value })}
          />
        </label>
        <label>
          Notes
          <textarea
            rows={2}
            value={departure.notes || ''}
            onChange={(e) => setDeparture({ ...departure, notes: e.target.value })}
          />
        </label>
      </div>

      {error && <div role="alert">{error}</div>}
      {notice && <p role="status">{notice}</p>}
      <AppleButton variant="primary" type="button" onClick={save} disabled={saving}>
        {saving ? 'Saving...' : 'Save transport logistics'}
      </AppleButton>
    </section>
  );
};

export default BookingLogisticsPanel;
