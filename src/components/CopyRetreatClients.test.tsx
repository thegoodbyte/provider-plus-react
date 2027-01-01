import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import CopyRetreatClients from './CopyRetreatClients';

const first = { clientName: '  Žofie  Nová ', clientDisplayId: 1313 };
const second = { clientName: 'Alex\nFixture', clientDisplayId: 1100 };
const writeText = jest.fn();
const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
beforeEach(() => {
  writeText.mockReset();
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
});
afterEach(() => {
  if (original) Object.defineProperty(navigator, 'clipboard', original);
  else Reflect.deleteProperty(navigator, 'clipboard');
});
const button = () => screen.getByRole('button', { name: 'Copy client list' });

it('copies unique names and display IDs in grid order', async () => {
  render(<CopyRetreatClients clients={[first, second, first]} loading={false} />);
  fireEvent.click(button());
  expect(writeText).toHaveBeenCalledWith('Žofie Nová 1313\nAlex Fixture 1100');
  expect(await screen.findByText(/Copied 2 clients/)).toBeVisible();
});
it('protects the clipboard when a customer ID is missing', () => {
  render(<CopyRetreatClients clients={[first, {clientName:'Missing'}]} loading={false} />);
  fireEvent.click(button());
  expect(writeText).not.toHaveBeenCalled();
  expect(screen.getByText(/missing a name or customer ID/)).toBeVisible();
});
it('reports clipboard denial', async () => {
  writeText.mockRejectedValueOnce(new Error('denied'));
  render(<CopyRetreatClients clients={[first]} loading={false} />);
  fireEvent.click(button());
  expect(await screen.findByText(/Allow clipboard access/)).toBeVisible();
});
it('disables copying empty and loading lists', () => {
  const { rerender } = render(<CopyRetreatClients clients={[]} loading={false} />);
  expect(button()).toBeDisabled();
  rerender(<CopyRetreatClients clients={[first]} loading />);
  expect(button()).toBeDisabled();
});
