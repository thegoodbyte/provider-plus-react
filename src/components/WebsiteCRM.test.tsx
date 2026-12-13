import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import WebsiteCRM from './WebsiteCRM';
import { api } from '../services/api';
import { canShowNavigation } from '../navigation/navigation';
jest.mock('../services/api', () => ({ api: { get: jest.fn() } }));
test('only admins see the CRM and changing site clears Polish content', async () => {
  expect(canShowNavigation('website-crm', 'admin')).toBe(true);
  expect(canShowNavigation('website-crm', 'user')).toBe(false);
  (api.get as jest.Mock)
    .mockResolvedValueOnce({
      data: [
        {
          _id: '1',
          key: 'homepage-preparation',
          title: 'Przygotowanie',
          body: 'Tekst',
          published: true,
        },
      ],
    })
    .mockResolvedValue({ data: [] });
  render(<WebsiteCRM />);
  await screen.findByText('Przygotowanie');
  fireEvent.click(screen.getByText('CZ'));
  expect(screen.queryByText('Przygotowanie')).toBeNull();
  await screen.findByText('No content yet');
  expect(api.get).toHaveBeenLastCalledWith('/website-content/cz');
});
