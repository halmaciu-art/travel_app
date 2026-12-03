import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';
import App from './App.jsx';

const place = { id: 'place_123', name: 'Lisbon', address: 'Portugal', mapsUrl: 'https://maps.google.com/' };

function response(data, status = 200) {
  return { ok: status < 400, status, json: async () => data };
}

function fillSearchDetails() {
  fireEvent.change(screen.getByLabelText('Check-in date'), { target: { value: '2027-04-01' } });
  fireEvent.change(screen.getByLabelText('Check-out date'), { target: { value: '2027-04-10' } });
  fireEvent.change(screen.getByLabelText('Number of travelers'), { target: { value: '3' } });
}

beforeEach(() => {
  vi.stubEnv('VITE_GOOGLE_MAPS_EMBED_API_KEY', 'browser-test-key');
  vi.spyOn(window, 'open').mockImplementation(() => null);
  vi.stubGlobal('fetch', vi.fn(async (url, options) => {
    if (url === '/api/trips') return response({ trips: [] });
    if (url === '/api/saved' && options?.method === 'POST') return response({ id: place.id });
    if (url === '/api/saved') return response({ ids: [] });
    if (url.startsWith('/api/places/search')) return response({ places: [place] });
    if (url === '/api/saved/place_123' && options?.method === 'DELETE') return response(null, 204);
    throw new Error(`Unexpected request: ${url}`);
  }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  window.history.replaceState(null, '', '/');
});

test('shows Google Maps destination suggestions and allows keyboard selection', async () => {
  vi.useFakeTimers();
  render(<App />);
  const input = screen.getByRole('combobox', { name: 'Where to?' });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: 'Lis' } });

  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });

  expect(screen.getByRole('option', { name: 'Lisbon Portugal' })).toBeTruthy();
  expect(input.getAttribute('aria-expanded')).toBe('true');
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  expect(input.getAttribute('aria-activedescendant')).toBe('destination-suggestion-0');
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(input.value).toBe('Lisbon');
  expect(screen.queryByRole('listbox')).toBeNull();
  expect(fetch).toHaveBeenCalledWith('/api/places/search?q=Lis', {
    signal: expect.any(AbortSignal),
  });
  fillSearchDetails();
  fireEvent.click(screen.getByRole('button', { name: 'Explore' }));
  expect(new URL(screen.getByTitle('Google Maps hotel search results').getAttribute('src'))
    .searchParams.get('q')).toBe('hotels in Lisbon, Portugal');
});

test('static preview embeds Google Maps without calling the unavailable backend', () => {
  vi.stubEnv('VITE_STATIC_PREVIEW', 'true');
  render(<App />);
  expect(screen.getByText('Website preview')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Your saved places.' })).toBeNull();
  expect(screen.queryByRole('heading', { name: 'Plan your trips.' })).toBeNull();
  fireEvent.change(screen.getByRole('combobox', { name: 'Where to?' }), {
    target: { value: 'Lisbon' },
  });
  fillSearchDetails();
  fireEvent.click(screen.getByRole('button', { name: 'Explore' }));
  expect(screen.getByTitle('Google Maps hotel search results')).toBeTruthy();
  expect(window.open).not.toHaveBeenCalled();
  expect(screen.getByText(/Destination results are unavailable in this preview/)).toBeTruthy();
  expect(fetch).not.toHaveBeenCalled();
});

test('embeds a hotel search for the entered destination and updates it on a new search', async () => {
  render(<App />);
  fireEvent.change(screen.getByRole('combobox', { name: 'Where to?' }), {
    target: { value: '  São Paulo & region  ' },
  });
  fillSearchDetails();
  fireEvent.click(screen.getByRole('button', { name: 'Explore' }));

  expect(window.open).not.toHaveBeenCalled();
  const frame = screen.getByTitle('Google Maps hotel search results');
  const mapsUrl = new URL(frame.getAttribute('src'));
  expect(mapsUrl.origin + mapsUrl.pathname).toBe('https://www.google.com/maps/embed/v1/search');
  expect(mapsUrl.searchParams.get('key')).toBe('browser-test-key');
  expect(mapsUrl.searchParams.get('q')).toBe('hotels in São Paulo & region');
  const fallback = screen.getByRole('link', { name: 'open the hotel search in Google Maps' });
  expect(new URL(fallback.href).searchParams.get('query')).toBe('hotels in São Paulo & region');
  expect(fallback.hasAttribute('target')).toBe(false);
  expect(screen.getByText('Last search: 2027-04-01 to 2027-04-10, 3 travelers.')).toBeTruthy();
  expect(screen.getByText(/travelers are not applied automatically/)).toBeTruthy();
  expect(await screen.findByRole('button', { name: 'Save Lisbon' })).toBeTruthy();
  fireEvent.change(screen.getByRole('combobox', { name: 'Where to?' }), {
    target: { value: 'Paris' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Explore' }));
  expect(new URL(screen.getByTitle('Google Maps hotel search results').getAttribute('src')).searchParams.get('q')).toBe('hotels in Paris');
  expect(await screen.findByText('Found 1 places for "Paris".')).toBeTruthy();
});

test('shows a same-tab fallback when the map key is not configured', () => {
  vi.stubEnv('VITE_GOOGLE_MAPS_EMBED_API_KEY', '');
  vi.stubEnv('VITE_STATIC_PREVIEW', 'true');
  render(<App />);
  fireEvent.change(screen.getByRole('combobox', { name: 'Where to?' }), { target: { value: 'Lisbon' } });
  fillSearchDetails();
  fireEvent.click(screen.getByRole('button', { name: 'Explore' }));
  expect(screen.queryByTitle('Google Maps hotel search results')).toBeNull();
  expect(screen.getByRole('alert').textContent).toContain('Maps Embed API key is not configured');
  const fallback = screen.getByRole('link', { name: 'Open the hotel search in Google Maps' });
  expect(new URL(fallback.href).searchParams.get('query')).toBe('hotels in Lisbon');
  expect(fallback.hasAttribute('target')).toBe(false);
  expect(window.open).not.toHaveBeenCalled();
});

test('does not show a map for an empty destination', () => {
  render(<App />);
  fireEvent.change(screen.getByRole('combobox', { name: 'Where to?' }), {
    target: { value: '   ' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Explore' }));
  expect(window.open).not.toHaveBeenCalled();
  expect(screen.queryByTitle('Google Maps hotel search results')).toBeNull();
  expect(screen.getByText('Enter a destination to search.')).toBeTruthy();
});

test('requires dates and a valid traveler count before searching', () => {
  render(<App />);
  fireEvent.change(screen.getByRole('combobox', { name: 'Where to?' }), {
    target: { value: 'Lisbon' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Explore' }));
  expect(screen.getByText('Enter both check-in and check-out dates.')).toBeTruthy();

  fillSearchDetails();
  fireEvent.change(screen.getByLabelText('Check-out date'), { target: { value: '2027-03-31' } });
  fireEvent.click(screen.getByRole('button', { name: 'Explore' }));
  expect(screen.getByText('Check-out date must be on or after check-in date.')).toBeTruthy();

  fireEvent.change(screen.getByLabelText('Check-out date'), { target: { value: '2027-04-10' } });
  for (const value of ['', '0', '1.5']) {
    fireEvent.change(screen.getByLabelText('Number of travelers'), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Explore' }));
    expect(screen.getByText('Enter a whole number of travelers greater than zero.')).toBeTruthy();
  }
  expect(window.open).not.toHaveBeenCalled();
  expect(screen.queryByTitle('Google Maps hotel search results')).toBeNull();
  expect(fetch.mock.calls.some(([url]) => url.startsWith('/api/places/search'))).toBe(false);
});

test('searches and saves and removes a destination through the API', async () => {
  render(<App />);
  await screen.findByText(/No saved places yet/);
  fireEvent.change(screen.getByRole('combobox', { name: 'Where to?' }), {
    target: { value: 'Lisbon' },
  });
  fillSearchDetails();
  fireEvent.click(screen.getByRole('button', { name: 'Explore' }));

  const save = await screen.findByRole('button', { name: 'Save Lisbon' });
  fireEvent.click(save);
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'Remove Lisbon' })).toHaveLength(2));
  expect(fetch).toHaveBeenCalledWith('/api/saved', expect.objectContaining({
    method: 'POST',
    body: JSON.stringify({ id: place.id }),
  }));

  fireEvent.click(screen.getAllByRole('button', { name: 'Remove Lisbon' })[0]);
  await screen.findByText(/No saved places yet/);
  expect(fetch).toHaveBeenCalledWith('/api/saved/place_123', { method: 'DELETE' });
});

test('shows search errors without claiming a successful search', async () => {
  fetch.mockImplementation(async (url) => {
    if (url === '/api/trips') return response({ trips: [] });
    if (url === '/api/saved') return response({ ids: [] });
    return response({ error: 'Google Places is not configured.' }, 503);
  });
  render(<App />);
  fireEvent.change(screen.getByRole('combobox', { name: 'Where to?' }), {
    target: { value: 'Lisbon' },
  });
  fillSearchDetails();
  fireEvent.click(screen.getByRole('button', { name: 'Explore' }));
  expect(await screen.findByText(/Search failed: Google Places is not configured/)).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Lisbon' })).toBeNull();
});

test('loads saved places after returning to the page', async () => {
  fetch.mockImplementation(async (url) => {
    if (url === '/api/trips') return response({ trips: [] });
    if (url === '/api/saved') return response({ ids: [place.id] });
    if (url === '/api/places/place_123') return response({ place });
    throw new Error(`Unexpected request: ${url}`);
  });
  render(<App />);
  expect(await screen.findByRole('button', { name: 'Remove Lisbon' })).toBeTruthy();
});

test('updates the active navigation item when the page location changes', () => {
  render(<App />);
  expect(screen.getByRole('link', { name: 'Discover' }).getAttribute('aria-current')).toBe('location');
  act(() => {
    window.history.pushState(null, '', '#destinations');
    window.dispatchEvent(new Event('hashchange'));
  });
  expect(screen.getByRole('link', { name: 'Destinations' }).getAttribute('aria-current')).toBe('location');
});
