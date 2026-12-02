import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, test, vi } from 'vitest';
import Itineraries from './Itineraries.jsx';

const savedPlaces = [
  { id: 'one', name: 'Lisbon', address: 'Portugal' },
  { id: 'two', name: 'Kyoto', address: 'Japan' },
];

function response(data, status = 200) {
  return { ok: status < 400, status, json: async () => data };
}

function fillRequiredTripFields(container, name) {
  fireEvent.change(within(container).getByLabelText('Trip name'), { target: { value: name } });
  fireEvent.change(within(container).getByLabelText('Destination'), { target: { value: 'one' } });
  fireEvent.change(within(container).getByLabelText('Start date'), { target: { value: '2027-04-01' } });
  fireEvent.change(within(container).getByLabelText('End date'), { target: { value: '2027-04-10' } });
  fireEvent.change(within(container).getByLabelText('Number of people'), { target: { value: '2' } });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('creates a trip and adds, reorders, and removes saved places', async () => {
  let trip = null;
  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    if (url === '/api/trips' && !options.method) return response({ trips: trip ? [trip] : [] });
    if (url === '/api/trips' && options.method === 'POST') {
      trip = { id: 1, ...JSON.parse(options.body), placeIds: [] };
      return response({ trip }, 201);
    }
    if (url === '/api/trips/1/places' && options.method === 'POST') {
      trip = { ...trip, placeIds: [...trip.placeIds, JSON.parse(options.body).id] };
      return response({ trip }, 201);
    }
    if (url === '/api/trips/1/places/two/order') {
      trip = { ...trip, placeIds: ['two', 'one'] };
      return response({ trip });
    }
    if (url === '/api/trips/1/places/two' && options.method === 'DELETE') {
      trip = { ...trip, placeIds: trip.placeIds.filter((id) => id !== 'two') };
      return response({ trip });
    }
    throw new Error(`Unexpected request: ${url}`);
  }));
  render(<Itineraries savedPlaces={savedPlaces} />);
  await screen.findByText('No trips yet. Create one to start planning.');
  const form = screen.getByLabelText('Trip name').closest('form');
  expect(form.checkValidity()).toBe(false);
  fillRequiredTripFields(form, 'Spring trip');
  expect(form.checkValidity()).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Create trip' }));

  const card = (await screen.findByRole('heading', { name: 'Spring trip' })).closest('article');
  expect(within(card).getByText('Destination: Lisbon')).toBeTruthy();
  expect(within(card).getByText('2 people')).toBeTruthy();
  fireEvent.change(within(card).getByLabelText('Add a saved place'), { target: { value: 'one' } });
  fireEvent.click(within(card).getByRole('button', { name: 'Add place' }));
  await within(card).findByText('Lisbon');
  fireEvent.change(within(card).getByLabelText('Add a saved place'), { target: { value: 'two' } });
  fireEvent.click(within(card).getByRole('button', { name: 'Add place' }));
  await within(card).findByRole('button', { name: 'Move Kyoto up in Spring trip' });

  fireEvent.click(within(card).getByRole('button', { name: 'Move Kyoto up in Spring trip' }));
  await vi.waitFor(() => {
    expect(within(card).getAllByRole('listitem').map((item) => item.querySelector('strong').textContent))
      .toEqual(['Kyoto', 'Lisbon']);
  });
  fireEvent.click(within(card).getByRole('button', { name: 'Remove Kyoto from Spring trip' }));
  await vi.waitFor(() => expect(within(card).queryByRole('button', { name: 'Remove Kyoto from Spring trip' })).toBeNull());
});

test('shows an error and retains the form when a trip cannot be created', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url) => {
    if (url === '/api/trips' && fetch.mock.calls.length === 1) return response({ trips: [] });
    return response({ error: 'End date must be on or after the start date.' }, 400);
  }));
  render(<Itineraries savedPlaces={savedPlaces} />);
  const name = await screen.findByLabelText('Trip name');
  fillRequiredTripFields(name.closest('form'), 'Summer');
  fireEvent.click(screen.getByRole('button', { name: 'Create trip' }));
  expect((await screen.findByRole('alert')).textContent).toContain('End date must be on or after the start date.');
  expect(name.value).toBe('Summer');
});

test('edits and confirms deletion of an existing trip', async () => {
  let trip = { id: 1, name: 'Old name', destinationId: null, people: null, startDate: null, endDate: null, placeIds: [] };
  vi.stubGlobal('fetch', vi.fn(async (url, options = {}) => {
    if (url === '/api/trips') return response({ trips: [trip] });
    if (url === '/api/trips/1' && options.method === 'PUT') {
      trip = { ...trip, ...JSON.parse(options.body) };
      return response({ trip });
    }
    if (url === '/api/trips/1' && options.method === 'DELETE') return response(null, 204);
    throw new Error(`Unexpected request: ${url}`);
  }));
  render(<Itineraries savedPlaces={savedPlaces} />);
  const card = (await screen.findByRole('heading', { name: 'Old name' })).closest('article');
  expect(within(card).getByText(/Trip details incomplete/)).toBeTruthy();
  fireEvent.click(within(card).getByRole('button', { name: 'Edit trip' }));
  fillRequiredTripFields(card, 'New name');
  fireEvent.click(within(card).getByRole('button', { name: 'Save changes' }));
  await within(card).findByRole('heading', { name: 'New name' });
  expect(within(card).queryByText(/Trip details incomplete/)).toBeNull();
  fireEvent.click(within(card).getByRole('button', { name: 'Delete trip' }));
  expect(within(card).getByRole('button', { name: 'Cancel delete' })).toBeTruthy();
  fireEvent.click(within(card).getByRole('button', { name: 'Confirm delete' }));
  await screen.findByText('No trips yet. Create one to start planning.');
});
