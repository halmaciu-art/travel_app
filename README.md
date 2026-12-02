# Wayfar

Wayfar searches destinations through Google Places and stores shared saved
places and trip itineraries in a local SQLite database. Both persist between
restarts.

## Features

- Search for places using a destination, check-in and check-out dates, and a
  traveler count. A Google Maps hotel search appears on the page; dates and
  travelers are displayed for reference but do not filter the map. A link
  opens the search in Google Maps in the same tab if the map is unavailable.
- Save and remove places from a shared list.
- Create, edit, and delete trips with a saved destination, start and end dates,
  and number of people. Add saved places and arrange or remove them; removing
  a saved place does not remove it from trips. Older incomplete trips remain
  available and can be completed using Edit trip.
- Dates and traveler counts do not filter the app's place results. Budgets,
  packing checklists, and user accounts are planned, not implemented.

## Development setup

The local workspace uses Node.js, React, Vite, Express, and SQLite.

### Prerequisites

- Git
- Node.js 20.19 or later on the 20.x line, 22.12 or later on the 22.x
  line, or 24 or later (including npm)
- A Google Cloud project with billing and the **Places API (New)** enabled.
  Search and loading saved-place details use Google Places requests and may
  incur charges. See [Google Maps Platform pricing](https://mapsplatform.google.com/pricing/).

### Install dependencies

Open the repository folder in VS Code, then run in its terminal:

```powershell
npm.cmd install
```

On Windows, `npm.cmd` also works when PowerShell's execution policy blocks
`npm.ps1`. On other platforms, use `npm` instead of `npm.cmd`.

The installed packages are local to this project in `node_modules/`. This
directory is not committed; run the installation command again after a fresh
clone. SQLite uses native bindings, so a supported prebuilt binary or a local
C++ build toolchain is required.

### Configure Google Places

Copy `.env.example` to `.env` and set `GOOGLE_MAPS_API_KEY` to a server-side
Google Maps Platform API key with Places API (New) enabled:

```powershell
Copy-Item .env.example .env
```

Edit `.env` locally. Never commit or share the server key; `.env` is ignored,
and this key is used only by the backend. Apply appropriate API and server IP
restrictions in Google Cloud. Restart the backend after changing the key.

If Google returns HTTP 403, confirm that Places API (New) is enabled and
billing is active in the key's Google Cloud project. If the key has API
restrictions, allow Places API (New). This backend makes server-side requests,
so a website-restricted key is unsuitable; use an IP-restricted key allowing
the server's public outbound IP. Changes may take a few minutes to propagate.

### Configure the embedded map

Enable the **Maps Embed API** in a Google Cloud project with billing enabled.
Create a separate browser key restricted to the Maps Embed API and the website's
HTTP referrers (including the local development origin). Set
`VITE_GOOGLE_MAPS_EMBED_API_KEY` in `.env`, then restart Vite or rebuild.
This key is included in the frontend and visible to visitors; never use the
server-side key for it. Without a configured key, the app provides a same-tab
link to the hotel search instead of an embedded map.

### Run the application

Start the backend and development server together, then open the local Vite
URL printed in the terminal:

```powershell
npm.cmd run dev
```

The backend listens on `127.0.0.1:3001`; Vite proxies `/api` requests to it.
The SQLite database is created under `data/`, which is ignored by Git. Everyone
using this instance shares the same saved places and trips, with no login or access control.
This setup is intended for local development, not public deployment.

For a production build and local preview, first run the backend in one terminal:

```powershell
npm.cmd run build
npm.cmd run start
```

Then in a second terminal:

```powershell
npm.cmd run preview
```

`preview` serves a previously generated production build and proxies requests
to the backend; neither command is configured as a public production server.

Only Google place IDs are stored in SQLite. Place details are fetched again
from Google when saved places or itinerary places are loaded, in accordance with
[Places API policies](https://developers.google.com/maps/documentation/places/web-service/policies).
Review Google's applicable terms and attribution, privacy, and terms-of-use
requirements before deploying.

### GitHub Pages preview

The GitHub Pages workflow publishes a **frontend-only preview**. Visitors can
see an embedded Google Maps hotel search, but destination results, saved places, and
trip itineraries are unavailable because GitHub Pages cannot run the backend.
The preview displays this limitation and does not include the server API key.

To publish this repository:

1. In GitHub, open **Settings > Pages** and select **GitHub Actions** as the
   build and deployment source.
2. Set the repository Actions variable `VITE_GOOGLE_MAPS_EMBED_API_KEY` to
   the browser key, restricted to your GitHub Pages referrer.
3. Commit these changes and push them to `main` (or merge your branch into
   `main`). The **Deploy GitHub Pages** workflow runs automatically; it can
   also be started manually from the Actions tab.
4. After the workflow succeeds, open the URL shown in **Settings > Pages** or
   in the deployment. For this repository, the expected address is
   `https://halmaciu-art.github.io/travel_app/`.

The full app still requires a separately hosted backend and database; this
local-only backend is not configured for public deployment.

### Testing

Vitest runs tests in a simulated browser environment using jsdom. React Testing
Library is available for testing components. Add files named `*.test.js`,
`*.test.jsx`, `*.spec.js`, or `*.spec.jsx` alongside the code being tested.
Then run:

```powershell
npm.cmd test
```

Use `npm.cmd run test:watch` to rerun tests as files change. This setup simulates
the DOM; it is not an isolated container or a real browser.

### Frontend structure

- `index.html`: Vite entry page
- `src/main.jsx`: React entry point
- `src/App.jsx`: destination search and saved-place interactions
- `src/Itineraries.jsx`: trip creation and itinerary management
- `src/styles.css`: responsive page styles
- `server/app.js`: Places API routes and SQLite storage
- `server/trips.js`: trip and itinerary routes
- `server/index.js`: local backend entry point
- `vite.config.js`: React plugin and test configuration

## Roadmap

- User authentication and profile saving
- Interactive map integration
- Offline itinerary access
- Multi-currency support for budget tracking
