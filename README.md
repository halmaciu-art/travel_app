# Travel App

Wayfar is a travel-planning frontend for discovering destinations and getting
started on a trip. The current page includes a destination search prototype
and saveable destination cards; search results and saved places are not yet
connected to a backend or persisted between visits.

## Planned features

- Destination discovery and saved favorites
- Itinerary builder
- Trip budget tracker
- Packing checklist

## Development setup

The local workspace uses Node.js, React, and Vite. A backend and database have
not yet been selected.

### Prerequisites

- Git
- Node.js 20.19 or later on the 20.x line, 22.12 or later on the 22.x
  line, or 24 or later (including npm)

### Install dependencies

Open the repository folder in VS Code, then run in its terminal:

```powershell
npm.cmd install
```

On Windows, `npm.cmd` also works when PowerShell's execution policy blocks
`npm.ps1`. On other platforms, use `npm` instead of `npm.cmd`.

The installed packages are local to this project in `node_modules/`. This
directory is not committed; run the installation command again after a fresh
clone. Never commit API keys or other secrets: local `.env` files are ignored.

### Run the application

Start the development server and open the local URL printed in the terminal:

```powershell
npm.cmd run dev
```

For a production build and local preview, run:

```powershell
npm.cmd run build
npm.cmd run preview
```

`preview` serves a previously generated production build; it is not a
production server.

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
- `src/App.jsx`: destination discovery page and search interactions
- `src/styles.css`: responsive page styles
- `vite.config.js`: React plugin and test configuration

## Roadmap

- User authentication and profile saving
- Interactive map integration
- Offline itinerary access
- Multi-currency support for budget tracking
