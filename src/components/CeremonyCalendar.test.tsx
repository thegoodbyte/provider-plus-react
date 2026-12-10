import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import CeremonyCalendar, { ceremonyCalendarDays, ceremonyDayKey } from './CeremonyCalendar';
test('calendar uses Monday grid and preserves recorded day including leap and month boundaries', () => {
  expect(ceremonyCalendarDays('2028-02')).toHaveLength(42);
  expect(ceremonyCalendarDays('2028-02')[0]).toBe('2028-01-31');
  expect(ceremonyCalendarDays('2028-02')).toContain('2028-02-29');
  expect(ceremonyDayKey('2026-10-25T00:00:00+02:00')).toBe('2026-10-25');
});
test('historical month shows numbered standalone ceremony, status and edit action; adjacent months navigate', () => {
  const row: any = { _id: 'one', date: '2026-10-25', ceremonyNumber: 40, status: 'completed', startTime: '19:00', retreatId: null };
  const edit = jest.fn();render(<CeremonyCalendar ceremonies={[row]} retreats={[]} onEdit={edit}/>);
  fireEvent.change(screen.getByLabelText('Calendar month'), {target:{value:'2026-10'}});
  const item = screen.getByRole('button', {name:/Edit ceremony #40.*completed, Standalone/});
  fireEvent.click(item);expect(edit).toHaveBeenCalledWith(row);
  fireEvent.click(screen.getByRole('button',{name:'Next month'}));expect(screen.getByLabelText('Calendar month')).toHaveValue('2026-11');
  expect(screen.getByText('No ceremonies in this month for the selected scope.')).toBeVisible();
  fireEvent.click(screen.getByRole('button',{name:'Previous month'}));expect(screen.getByRole('button', {name:/Edit ceremony #40/})).toBeVisible();
});
