import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import BookingLogisticsPanel, { logisticsError } from './BookingLogisticsPanel';
import { bookingsApi } from '../services/api';

jest.mock('../services/api', () => ({ bookingsApi: { update: jest.fn() } }));

const api = bookingsApi as jest.Mocked<typeof bookingsApi>;

describe('BookingLogisticsPanel', () => {
  beforeEach(() => jest.clearAllMocks());

  it('hides pickup/payment detail fields until a pickup is needed', () => {
    render(<BookingLogisticsPanel bookingId="b" onSaved={jest.fn()} />);
    expect(screen.queryByText('Pickup time')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Needs a pickup'));
    expect(screen.getByText('Pickup time')).toBeInTheDocument();
    expect(screen.queryByText('How much the client pays')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText('Client pays for the pickup'));
    expect(screen.getByText('How much the client pays')).toBeInTheDocument();
  });

  it('saves a full arrival and departure plan, replacing the whole embedded object', async () => {
    api.update.mockResolvedValue({ data: {} } as any);
    const onSaved = jest.fn();
    render(<BookingLogisticsPanel bookingId="b" onSaved={onSaved} />);

    fireEvent.change(screen.getByText('Transport method').closest('label')!.querySelector('select')!, { target: { value: 'airplane' } });
    fireEvent.click(screen.getByText('Needs a pickup'));
    fireEvent.change(screen.getByText('Pickup location').closest('label')!.querySelector('input')!, { target: { value: 'Airport' } });
    fireEvent.change(screen.getByText('Who is picking them up').closest('label')!.querySelector('input')!, { target: { value: 'Our driver' } });
    const [costAmount, costCurrency] = screen.getByText('How much we pay for the pickup').closest('label')!.querySelectorAll('input, select');
    fireEvent.change(costAmount, { target: { value: '2000' } });
    fireEvent.change(costCurrency, { target: { value: 'CZK' } });

    fireEvent.change(screen.getByText('Who is dropping them off').closest('label')!.querySelector('input')!, { target: { value: 'Our driver' } });
    fireEvent.change(screen.getByText('Drop-off location').closest('label')!.querySelector('input')!, { target: { value: 'Airport' } });

    fireEvent.click(screen.getByRole('button', { name: 'Save transport logistics' }));

    await waitFor(() => expect(api.update).toHaveBeenCalledWith('b', {
      arrivalLogistics: expect.objectContaining({
        transportMethod: 'airplane', needsPickup: true, pickupLocation: 'Airport', pickupDriver: 'Our driver',
        pickupCostAmount: 2000, pickupCostCurrency: 'CZK',
      }),
      departureLogistics: expect.objectContaining({ dropOffWho: 'Our driver', dropOffLocation: 'Airport' }),
    }));
    expect(await screen.findByText('Transport logistics saved.')).toBeInTheDocument();
    expect(onSaved).toHaveBeenCalled();
  });

  it('supports a shared group pickup paid by the client in a different currency than what we pay the driver', async () => {
    api.update.mockResolvedValue({ data: {} } as any);
    render(<BookingLogisticsPanel bookingId="b" onSaved={jest.fn()} />);

    fireEvent.click(screen.getByText('Needs a pickup'));
    const [costAmount, costCurrency] = screen.getByText('How much we pay for the pickup').closest('label')!.querySelectorAll('input, select');
    fireEvent.change(costAmount, { target: { value: '3500' } });
    fireEvent.change(costCurrency, { target: { value: 'CZK' } });
    fireEvent.click(screen.getByText('Client pays for the pickup'));
    const [clientAmount, clientCurrency] = screen.getByText('How much the client pays').closest('label')!.querySelectorAll('input, select');
    fireEvent.change(clientAmount, { target: { value: '175' } });
    fireEvent.change(clientCurrency, { target: { value: 'EUR' } });
    fireEvent.change(screen.getAllByText('Notes')[0].closest('label')!.querySelector('textarea')!, {
      target: { value: 'Shared pickup for 3 clients; client payment covers the group.' },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Save transport logistics' }));

    await waitFor(() => expect(api.update).toHaveBeenCalledWith('b', expect.objectContaining({
      arrivalLogistics: expect.objectContaining({
        pickupCostAmount: 3500, pickupCostCurrency: 'CZK',
        clientPaysForPickup: true, clientPickupPaymentAmount: 175, clientPickupPaymentCurrency: 'EUR',
        notes: 'Shared pickup for 3 clients; client payment covers the group.',
      }),
    })));
  });

  it('pre-fills from existing logistics and shows a save error', async () => {
    api.update.mockRejectedValue({});
    render(
      <BookingLogisticsPanel
        bookingId="b"
        arrivalLogistics={{ transportMethod: 'car', needsPickup: true, pickupLocation: 'Station' }}
        departureLogistics={{ dropOffWho: 'Jan' }}
        onSaved={jest.fn()}
      />,
    );
    expect(screen.getByText('Pickup location').closest('label')!.querySelector('input')).toHaveValue('Station');
    expect(screen.getByText('Who is dropping them off').closest('label')!.querySelector('input')).toHaveValue('Jan');

    fireEvent.click(screen.getByRole('button', { name: 'Save transport logistics' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Unable to save transport logistics.');
  });
});

it('selects logistics error messages', () => {
  expect(logisticsError({ response: { data: { message: 'specific' } } })).toBe('specific');
  expect(logisticsError({})).toBe('Unable to save transport logistics.');
});
