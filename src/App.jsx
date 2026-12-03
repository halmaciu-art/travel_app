import { useEffect, useState } from 'react';
import googleMapsLogo from './assets/google-maps-attribution.svg';
import { httpsUrl, requestJson } from './api.js';
import Itineraries from './Itineraries.jsx';

const navigation = [
  { label: 'Discover', hash: '#discover' },
  { label: 'Destinations', hash: '#destinations' },
  { label: 'How it works', hash: '#how-it-works' },
];

function currentSection() {
  const index = navigation.findIndex((item) => item.hash === window.location.hash);
  return index === -1 ? 0 : index;
}

function PinIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

function ArrowIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 12h14M13 5l7 7-7 7" />
    </svg>
  );
}

function PlaceCard({ place, isSaved, isSaving, onToggle, canSave }) {
  const mapsUrl = httpsUrl(place.mapsUrl);
  return (
    <article className="place-card">
      <div className="place-card__top">
        <span className="place-card__icon"><PinIcon /></span>
        <button
          aria-label={`${isSaved ? 'Remove' : 'Save'} ${place.name || place.id}`}
          aria-pressed={isSaved}
          className={`save-button${isSaved ? ' save-button--saved' : ''}`}
          disabled={isSaving || !canSave}
          onClick={() => onToggle(place)}
          type="button"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20.8 8.8c0 4.2-8.8 10-8.8 10s-8.8-5.8-8.8-10a4.7 4.7 0 0 1 8.8-2.3 4.7 4.7 0 0 1 8.8 2.3Z" />
          </svg>
        </button>
      </div>
      <h3>{place.name || 'Saved place unavailable'}</h3>
      <p>{place.unavailable ? `Could not load details for ${place.id}. You can still remove it.` : place.address}</p>
      {mapsUrl && (
        <a className="text-link" href={mapsUrl} rel="noreferrer" target="_blank">
          View on Google Maps <ArrowIcon />
        </a>
      )}
      {place.attributions?.map((attribution, index) => {
        const url = httpsUrl(attribution.providerUri);
        return (
          <p className="place-card__attribution" key={`${attribution.provider}-${index}`}>
            {url
              ? <a href={url} rel="noreferrer" target="_blank">{attribution.provider}</a>
              : attribution.provider}
          </p>
        );
      })}
    </article>
  );
}

export default function App() {
  const staticPreview = import.meta.env.VITE_STATIC_PREVIEW === 'true';
  const mapsEmbedKey = import.meta.env.VITE_GOOGLE_MAPS_EMBED_API_KEY;
  const [destination, setDestination] = useState('');
  const [destinationFocused, setDestinationFocused] = useState(false);
  const [selectedDestination, setSelectedDestination] = useState(null);
  const [suggestionPlaces, setSuggestionPlaces] = useState([]);
  const [suggestionStatus, setSuggestionStatus] = useState('idle');
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState(-1);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [travelers, setTravelers] = useState('');
  const [results, setResults] = useState(null);
  const [savedDestinations, setSavedDestinations] = useState(null);
  const [searchMessage, setSearchMessage] = useState('');
  const [hotelSearch, setHotelSearch] = useState(null);
  const [savedError, setSavedError] = useState('');
  const [searching, setSearching] = useState(false);
  const [savingIds, setSavingIds] = useState([]);
  const [reloadSaved, setReloadSaved] = useState(0);
  const [activeSection, setActiveSection] = useState(currentSection);

  useEffect(() => {
    function updateSection() {
      setActiveSection(currentSection());
    }

    window.addEventListener('hashchange', updateSection);
    return () => window.removeEventListener('hashchange', updateSection);
  }, []);

  useEffect(() => {
    const query = destination.trim();
    if (staticPreview || !destinationFocused || query.length < 2 || selectedDestination?.name === query) {
      setSuggestionPlaces([]);
      setSuggestionStatus('idle');
      setActiveSuggestionIndex(-1);
      return undefined;
    }

    const controller = new AbortController();
    setSuggestionPlaces([]);
    setSuggestionStatus('idle');
    setActiveSuggestionIndex(-1);
    const timeout = setTimeout(async () => {
      setSuggestionStatus('loading');
      try {
        const { places } = await requestJson(`/api/places/search?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setSuggestionPlaces(places.slice(0, 5));
          setSuggestionStatus('success');
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setSuggestionPlaces([]);
          setSuggestionStatus(`error:${error.message}`);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [destination, destinationFocused, selectedDestination, staticPreview]);

  useEffect(() => {
    if (staticPreview) return;
    const controller = new AbortController();
    async function loadSaved() {
      try {
        const { ids } = await requestJson('/api/saved', { signal: controller.signal });
        const places = await Promise.all(ids.map(async (id) => {
          try {
            const result = await requestJson(`/api/places/${encodeURIComponent(id)}`, {
              signal: controller.signal,
            });
            return result.place;
          } catch (error) {
            if (controller.signal.aborted) throw error;
            return { id, unavailable: true };
          }
        }));
        if (!controller.signal.aborted) {
          setSavedDestinations(places);
          setSavedError(places.some((place) => place.unavailable)
            ? 'Some saved place details could not be loaded. Check your Google Places configuration or try again.'
            : '');
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setSavedError(`Could not load saved places: ${error.message}`);
        }
      }
    }
    loadSaved();
    return () => controller.abort();
  }, [reloadSaved, staticPreview]);

  async function handleSearch(event) {
    event.preventDefault();
    setDestinationFocused(false);
    const typedDestination = destination.trim();
    const query = selectedDestination?.name === typedDestination
      ? [selectedDestination.name, selectedDestination.address].filter(Boolean).join(', ')
      : typedDestination;
    if (!query) {
      setHotelSearch(null);
      setSearchMessage('Enter a destination to search.');
      return;
    }
    if (!startDate || !endDate) {
      setHotelSearch(null);
      setSearchMessage('Enter both check-in and check-out dates.');
      return;
    }
    if (endDate < startDate) {
      setHotelSearch(null);
      setSearchMessage('Check-out date must be on or after check-in date.');
      return;
    }
    const travelerCount = Number(travelers);
    if (!travelers || !Number.isSafeInteger(travelerCount) || travelerCount < 1) {
      setHotelSearch(null);
      setSearchMessage('Enter a whole number of travelers greater than zero.');
      return;
    }
    const mapsUrl = new URL('https://www.google.com/maps/search/');
    mapsUrl.search = new URLSearchParams({ api: '1', query: `hotels in ${query}` }).toString();
    const embedUrl = new URL('https://www.google.com/maps/embed/v1/search');
    embedUrl.search = new URLSearchParams({ key: mapsEmbedKey || '', q: `hotels in ${query}` }).toString();
    setHotelSearch({ url: mapsUrl.href, embedUrl: embedUrl.href, startDate, endDate, travelers: travelerCount });
    if (staticPreview) {
      setSearchMessage('Hotel search is ready in Google Maps. Destination results are unavailable in this preview.');
      return;
    }
    setSearching(true);
    setSearchMessage('');
    setResults(null);
    try {
      const { places } = await requestJson(`/api/places/search?q=${encodeURIComponent(query)}`);
      setResults(places);
      setSearchMessage(places.length ? `Found ${places.length} places for "${query}".` : `No places found for "${query}".`);
    } catch (error) {
      setSearchMessage(`Search failed: ${error.message}`);
    } finally {
      setSearching(false);
    }
  }

  function chooseSuggestion(place) {
    setDestination(place.name);
    setSelectedDestination(place);
    setSuggestionPlaces([]);
    setSuggestionStatus('idle');
    setActiveSuggestionIndex(-1);
    setDestinationFocused(false);
  }

  function handleDestinationKeyDown(event) {
    if (event.key === 'Escape') {
      setDestinationFocused(false);
      setSuggestionPlaces([]);
      setSuggestionStatus('idle');
      return;
    }
    if (event.key === 'ArrowDown' && suggestionPlaces.length) {
      event.preventDefault();
      setActiveSuggestionIndex((index) => Math.min(index + 1, suggestionPlaces.length - 1));
    }
    if (event.key === 'ArrowUp' && suggestionPlaces.length) {
      event.preventDefault();
      setActiveSuggestionIndex((index) => Math.max(index - 1, 0));
    }
    if (event.key === 'Enter' && activeSuggestionIndex >= 0) {
      event.preventDefault();
      chooseSuggestion(suggestionPlaces[activeSuggestionIndex]);
    }
  }

  async function toggleSaved(place) {
    const isSaved = savedDestinations.some((saved) => saved.id === place.id);
    setSavingIds((ids) => [...ids, place.id]);
    setSavedError('');
    try {
      if (isSaved) {
        await requestJson(`/api/saved/${encodeURIComponent(place.id)}`, { method: 'DELETE' });
        setSavedDestinations((saved) => saved.filter((item) => item.id !== place.id));
      } else {
        await requestJson('/api/saved', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: place.id }),
        });
        setSavedDestinations((saved) => [place, ...saved]);
      }
    } catch (error) {
      setSavedError(`Could not ${isSaved ? 'remove' : 'save'} this place: ${error.message}`);
    } finally {
      setSavingIds((ids) => ids.filter((id) => id !== place.id));
    }
  }

  return (
    <main>
      <div className="page-shell">
        <header className="site-header">
          <a className="brand" href="#" aria-label="Wayfar home">
            <span className="brand__mark" aria-hidden="true">
              <svg viewBox="0 0 32 32">
                <path d="M25.8 5.2C15.5 5.2 7.1 8.1 7.1 17.4c0 4.7 3.2 7.7 7.5 7.7 8.1 0 10.1-9.4 11.2-19.9Z" />
                <path d="M5 27c4.2-6.4 9.3-10.6 16-14.3" />
              </svg>
            </span>
            <span>Wayfar<span className="brand__period">.</span></span>
          </a>

          <nav
            className="main-nav"
            aria-label="Main navigation"
            style={{ '--active-nav-index': activeSection }}
          >
            {navigation.map((item, index) => (
              <a
                aria-current={index === activeSection ? 'location' : undefined}
                className={`main-nav__link${index === activeSection ? ' main-nav__link--active' : ''}`}
                href={item.hash}
                key={item.hash}
              >
                {item.label}
              </a>
            ))}
          </nav>

          <a className="header-cta" href={staticPreview ? '#discover' : '#itineraries'}>
            {staticPreview ? 'Find hotels' : 'Start planning'} <ArrowIcon />
          </a>
        </header>

        {staticPreview && (
          <aside className="preview-notice">
            <strong>Website preview</strong>
            <span>Google Maps hotel search is available. Destination results, saved places, and trips require the backend and are not available on GitHub Pages.</span>
          </aside>
        )}

        <section className="hero" id="discover" aria-labelledby="hero-title">
          <div className="hero__copy">
            <p className="eyebrow">
              <span className="eyebrow__line" />
              YOUR NEXT CHAPTER STARTS HERE
            </p>
            <h1 id="hero-title">
              The world
              <br />
              is <span>closer</span>
              <br />
              than you think.
            </h1>
            <p className="hero__description">
              Curated routes and stays for places that stay with you. Plan
              every step in one place.
            </p>
            <a className="text-link" href="#destinations">
              Find your somewhere <ArrowIcon />
            </a>
          </div>

          <div className="hero__visual" role="img" aria-label="Manarola, Cinque Terre, Italy, beside the sea">
            <div className="hero-note">
              <span className="hero-note__icon" aria-hidden="true">
                ✳
              </span>
              <span>
                <strong>Somewhere new</strong>
                <small>is calling</small>
              </span>
              <span className="hero-note__arrow" aria-hidden="true">
                ↗
              </span>
            </div>
            <div className="hero-caption">
              <span>MANAROLA, CINQUE TERRE, ITALY</span>
              <span className="hero-caption__dot" />
              <span>44°06&apos; N, 9°43&apos; E</span>
            </div>
            <div className="hero-count">
              <strong>01</strong>
              <span>/ 04</span>
              <span className="hero-count__rule" />
              <span>Coastal escapes</span>
            </div>
          </div>
        </section>

        <form className="search-panel" noValidate onSubmit={handleSearch}>
          <div className="search-field search-field--destination">
            <span className="search-field__icon">
              <PinIcon />
            </span>
            <span className="search-field__body">
              <label className="search-field__label" htmlFor="destination-input">WHERE TO?</label>
              <span className="destination-input-wrap">
                <input
                  aria-activedescendant={activeSuggestionIndex >= 0
                    ? `destination-suggestion-${activeSuggestionIndex}`
                    : undefined}
                  aria-autocomplete="list"
                  aria-controls={suggestionPlaces.length ? 'destination-suggestions' : undefined}
                  aria-expanded={destinationFocused && suggestionStatus !== 'idle'}
                  aria-label="Where to?"
                  id="destination-input"
                  onBlur={() => setDestinationFocused(false)}
                  onChange={(event) => {
                    setDestination(event.target.value);
                    setSelectedDestination(null);
                    setDestinationFocused(true);
                  }}
                  onFocus={() => setDestinationFocused(true)}
                  onKeyDown={handleDestinationKeyDown}
                  maxLength={200}
                  placeholder="Anywhere you dream of"
                  required
                  role="combobox"
                  value={destination}
                />
                {destinationFocused && suggestionStatus !== 'idle' && (
                  <div className="destination-suggestions">
                    {suggestionStatus === 'loading' && (
                      <p className="destination-suggestions__message" role="status">Searching Google Maps...</p>
                    )}
                    {suggestionStatus.startsWith('error:') && (
                      <p className="destination-suggestions__message" role="alert">
                        Could not load Google Maps suggestions: {suggestionStatus.slice(6)}
                      </p>
                    )}
                    {suggestionStatus === 'success' && suggestionPlaces.length === 0 && (
                      <p className="destination-suggestions__message" role="status">No destinations found.</p>
                    )}
                    {suggestionPlaces.length > 0 && (
                      <div
                        aria-label="Google Maps destination suggestions"
                        className="destination-suggestions__list"
                        id="destination-suggestions"
                        role="listbox"
                      >
                        {suggestionPlaces.map((place, index) => (
                          <button
                            aria-selected={index === activeSuggestionIndex}
                            className="destination-suggestion"
                            id={`destination-suggestion-${index}`}
                            key={place.id}
                            onClick={() => chooseSuggestion(place)}
                            onMouseDown={(event) => event.preventDefault()}
                            role="option"
                            type="button"
                          >
                            <span className="destination-suggestion__icon"><PinIcon /></span>
                            <span className="destination-suggestion__text">
                              <strong>{place.name}</strong>
                              {place.address && <small>{place.address}</small>}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    <div className="destination-suggestions__attribution">
                      <img alt="Google Maps" src={googleMapsLogo} />
                    </div>
                  </div>
                )}
              </span>
            </span>
          </div>
          <div className="search-field search-field--dates">
            <span className="search-field__icon search-field__icon--calendar" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <rect x="3.5" y="5" width="17" height="16" rx="2" />
                <path d="M7.5 3v4M16.5 3v4M3.5 10h17" />
              </svg>
            </span>
            <span className="search-field__body">
              <span className="search-field__label">WHEN?</span>
              <span className="search-field__dates">
                <label>
                  <span>Check-in</span>
                  <input aria-label="Check-in date" onChange={(event) => setStartDate(event.target.value)} required type="date" value={startDate} />
                </label>
                <label>
                  <span>Check-out</span>
                  <input aria-label="Check-out date" min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} required type="date" value={endDate} />
                </label>
              </span>
            </span>
          </div>
          <label className="search-field search-field--travelers">
            <span className="search-field__icon search-field__icon--people" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <circle cx="9" cy="8" r="3" />
                <path d="M3.5 20v-1.5a5.5 5.5 0 0 1 11 0V20ZM16 5.5a3 3 0 0 1 0 5.8m1.5 3a5 5 0 0 1 3 4.6V20h-3" />
              </svg>
            </span>
            <span className="search-field__body">
              <span className="search-field__label">WHO&apos;S GOING?</span>
              <input
                aria-label="Number of travelers"
                min="1"
                onChange={(event) => setTravelers(event.target.value)}
                placeholder="Number of travelers"
                required
                step="1"
                type="number"
                value={travelers}
              />
            </span>
          </label>
          <button className="search-button" disabled={searching} type="submit">
            <span>{searching ? 'Searching...' : 'Explore'}</span>
            <ArrowIcon />
          </button>
        </form>
        <p className="search-hint">Explore shows hotel results on the map below. Dates and number of travelers are not applied automatically.</p>
        {hotelSearch && (
          <p className="search-hint">
            Last search: {hotelSearch.startDate} to {hotelSearch.endDate}, {hotelSearch.travelers} {hotelSearch.travelers === 1 ? 'traveler' : 'travelers'}.
          </p>
        )}
        {hotelSearch && (mapsEmbedKey ? (
          <div className="hotel-map">
            <iframe
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              src={hotelSearch.embedUrl}
              title="Google Maps hotel search results"
            />
            <p className="search-hint">If the map is unavailable, <a href={hotelSearch.url}>open the hotel search in Google Maps</a>.</p>
          </div>
        ) : (
          <p className="search-hint" role="alert">
            The map is unavailable because the Maps Embed API key is not configured. <a href={hotelSearch.url}>Open the hotel search in Google Maps</a>.
          </p>
        ))}
        {searchMessage && (
          <p className="search-message" role="status">
            {searchMessage}
          </p>
        )}

        <section className="destinations" id="destinations" aria-labelledby="destinations-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">
                <span className="eyebrow__line" />
                FIND YOUR NEXT PLACE
              </p>
              <h2 id="destinations-title">
                Explore <span>destinations.</span>
              </h2>
            </div>
            {!staticPreview && (
              <a className="text-link section-heading__link" href="#saved-places">
                Saved places <ArrowIcon />
              </a>
            )}
          </div>
          {staticPreview
            ? <p className="places-empty">Destination results are not available in the GitHub Pages preview. Use Explore to find hotels in Google Maps.</p>
            : !results && !searching && <p className="places-empty">Search for a destination to discover places from Google Maps.</p>}
          {results?.length > 0 && (
            <div className="places-content">
              <div className="destination-grid">
                {results.map((place) => (
                  <PlaceCard
                    canSave={savedDestinations !== null}
                    isSaved={savedDestinations?.some((saved) => saved.id === place.id)}
                    isSaving={savingIds.includes(place.id)}
                    key={place.id}
                    onToggle={toggleSaved}
                    place={place}
                  />
                ))}
              </div>
              <img alt="Google Maps" className="google-attribution" src={googleMapsLogo} />
            </div>
          )}
        </section>

        {!staticPreview && <>
        <section className="saved-places" id="saved-places" aria-labelledby="saved-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow"><span className="eyebrow__line" /> KEEP THEM CLOSE</p>
              <h2 id="saved-title">Your <span>saved places.</span></h2>
            </div>
          </div>
          <p className="places-empty">Saved places are shared by everyone using this app.</p>
          {savedError && (
            <div className="saved-error" role="alert">
              <span>{savedError}</span>
              <button onClick={() => setReloadSaved((count) => count + 1)} type="button">Retry</button>
            </div>
          )}
          {savedDestinations === null && !savedError && <p className="places-empty" role="status">Loading saved places...</p>}
          {savedDestinations?.length === 0 && <p className="places-empty">No saved places yet. Search for somewhere and select the heart to save it.</p>}
          {savedDestinations?.length > 0 && (
            <div className="places-content">
              <div className="destination-grid">
                {savedDestinations.map((place) => (
                  <PlaceCard
                    canSave
                    isSaved
                    isSaving={savingIds.includes(place.id)}
                    key={place.id}
                    onToggle={toggleSaved}
                    place={place}
                  />
                ))}
              </div>
              {savedDestinations.some((place) => !place.unavailable) && (
                <img alt="Google Maps" className="google-attribution" src={googleMapsLogo} />
              )}
            </div>
          )}
        </section>

        <Itineraries savedPlaces={savedDestinations} savedLoadFailed={savedDestinations === null && Boolean(savedError)} />
        </>}

        <footer className="site-footer" id="how-it-works">
          <p>Made for the places you haven&apos;t been yet.</p>
          <span>Wayfar. &nbsp;·&nbsp; FIND YOUR SOMEWHERE</span>
        </footer>
      </div>
    </main>
  );
}
