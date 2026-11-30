import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import PaymentRequestDepositConsent from './PaymentRequestDepositConsent';
import { paymentRequestsApi } from '../services/api';

jest.mock('../services/api', () => ({ paymentRequestsApi: { getDepositConsent: jest.fn() } }));

beforeEach(() => { jest.clearAllMocks(); });

it('shows the signed document link and consent details when accepted', async () => {
  (paymentRequestsApi.getDepositConsent as jest.Mock).mockResolvedValue({ data: {
    accepted: true, fullName: 'Ada Lovelace', email: 'ada@example.invalid', initials: 'AL',
    acceptedAt: '2026-11-01T12:00:00.000Z', termsVersion: 'deposit-consent-v1', documentUrl: 'https://signed.example.com/doc.pdf',
  } });
  const open = jest.spyOn(window, 'open').mockImplementation(() => null);

  render(<PaymentRequestDepositConsent requestId="req-1" />);

  expect(screen.getByRole('status')).toHaveTextContent('Loading deposit consent');
  await screen.findByText(/Ada Lovelace/);
  expect(screen.getByText(/ada@example\.invalid/)).toBeInTheDocument();
  expect(paymentRequestsApi.getDepositConsent).toHaveBeenCalledWith('req-1');

  fireEvent.click(screen.getByRole('button', { name: 'Open signed document' }));
  expect(open).toHaveBeenCalledWith('https://signed.example.com/doc.pdf', '_blank', 'noopener,noreferrer');
});

it('reports when no consent has been signed yet, without a document button', async () => {
  (paymentRequestsApi.getDepositConsent as jest.Mock).mockResolvedValue({ data: { accepted: false } });

  render(<PaymentRequestDepositConsent requestId="req-2" />);

  await screen.findByText('No deposit consent has been signed for this payment request yet.');
  expect(screen.queryByRole('button', { name: 'Open signed document' })).not.toBeInTheDocument();
});

it('shows a retry option when loading the consent fails', async () => {
  (paymentRequestsApi.getDepositConsent as jest.Mock)
    .mockRejectedValueOnce(new Error('network down'))
    .mockResolvedValueOnce({ data: { accepted: false } });

  render(<PaymentRequestDepositConsent requestId="req-3" />);

  await screen.findByRole('alert');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await waitFor(() => expect(paymentRequestsApi.getDepositConsent).toHaveBeenCalledTimes(2));
  await screen.findByText('No deposit consent has been signed for this payment request yet.');
});
