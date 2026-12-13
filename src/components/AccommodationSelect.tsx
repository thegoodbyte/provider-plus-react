import AppleButton from './AppleButton';
import BookingEditorChoices from './ui/editor/EditorChoices';
import React, { useEffect, useId, useState } from "react";
import {
  AccommodationOption,
  roomInventoryApi,
} from "../services/roomInventoryApi";
export default function AccommodationSelect({
  value,
  clientId,
  onChange,
  disabled = false,
  required = false,
  preference = false,
  offeredOptions,
  optionDescriptions,
  validationError,
  cards = false,
}: {
  value?: string;
  clientId?: string;
  onChange: (key: string, legacy: string) => void;
  disabled?: boolean;
  required?: boolean;
  preference?: boolean;
  offeredOptions?: AccommodationOption[];
  optionDescriptions?: Record<string, string>;
  validationError?: string;
  cards?: boolean;
}) {
  const validationId = useId();
  const [options, setOptions] = useState<AccommodationOption[]>([]);
  const [suggested, setSuggested] = useState<{
    key: string;
    label: string;
  } | null>(null);
  const [loaded,setLoaded] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    if (offeredOptions) {
      return;
    }
    roomInventoryApi
      .options()
      .then((r) => {
        if (active) {setOptions(r.data);setLoaded(true);}
      })
      .catch(() => {
        if (active) setError("Unable to load accommodation options.");
      });
    return () => {
      active = false;
    };
  }, [offeredOptions]);
  useEffect(() => {
    let active = true;
    setSuggested(null);
    if (clientId)
      roomInventoryApi
        .preference(clientId)
        .then((r) => {
          if (active) setSuggested(r.data);
        })
        .catch(() => {
          if (active) setError("Unable to load screening preference.");
        });
    return () => {
      active = false;
    };
  }, [clientId]);
  const selected = value === undefined ? suggested?.key || "" : value;
  const displayedOptions = offeredOptions || options;
  const missing =
    selected &&
    !displayedOptions.some(
      (option) => option.key === selected && option.active,
    );
  if (cards) return <div className="booking-accommodation-cards">
    <BookingEditorChoices label={preference ? 'Desired accommodation' : 'Accommodation'} value={selected} required={required} disabled={disabled}
      options={[...displayedOptions.filter(option=>option.active).map(option=>({value:option.key,label:option.labels.en,description:optionDescriptions?.[option.key] || (option.occupancy==='shared'?'Bed in a shared room':'Room for this guest only')})),...(missing?[{value:selected,label:`${selected} (unavailable)`,description:'Choose an active option',disabled:true}]:[])]}
      onChange={key=>onChange(key,displayedOptions.find(option=>option.key===key)?.legacyRoomType || 'unspecified')}/>
    {selected&&!disabled&&<AppleButton variant="ghost" size="sm" onClick={()=>onChange('','unspecified')}>Clear accommodation</AppleButton>}
    {!displayedOptions.length&&!error&&<p role="status">{loaded || offeredOptions ? 'No active accommodation options configured.' : 'Loading accommodation options…'}</p>}
    {error&&<p role="alert">{error}</p>}{validationError&&<p role="alert">{validationError}</p>}
    {missing&&<p className="text-amber-800">Choose an active option before creating a new agreement.</p>}
  </div>;
  return (
    <label className="block text-sm font-medium text-gray-700">
      {preference ? "Desired accommodation" : "Accommodation"}{required ? " *" : ""}
      <select
        className="mt-1 block w-full rounded-md border border-gray-300 px-3 py-2"
        required={required}
        aria-invalid={validationError ? true : undefined}
        aria-describedby={validationError ? validationId : undefined}
        value={selected}
        disabled={disabled}
        onChange={(event) => {
          const option = displayedOptions.find(
            (item) => item.key === event.target.value,
          );
          onChange(event.target.value, option?.legacyRoomType || "unspecified");
        }}
      >
        <option value="">{required ? "Choose Shared or Private" : "Not decided"}</option>
        {displayedOptions
          .filter((option) => option.active)
          .map((option) => (
            <option key={option.key} value={option.key}>
              {option.labels.en}
              {optionDescriptions?.[option.key]
                ? ` — ${optionDescriptions[option.key]}`
                : ""}
            </option>
          ))}
        {missing && (
          <option value={selected}>
            {suggested?.key === selected ? suggested.label : selected}{" "}
            (unavailable)
          </option>
        )}
      </select>
      {validationError && <small id={validationId} role="alert" className="mt-2 block font-semibold text-red-800">{validationError}</small>}
      {value === undefined && suggested?.key && (
        <small>
          From screening: {suggested.label}. Preference only; availability must
          be confirmed.
        </small>
      )}
      {missing && (
        <small className="block text-amber-700">
          Choose an active option before creating a new agreement.
        </small>
      )}
      {preference && <small>A preference does not reserve a room.</small>}
      {error && <small role="alert">{error}</small>}
    </label>
  );
}
