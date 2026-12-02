// @vitest-environment node
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, expect, test, vi } from 'vitest';
import { createApp } from './app.js';

const testDirectories = [];
const running = [];

async function start(options = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'wayfar-test-'));
  testDirectories.push(directory);
  const databasePath = join(directory, 'saved.sqlite');
  const instance = createApp({ databasePath, ...options });
  const server = await new Promise((resolve) => {
    const listener = instance.app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  running.push({ server, instance });
  return { url: `http://127.0.0.1:${server.address().port}`, databasePath };
}

afterEach(async () => {
  for (const { server, instance } of running.splice(0)) {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    instance.close();
  }
  for (const directory of testDirectories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

test('searches Google Places with the server key and required field mask', async () => {
  const googleFetch = vi.fn(async () => ({
    ok: true,
    json: async () => ({
      places: [{
        id: 'place_123',
        displayName: { text: 'Lisbon' },
        formattedAddress: 'Portugal',
        googleMapsUri: 'https://maps.google.com/',
      }],
    }),
  }));
  const { url } = await start({ apiKey: 'test-key', fetchImpl: googleFetch });
  const result = await fetch(`${url}/api/places/search?q=Lisbon`);
  expect(result.status).toBe(200);
  expect(await result.json()).toEqual({
    places: [{ id: 'place_123', name: 'Lisbon', address: 'Portugal', mapsUrl: 'https://maps.google.com/', attributions: [] }],
  });
  expect(googleFetch).toHaveBeenCalledWith('https://places.googleapis.com/v1/places:searchText', expect.objectContaining({
    method: 'POST',
    headers: expect.objectContaining({
      'X-Goog-Api-Key': 'test-key',
      'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.googleMapsUri,places.attributions',
    }),
    body: JSON.stringify({ textQuery: 'Lisbon', pageSize: 12 }),
  }));
});

test('persists only place IDs across database reopen and supports removal', async () => {
  const { url, databasePath } = await start();
  const save = await fetch(`${url}/api/saved`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: 'place_123', name: 'Do not persist' }),
  });
  expect(save.status).toBe(200);
  const reopened = createApp({ databasePath });
  const otherServer = await new Promise((resolve) => {
    const listener = reopened.app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  running.push({ server: otherServer, instance: reopened });
  const otherUrl = `http://127.0.0.1:${otherServer.address().port}`;
  expect(await (await fetch(`${otherUrl}/api/saved`)).json()).toEqual({ ids: ['place_123'] });
  expect((await fetch(`${otherUrl}/api/saved/place_123`, { method: 'DELETE' })).status).toBe(204);
  expect(await (await fetch(`${url}/api/saved`)).json()).toEqual({ ids: [] });
});

test('rejects invalid input and reports missing Google configuration', async () => {
  const { url } = await start();
  expect((await fetch(`${url}/api/places/search?q=%20`)).status).toBe(400);
  expect((await fetch(`${url}/api/saved`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: '../bad' }),
  })).status).toBe(400);
  const result = await fetch(`${url}/api/places/search?q=Lisbon`);
  expect(result.status).toBe(503);
  expect((await result.json()).error).toMatch(/GOOGLE_MAPS_API_KEY/);
});

test('reports provider failures and rejects cross-site requests', async () => {
  const googleFetch = vi.fn(async () => ({
    ok: false,
    status: 403,
    json: async () => ({ error: { details: [{ reason: 'SERVICE_DISABLED' }] } }),
  }));
  const { url } = await start({ apiKey: 'test-key', fetchImpl: googleFetch });
  const result = await fetch(`${url}/api/places/search?q=Lisbon`);
  expect(result.status).toBe(502);
  expect((await result.json()).error).toMatch(/Places API \(New\) is disabled/);
  const blocked = await fetch(`${url}/api/saved`, { headers: { Origin: 'https://example.com' } });
  expect(blocked.status).toBe(403);
});

test('does not expose unrecognized provider error details', async () => {
  const googleFetch = vi.fn(async () => ({
    ok: false,
    status: 403,
    json: async () => ({ error: { message: 'sensitive details', details: [{ reason: 'UNKNOWN' }] } }),
  }));
  const { url } = await start({ apiKey: 'test-key', fetchImpl: googleFetch });
  const result = await fetch(`${url}/api/places/search?q=Lisbon`);
  expect((await result.json()).error).toBe('Google Places request failed (HTTP 403). Check the API configuration and billing.');
});

test('persists trip dates and ordered places independently of saved places', async () => {
  const { url, databasePath } = await start();
  const jsonRequest = (path, method, body) => fetch(`${url}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  await jsonRequest('/api/saved', 'POST', { id: 'one' });
  const created = await jsonRequest('/api/trips', 'POST', { name: '  Italy  ', destinationId: 'one', startDate: '2027-04-01', endDate: '2027-04-10', people: 2 });
  expect(created.status).toBe(201);
  const { trip } = await created.json();
  expect(trip).toMatchObject({ name: 'Italy', destinationId: 'one', startDate: '2027-04-01', endDate: '2027-04-10', people: 2, placeIds: [] });
  for (const id of ['one', 'two']) {
    await jsonRequest('/api/saved', 'POST', { id });
    expect((await jsonRequest(`/api/trips/${trip.id}/places`, 'POST', { id })).status).toBe(201);
  }
  const moved = await jsonRequest(`/api/trips/${trip.id}/places/two/order`, 'PUT', { direction: 'up' });
  expect((await moved.json()).trip.placeIds).toEqual(['two', 'one']);
  await fetch(`${url}/api/saved/two`, { method: 'DELETE' });
  const reopened = createApp({ databasePath });
  const server = await new Promise((resolve) => {
    const listener = reopened.app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  running.push({ server, instance: reopened });
  const otherUrl = `http://127.0.0.1:${server.address().port}`;
  const persisted = await (await fetch(`${otherUrl}/api/trips`)).json();
  expect(persisted.trips[0].placeIds).toEqual(['two', 'one']);
  expect(persisted.trips[0]).toMatchObject({ destinationId: 'one', people: 2 });
  expect((await fetch(`${otherUrl}/api/trips/${trip.id}/places/two`, { method: 'DELETE' })).status).toBe(200);
  expect((await fetch(`${otherUrl}/api/trips/${trip.id}`, { method: 'DELETE' })).status).toBe(204);
  expect((await (await fetch(`${url}/api/trips`)).json()).trips).toEqual([]);
});

test('validates trip dates, saved-place membership, and reorder boundaries', async () => {
  const { url } = await start();
  const jsonRequest = (path, method, body) => fetch(`${url}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  await jsonRequest('/api/saved', 'POST', { id: 'one' });
  const valid = { name: 'Valid', destinationId: 'one', startDate: '2027-04-01', endDate: '2027-04-30', people: 2 };
  for (const invalid of [
    { destinationId: '' },
    { destinationId: 'not_saved' },
    { startDate: '' },
    { startDate: '2027-02-30' },
    { endDate: '' },
    { endDate: '2027-03-30' },
    { people: null },
    { people: 0 },
    { people: 1.5 },
  ]) {
    expect((await jsonRequest('/api/trips', 'POST', { ...valid, ...invalid })).status).toBe(400);
  }
  const trip = (await (await jsonRequest('/api/trips', 'POST', valid)).json()).trip;
  expect((await jsonRequest(`/api/trips/${trip.id}/places`, 'POST', { id: 'not_saved' })).status).toBe(400);
  await jsonRequest('/api/saved', 'POST', { id: 'one' });
  await jsonRequest(`/api/trips/${trip.id}/places`, 'POST', { id: 'one' });
  expect((await jsonRequest(`/api/trips/${trip.id}/places`, 'POST', { id: 'one' })).status).toBe(409);
  expect((await jsonRequest(`/api/trips/${trip.id}/places/one/order`, 'PUT', { direction: 'up' })).status).toBe(409);
  expect((await jsonRequest(`/api/trips/${trip.id}`, 'PUT', { ...valid, name: 'Updated', endDate: '2027-12-01' })).status).toBe(200);
  expect((await (await fetch(`${url}/api/trips`)).json()).trips[0]).toMatchObject({ name: 'Updated', endDate: '2027-12-01' });
  await fetch(`${url}/api/saved/one`, { method: 'DELETE' });
  expect((await jsonRequest(`/api/trips/${trip.id}`, 'PUT', { ...valid, name: 'Still valid' })).status).toBe(200);
});

test('preserves older trips while adding destination and people columns', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'wayfar-test-'));
  testDirectories.push(directory);
  const databasePath = join(directory, 'saved.sqlite');
  const legacy = new Database(databasePath);
  legacy.exec(`
    CREATE TABLE trips (id INTEGER PRIMARY KEY, name TEXT NOT NULL, start_date TEXT, end_date TEXT);
    INSERT INTO trips (name, start_date) VALUES ('Old trip', '2027-01-01');
  `);
  legacy.close();
  const instance = createApp({ databasePath });
  const server = await new Promise((resolve) => {
    const listener = instance.app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  running.push({ server, instance });
  const result = await (await fetch(`http://127.0.0.1:${server.address().port}/api/trips`)).json();
  expect(result.trips[0]).toMatchObject({
    name: 'Old trip', startDate: '2027-01-01', endDate: null, destinationId: null, people: null, placeIds: [],
  });
});
