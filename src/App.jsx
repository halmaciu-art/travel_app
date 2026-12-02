import { useEffect, useState } from 'react';

const navigation = [
  { label: 'Discover', hash: '#discover' },
  { label: 'Destinations', hash: '#destinations' },
  { label: 'How it works', hash: '#how-it-works' },
];

function currentSection() {
  const index = navigation.findIndex((item) => item.hash === window.location.hash);
  return index === -1 ? 0 : index;
}

const destinations = [
  {
    name: 'Amalfi Coast',
    country: 'Italy',
    detail: 'Cliffside days & coastal drives',
    price: '$1,240',
    rating: '4.9',
    image:
      'https://images.unsplash.com/photo-1533587851505-d119e13fa0d7?auto=format&fit=crop&w=1000&q=85',
    className: 'destination-card__image--amalfi',
  },
  {
    name: 'Kyoto',
    country: 'Japan',
    detail: 'Quiet streets & ancient temples',
    price: '$1,680',
    rating: '4.8',
    image:
      'https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=1000&q=85',
    className: 'destination-card__image--kyoto',
  },
  {
    name: 'Machu Picchu',
    country: 'Peru',
    detail: 'Mountain trails & lost cities',
    price: '$1,390',
    rating: '5.0',
    image:
      'https://images.unsplash.com/photo-1526392060635-9d6019884377?auto=format&fit=crop&w=1000&q=85',
    className: 'destination-card__image--machu',
  },
];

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

export default function App() {
  const [destination, setDestination] = useState('');
  const [travelers, setTravelers] = useState('2 travelers');
  const [savedDestinations, setSavedDestinations] = useState([]);
  const [searchMessage, setSearchMessage] = useState('');
  const [activeSection, setActiveSection] = useState(currentSection);

  useEffect(() => {
    function updateSection() {
      setActiveSection(currentSection());
    }

    window.addEventListener('hashchange', updateSection);
    return () => window.removeEventListener('hashchange', updateSection);
  }, []);

  function handleSearch(event) {
    event.preventDefault();
    const place = destination.trim() || 'somewhere wonderful';
    setSearchMessage(
      `Your search for ${place} (${travelers}) is ready to plan.`,
    );
  }

  function toggleSaved(name) {
    setSavedDestinations((saved) =>
      saved.includes(name)
        ? saved.filter((destinationName) => destinationName !== name)
        : [...saved, name],
    );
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

          <a className="header-cta" href="#discover">
            Start planning <ArrowIcon />
          </a>
        </header>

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

        <form className="search-panel" onSubmit={handleSearch}>
          <label className="search-field search-field--destination">
            <span className="search-field__icon">
              <PinIcon />
            </span>
            <span className="search-field__body">
              <span className="search-field__label">WHERE TO?</span>
              <input
                aria-label="Where to?"
                onChange={(event) => setDestination(event.target.value)}
                placeholder="Anywhere you dream of"
                value={destination}
              />
            </span>
          </label>
          <label className="search-field">
            <span className="search-field__icon search-field__icon--calendar" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <rect x="3.5" y="5" width="17" height="16" rx="2" />
                <path d="M7.5 3v4M16.5 3v4M3.5 10h17" />
              </svg>
            </span>
            <span className="search-field__body">
              <span className="search-field__label">WHEN?</span>
              <input aria-label="When?" placeholder="Add your dates" type="text" />
            </span>
          </label>
          <label className="search-field search-field--travelers">
            <span className="search-field__icon search-field__icon--people" aria-hidden="true">
              <svg viewBox="0 0 24 24">
                <circle cx="9" cy="8" r="3" />
                <path d="M3.5 20v-1.5a5.5 5.5 0 0 1 11 0V20ZM16 5.5a3 3 0 0 1 0 5.8m1.5 3a5 5 0 0 1 3 4.6V20h-3" />
              </svg>
            </span>
            <span className="search-field__body">
              <span className="search-field__label">WHO&apos;S GOING?</span>
              <select
                aria-label="Who's going?"
                onChange={(event) => setTravelers(event.target.value)}
                value={travelers}
              >
                <option>1 traveler</option>
                <option>2 travelers</option>
                <option>3 travelers</option>
                <option>4+ travelers</option>
              </select>
            </span>
          </label>
          <button className="search-button" type="submit">
            <span>Explore</span>
            <ArrowIcon />
          </button>
        </form>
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
                A FEW PLACES TO BEGIN
              </p>
              <h2 id="destinations-title">
                A little <span>inspiration.</span>
              </h2>
            </div>
            <a className="text-link section-heading__link" href="#destinations">
              See all destinations <ArrowIcon />
            </a>
          </div>

          <div className="destination-grid">
            {destinations.map((place, index) => {
              const isSaved = savedDestinations.includes(place.name);
              return (
                <article className="destination-card" key={place.name}>
                  <div
                    className={`destination-card__image ${place.className}`}
                    role="img"
                    aria-label={`${place.name}, ${place.country}`}
                    style={{ backgroundImage: `url("${place.image}")` }}
                  >
                    <span className="destination-card__index">
                      0{index + 1} <span>/ 03</span>
                    </span>
                    <button
                      aria-label={`${isSaved ? 'Remove' : 'Save'} ${place.name}`}
                      aria-pressed={isSaved}
                      className={`save-button${isSaved ? ' save-button--saved' : ''}`}
                      onClick={() => toggleSaved(place.name)}
                      type="button"
                    >
                      <svg viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M20.8 8.8c0 4.2-8.8 10-8.8 10s-8.8-5.8-8.8-10a4.7 4.7 0 0 1 8.8-2.3 4.7 4.7 0 0 1 8.8 2.3Z" />
                      </svg>
                    </button>
                    <span className="destination-card__rating">
                      <span aria-hidden="true">★</span> {place.rating}
                    </span>
                  </div>
                  <div className="destination-card__content">
                    <div className="destination-card__title-row">
                      <h3>{place.name}</h3>
                      <span>{place.country}</span>
                    </div>
                    <p>{place.detail}</p>
                    <div className="destination-card__footer">
                      <span>
                        from <strong>{place.price}</strong> <small>/ person</small>
                      </span>
                      <a href="#discover" aria-label={`Explore ${place.name}`}>
                        <ArrowIcon />
                      </a>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        <footer className="site-footer" id="how-it-works">
          <p>Made for the places you haven&apos;t been yet.</p>
          <span>Wayfar. &nbsp;·&nbsp; FIND YOUR SOMEWHERE</span>
        </footer>
      </div>
    </main>
  );
}
