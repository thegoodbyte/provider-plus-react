import { ChevronDown, Search, X } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Retreat } from '../types';
import { formatRetreatCalendarDate } from './RetreatsGrid.helpers';

// PPVC-1074: a retreat code alone (e.g. "JNO-01-23-26" vs "JNO-01-26-27") is
// easy to misread - same digits, shifted. Always show the actual date range
// so two similarly-coded retreats are never distinguishable by code text alone.
const retreatDateRangeLabel = (retreat: Retreat): string => {
  if (!retreat.startDate || !retreat.endDate) return '';
  return `${formatRetreatCalendarDate(retreat.startDate)} – ${formatRetreatCalendarDate(retreat.endDate)}`;
};

const isAlreadyPast = (retreat: Retreat): boolean => {
  if (!retreat.endDate) return false;
  const end = new Date(retreat.endDate);
  return !Number.isNaN(end.getTime()) && end.getTime() < Date.now();
};

const Icon: React.FC<{ icon: any; className?: string }> = ({ icon: IconComponent, className }) => {
  return <IconComponent className={className} />;
};

interface SearchableRetreatSelectProps {
  retreats: Retreat[];
  selectedRetreatId: string;
  onRetreatSelect: (retreatId: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  required?: boolean;
  className?: string;
}

const SearchableRetreatSelect: React.FC<SearchableRetreatSelectProps> = ({
  retreats,
  selectedRetreatId,
  onRetreatSelect,
  ariaLabel,
  placeholder = 'Select a retreat',
  required = false,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [filteredRetreats, setFilteredRetreats] = useState<Retreat[]>(retreats);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [highlight, setHighlight] = useState(-1);
  const listId = React.useId();
  useEffect(() => { if (!isOpen) setHighlight(-1); }, [isOpen]);
  useEffect(() => {
    if (highlight >= 0) document.getElementById(`${listId}-${highlight}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [highlight, listId]);
  const selectedRetreat = retreats.find(retreat => retreat._id === selectedRetreatId);
  const displayValue = selectedRetreat
    ? `${selectedRetreat.name}${selectedRetreat.location ? ` - ${selectedRetreat.location}` : ''}`
    : '';

  useEffect(() => {
    const filtered = retreats.filter(retreat => {
      const name = (retreat.name || '').toLowerCase();
      const location = [retreat.location_town, retreat.locationTown, retreat.location]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      const id = (retreat._id || '').toLowerCase();
      const search = searchTerm.toLowerCase();

      return name.includes(search) || location.includes(search) || id.includes(search);
    });
    setFilteredRetreats(filtered);
  }, [retreats, searchTerm]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setSearchTerm('');
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleRetreatSelect = (retreat: Retreat) => {
    onRetreatSelect(retreat._id!);
    setIsOpen(false);
    setSearchTerm('');
  };

  const clearSelection = () => {
    onRetreatSelect('');
    setSearchTerm('');
  };

  const currentValue = useMemo(() => {
    return isOpen ? searchTerm : displayValue;
  }, [isOpen, searchTerm, displayValue]);

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      <div className="relative">
        <input
          aria-label={ariaLabel}
          aria-controls={isOpen ? listId : undefined}
          aria-autocomplete="list"
          aria-activedescendant={isOpen && highlight >= 0 ? `${listId}-${highlight}` : undefined}
          onKeyDown={event => {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setIsOpen(true);
              setHighlight(index => Math.max(0, Math.min(filteredRetreats.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
            } else if (isOpen && event.key === 'Enter') {
              event.preventDefault();
              if (filteredRetreats[highlight]) handleRetreatSelect(filteredRetreats[highlight]);
            } else if (isOpen && (event.key === 'Escape' || event.key === 'Tab')) {
              setIsOpen(false);
              setSearchTerm('');
            }
          }}
          type="text"
          value={currentValue}
          onChange={(e) => {
            setHighlight(-1);
            setSearchTerm(e.target.value);
            setIsOpen(true);
          }}
          onClick={() => { setHighlight(-1); setIsOpen(true); }}
          placeholder={placeholder}
          required={required}
          autoComplete="off"
          className="w-full px-3 py-2 pr-10 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
        />
        <div className="absolute inset-y-0 right-0 flex items-center px-2">
          {selectedRetreatId && (
            <button type="button" aria-label="Clear retreat" onClick={clearSelection} className="text-gray-400 hover:text-gray-600 mr-1">
              <Icon icon={X} className="w-4 h-4" />
            </button>
          )}
          <button type="button" aria-label="Toggle retreat options" onClick={() => setIsOpen(prev => !prev)} className="text-gray-400 hover:text-gray-600">
            {isOpen ? <Icon icon={Search} className="w-4 h-4" /> : <Icon icon={ChevronDown} className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {isOpen && (
        <div id={listId} role="listbox" aria-label="Retreats" className="absolute z-10 w-full mt-1 bg-white border border-gray-300 rounded-md shadow-lg max-h-60 overflow-auto">
          {filteredRetreats.length > 0 ? (
            filteredRetreats.map((retreat, index) => (
              <div
                key={retreat._id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={highlight === index}
                onClick={() => handleRetreatSelect(retreat)}
                className="px-3 py-2 cursor-pointer aria-selected:bg-blue-50 hover:bg-blue-50 border-b border-gray-100 last:border-b-0"
              >
                <div className="font-medium text-gray-900">
                  {retreat.name}
                  {(retreat.code || retreat.retreatCode) ? ` (${retreat.code || retreat.retreatCode})` : ''}
                </div>
                <div className="text-sm text-gray-500">
                  {retreat.location_town || retreat.locationTown || retreat.location || 'No location town'}
                </div>
                {retreatDateRangeLabel(retreat) && (
                  <div className={`text-sm ${isAlreadyPast(retreat) ? 'text-amber-700 font-semibold' : 'text-gray-500'}`}>
                    {retreatDateRangeLabel(retreat)}
                    {isAlreadyPast(retreat) && ' · Already happened'}
                  </div>
                )}
              </div>
            ))
          ) : (
            <div className="px-3 py-2 text-gray-500 text-center">No retreats found</div>
          )}
        </div>
      )}
    </div>
  );
};

export default SearchableRetreatSelect;
