function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function tripInput(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const { startDate, endDate, destinationId, people } = body || {};
  if (!name || name.length > 100) return { error: 'Enter a trip name of up to 100 characters.' };
  if (typeof destinationId !== 'string' || !destinationId) return { error: 'Choose a saved destination.' };
  if (!validDate(startDate) || !validDate(endDate)) return { error: 'Enter valid start and end dates.' };
  if (startDate > endDate) return { error: 'End date must be on or after the start date.' };
  if (!Number.isSafeInteger(people) || people < 1) return { error: 'Enter a whole number of people greater than zero.' };
  return { name, destinationId, startDate, endDate, people };
}

export function registerTripRoutes(app, db) {
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS trips (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      start_date TEXT,
      end_date TEXT,
      destination_id TEXT,
      people INTEGER
    );
    CREATE TABLE IF NOT EXISTS trip_places (
      trip_id INTEGER NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
      place_id TEXT NOT NULL,
      position INTEGER NOT NULL,
      PRIMARY KEY (trip_id, place_id)
    );
  `);
  db.transaction(() => {
    const columns = db.pragma('table_info(trips)').map((column) => column.name);
    if (!columns.includes('destination_id')) db.exec('ALTER TABLE trips ADD COLUMN destination_id TEXT');
    if (!columns.includes('people')) db.exec('ALTER TABLE trips ADD COLUMN people INTEGER');
  })();

  function getTrip(id) {
    const row = db.prepare('SELECT id, name, start_date, end_date, destination_id, people FROM trips WHERE id = ?').get(id);
    if (!row) return null;
    const places = db.prepare('SELECT place_id FROM trip_places WHERE trip_id = ? ORDER BY position').all(id);
    return {
      id: row.id,
      name: row.name,
      destinationId: row.destination_id,
      startDate: row.start_date,
      endDate: row.end_date,
      people: row.people,
      placeIds: places.map((place) => place.place_id),
    };
  }

  function tripId(req, res) {
    const value = req.params.id;
    if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) {
      res.status(400).json({ error: 'Invalid trip ID.' });
      return null;
    }
    const id = Number(value);
    if (!getTrip(id)) {
      res.status(404).json({ error: 'Trip not found.' });
      return null;
    }
    return id;
  }

  app.get('/api/trips', (req, res) => {
    const rows = db.prepare('SELECT id FROM trips ORDER BY id DESC').all();
    res.json({ trips: rows.map((row) => getTrip(row.id)) });
  });

  app.post('/api/trips', (req, res) => {
    const input = tripInput(req.body);
    if (input.error) return res.status(400).json({ error: input.error });
    if (!db.prepare('SELECT 1 FROM saved_places WHERE place_id = ?').get(input.destinationId)) {
      return res.status(400).json({ error: 'Choose a saved destination.' });
    }
    const result = db.prepare('INSERT INTO trips (name, destination_id, start_date, end_date, people) VALUES (?, ?, ?, ?, ?)')
      .run(input.name, input.destinationId, input.startDate, input.endDate, input.people);
    return res.status(201).json({ trip: getTrip(result.lastInsertRowid) });
  });

  app.put('/api/trips/:id', (req, res) => {
    const id = tripId(req, res);
    if (id === null) return;
    const input = tripInput(req.body);
    if (input.error) return res.status(400).json({ error: input.error });
    const current = getTrip(id);
    if (input.destinationId !== current.destinationId
      && !db.prepare('SELECT 1 FROM saved_places WHERE place_id = ?').get(input.destinationId)) {
      return res.status(400).json({ error: 'Choose a saved destination.' });
    }
    db.prepare('UPDATE trips SET name = ?, destination_id = ?, start_date = ?, end_date = ?, people = ? WHERE id = ?')
      .run(input.name, input.destinationId, input.startDate, input.endDate, input.people, id);
    return res.json({ trip: getTrip(id) });
  });

  app.delete('/api/trips/:id', (req, res) => {
    const id = tripId(req, res);
    if (id === null) return;
    db.prepare('DELETE FROM trips WHERE id = ?').run(id);
    return res.status(204).end();
  });

  app.post('/api/trips/:id/places', (req, res) => {
    const id = tripId(req, res);
    if (id === null) return;
    const placeId = req.body?.id;
    if (typeof placeId !== 'string' || !db.prepare('SELECT 1 FROM saved_places WHERE place_id = ?').get(placeId)) {
      return res.status(400).json({ error: 'Choose a saved place.' });
    }
    if (db.prepare('SELECT 1 FROM trip_places WHERE trip_id = ? AND place_id = ?').get(id, placeId)) {
      return res.status(409).json({ error: 'This place is already in the trip.' });
    }
    db.prepare(`
      INSERT INTO trip_places (trip_id, place_id, position)
      VALUES (?, ?, COALESCE((SELECT MAX(position) + 1 FROM trip_places WHERE trip_id = ?), 0))
    `).run(id, placeId, id);
    return res.status(201).json({ trip: getTrip(id) });
  });

  app.delete('/api/trips/:id/places/:placeId', (req, res) => {
    const id = tripId(req, res);
    if (id === null) return;
    const result = db.prepare('DELETE FROM trip_places WHERE trip_id = ? AND place_id = ?').run(id, req.params.placeId);
    if (!result.changes) return res.status(404).json({ error: 'Place not found in this trip.' });
    return res.json({ trip: getTrip(id) });
  });

  const movePlace = db.transaction((id, placeId, direction) => {
    const places = db.prepare('SELECT place_id, position FROM trip_places WHERE trip_id = ? ORDER BY position').all(id);
    const index = places.findIndex((place) => place.place_id === placeId);
    if (index === -1) return 'missing';
    const target = direction === 'up' ? index - 1 : index + 1;
    if (target < 0 || target >= places.length) return 'boundary';
    const update = db.prepare('UPDATE trip_places SET position = ? WHERE trip_id = ? AND place_id = ?');
    update.run(places[target].position, id, places[index].place_id);
    update.run(places[index].position, id, places[target].place_id);
    return 'moved';
  });

  app.put('/api/trips/:id/places/:placeId/order', (req, res) => {
    const id = tripId(req, res);
    if (id === null) return;
    if (!['up', 'down'].includes(req.body?.direction)) {
      return res.status(400).json({ error: 'Choose an up or down direction.' });
    }
    const result = movePlace(id, req.params.placeId, req.body.direction);
    if (result === 'missing') return res.status(404).json({ error: 'Place not found in this trip.' });
    if (result === 'boundary') return res.status(409).json({ error: 'Place cannot move further in that direction.' });
    return res.json({ trip: getTrip(id) });
  });
}
