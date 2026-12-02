import 'dotenv/config';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createApp } from './app.js';

const dataDirectory = resolve('data');
mkdirSync(dataDirectory, { recursive: true });

const { app, close } = createApp({
  databasePath: resolve(dataDirectory, 'wayfar.sqlite'),
  apiKey: process.env.GOOGLE_MAPS_API_KEY,
});

const server = app.listen(3001, '127.0.0.1', () => {
  console.log('Wayfar API listening at http://127.0.0.1:3001');
  if (!process.env.GOOGLE_MAPS_API_KEY) {
    console.warn('GOOGLE_MAPS_API_KEY is not set. Destination search is unavailable.');
  }
});

function shutdown() {
  server.close(() => {
    close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
