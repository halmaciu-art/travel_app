import express from 'express';
import Database from 'better-sqlite3';
import { registerTripRoutes } from './trips.js';

const placeIdPattern = /^[A-Za-z0-9_-]{1,256}$/;
const placeFields = 'id,displayName,formattedAddress,googleMapsUri,attributions';
const googleErrorMessages = {
  SERVICE_DISABLED: 'Places API (New) is disabled for this Google Cloud project. Enable it and try again.',
  API_KEY_SERVICE_BLOCKED: 'This API key is not allowed to use Places API (New). Check its API restrictions.',
  API_KEY_HTTP_REFERRER_BLOCKED: 'This key has website restrictions that do not permit server-side requests. Use a server-side key restricted by IP address.',
  API_KEY_IP_ADDRESS_BLOCKED: 'The server IP address is not allowed by this API key. Check its IP restrictions.',
  BILLING_DISABLED: 'Billing is not enabled for this Google Cloud project.',
  API_KEY_INVALID: 'Google rejected the API key. Check that the key is valid and belongs to the correct project.',
  API_KEY_EXPIRED: 'The Google API key has expired. Use a valid server-side key.',
};

function publicPlace(place) {
  if (!place || typeof place.id !== 'string' || !placeIdPattern.test(place.id)
    || typeof place.displayName?.text !== 'string') {
    throw new Error('Google Places returned an invalid place.');
  }

  return {
    id: place.id,
    name: place.displayName.text,
    address: place.formattedAddress || '',
    mapsUrl: place.googleMapsUri || '',
    attributions: Array.isArray(place.attributions) ? place.attributions : [],
  };
}

export function createApp({ databasePath, apiKey, fetchImpl = fetch }) {
  const db = new Database(databasePath);
  db.pragma('journal_mode = WAL');
  db.exec('CREATE TABLE IF NOT EXISTS saved_places (place_id TEXT PRIMARY KEY NOT NULL, saved_at INTEGER NOT NULL)');

  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    const host = req.get('host') || '';
    const origin = req.get('origin');
    let allowedOrigin = !origin;
    if (origin) {
      try {
        const url = new URL(origin);
        allowedOrigin = url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
      } catch {
        allowedOrigin = false;
      }
    }
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)
      || !allowedOrigin || req.get('sec-fetch-site') === 'cross-site') {
      return res.status(403).json({ error: 'Only local requests are allowed.' });
    }
    return next();
  });
  app.use(express.json({ limit: '2kb' }));

  async function googleRequest(path, options, fieldMask) {
    if (!apiKey) {
      const error = new Error('Google Places is not configured. Set GOOGLE_MAPS_API_KEY on the server.');
      error.status = 503;
      throw error;
    }

    let response;
    try {
      response = await fetchImpl(`https://places.googleapis.com/v1/${path}`, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': fieldMask,
        },
        signal: AbortSignal.timeout(10000),
      });
    } catch (cause) {
      const error = new Error('Could not reach Google Places. Please try again.', { cause });
      error.status = 502;
      throw error;
    }

    if (!response.ok) {
      let detail;
      if (response.status === 400 || response.status === 403) {
        try {
          const body = await response.json();
          const reasons = Array.isArray(body?.error?.details) ? body.error.details : [];
          detail = reasons
            .map((item) => Object.hasOwn(googleErrorMessages, item?.reason)
              ? googleErrorMessages[item.reason]
              : undefined)
            .find(Boolean);
        } catch {
          console.warn('Google Places returned an unreadable error response.');
        }
      }
      const error = new Error(
        response.status === 404
          ? 'This place is no longer available from Google Places.'
          : detail || `Google Places request failed (HTTP ${response.status}). Check the API configuration and billing.`,
      );
      error.status = response.status === 404 ? 404 : 502;
      throw error;
    }

    return response.json();
  }

  app.get('/api/places/search', async (req, res) => {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (!query || query.length > 200) {
      return res.status(400).json({ error: 'Enter a destination of up to 200 characters.' });
    }

    const result = await googleRequest(
      'places:searchText',
      { method: 'POST', body: JSON.stringify({ textQuery: query, pageSize: 12 }) },
      placeFields.split(',').map((field) => `places.${field}`).join(','),
    );
    if (result.places !== undefined && !Array.isArray(result.places)) {
      throw new Error('Google Places returned invalid search results.');
    }
    return res.json({ places: (result.places || []).map(publicPlace) });
  });

  app.get('/api/places/:id', async (req, res) => {
    if (!placeIdPattern.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid place ID.' });
    }
    const result = await googleRequest(
      `places/${encodeURIComponent(req.params.id)}`,
      { method: 'GET' },
      placeFields,
    );
    const place = publicPlace(result);
    if (place.id !== req.params.id) {
      throw new Error('Google Places returned a different place ID.');
    }
    return res.json({ place });
  });

  app.get('/api/saved', (req, res) => {
    const rows = db.prepare('SELECT place_id FROM saved_places ORDER BY saved_at DESC, rowid DESC').all();
    res.json({ ids: rows.map((row) => row.place_id) });
  });

  app.post('/api/saved', (req, res) => {
    const id = req.body?.id;
    if (typeof id !== 'string' || !placeIdPattern.test(id)) {
      return res.status(400).json({ error: 'Invalid place ID.' });
    }
    db.prepare('INSERT OR IGNORE INTO saved_places (place_id, saved_at) VALUES (?, ?)').run(id, Date.now());
    return res.status(200).json({ id });
  });

  app.delete('/api/saved/:id', (req, res) => {
    if (!placeIdPattern.test(req.params.id)) {
      return res.status(400).json({ error: 'Invalid place ID.' });
    }
    db.prepare('DELETE FROM saved_places WHERE place_id = ?').run(req.params.id);
    return res.status(204).end();
  });

  registerTripRoutes(app, db);

  app.use((error, req, res, next) => {
    if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
      return res.status(error.status).json({ error: 'Invalid request body.' });
    }
    console.error('API error:', error.message);
    return res.status(error.status || 500).json({
      error: error.status ? error.message : 'The server encountered an error. Please try again.',
    });
  });

  return { app, close: () => db.close() };
}
