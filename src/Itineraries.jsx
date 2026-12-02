import { useEffect, useState } from 'react';
import googleMapsLogo from './assets/google-maps-attribution.svg';
import { httpsUrl, requestJson } from './api.js';

function TripForm({ trip, savedPlaces, details, busy, onSave, onCancel }) {
  const [name, setName] = useState(trip?.name || '');
  const [startDate, setStartDate] = useState(trip?.startDate || '');
  const [endDate, setEndDate] = useState(trip?.endDate || '');
  const [destinationId, setDestinationId] = useState(trip?.destinationId || '');
  const [people, setPeople] = useState(trip?.people?.toString() || '');
  const prefix = trip ? `trip-${trip.id}` : 'new-trip';
  const options = savedPlaces || [];
  const originalDestination = trip?.destinationId
    && !options.some((place) => place.id === trip.destinationId)
    ? details.get(trip.destinationId) || { id: trip.destinationId }
    : null;
  const destinations = originalDestination ? [originalDestination, ...options] : options;
  const selectedDestination = destinations.some((place) => place.id === destinationId) ? destinationId : '';

  async function submit(event) {
    event.preventDefault();
    const success = await onSave({ name, destinationId: selectedDestination, startDate, endDate, people: Number(people) });
    if (success && !trip) {
      setName('');
      setStartDate('');
      setEndDate('');
      setDestinationId('');
      setPeople('');
    }
  }

  return (
    <form className="trip-form" onSubmit={submit}>
      <label htmlFor={`${prefix}-name`}>
        Trip name
        <input id={`${prefix}-name`} maxLength={100} onChange={(event) => setName(event.target.value)} required value={name} />
      </label>
      <label htmlFor={`${prefix}-destination`}>
        Destination
        <select
          id={`${prefix}-destination`}
          onChange={(event) => setDestinationId(event.target.value)}
          required
          value={selectedDestination}
        >
          <option value="">{savedPlaces === null ? 'Loading saved places...' : 'Choose a saved destination'}</option>
          {destinations.map((place) => <option key={place.id} value={place.id}>{place.name || place.id}</option>)}
        </select>
      </label>
      <label htmlFor={`${prefix}-start`}>
        Start date
        <input id={`${prefix}-start`} onChange={(event) => setStartDate(event.target.value)} required type="date" value={startDate} />
      </label>
      <label htmlFor={`${prefix}-end`}>
        End date
        <input id={`${prefix}-end`} min={startDate || undefined} onChange={(event) => setEndDate(event.target.value)} required type="date" value={endDate} />
      </label>
      <label htmlFor={`${prefix}-people`}>
        Number of people
        <input id={`${prefix}-people`} min="1" onChange={(event) => setPeople(event.target.value)} required step="1" type="number" value={people} />
      </label>
      <div className="trip-form__actions">
        <button className="trip-button trip-button--primary" disabled={busy} type="submit">
          {trip ? 'Save changes' : 'Create trip'}
        </button>
        {onCancel && <button className="trip-button" disabled={busy} onClick={onCancel} type="button">Cancel</button>}
      </div>
    </form>
  );
}

function TripCard({ trip, savedPlaces, details, busy, updateTrip, deleteTrip, changePlaces }) {
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [selectedPlace, setSelectedPlace] = useState('');
  const availablePlaces = (savedPlaces || []).filter((place) => !trip.placeIds.includes(place.id));
  const selectedIsAvailable = availablePlaces.some((place) => place.id === selectedPlace);
  const destination = savedPlaces?.find((place) => place.id === trip.destinationId && !place.unavailable)
    || details.get(trip.destinationId);
  const incomplete = !trip.destinationId || !trip.startDate || !trip.endDate || !trip.people;

  async function saveEdit(values) {
    const success = await updateTrip(trip.id, values);
    if (success) setEditing(false);
    return success;
  }

  async function addPlace(event) {
    event.preventDefault();
    if (selectedIsAvailable && await changePlaces(trip.id, '', 'POST', { id: selectedPlace })) {
      setSelectedPlace('');
    }
  }

  return (
    <article className="trip-card">
      <div className="trip-card__header">
        <div>
          <h3>{trip.name}</h3>
          {incomplete && <p className="trip-card__incomplete">Trip details incomplete. Edit the trip to add its destination, dates, and number of people.</p>}
          {trip.destinationId && <p>
            Destination: {destination?.name || (destination?.unavailable ? `Details unavailable (${trip.destinationId})` : 'Loading...')}
          </p>}
          {destination?.attributions?.map((attribution, index) => {
            const url = httpsUrl(attribution.providerUri);
            return <p key={`${attribution.provider}-${index}`}>
              {url ? <a href={url} rel="noreferrer" target="_blank">{attribution.provider}</a> : attribution.provider}
            </p>;
          })}
          <p>
            {trip.startDate || trip.endDate
              ? `${trip.startDate || 'Start date not set'} — ${trip.endDate || 'End date not set'}`
              : 'Dates not set'}
          </p>
          {trip.people && <p>{trip.people} {trip.people === 1 ? 'person' : 'people'}</p>}
        </div>
        <div className="trip-card__actions">
          {!editing && <button className="trip-button" disabled={busy} onClick={() => setEditing(true)} type="button">Edit trip</button>}
          {!confirmDelete
            ? <button className="trip-button trip-button--danger" disabled={busy} onClick={() => setConfirmDelete(true)} type="button">Delete trip</button>
            : <>
              <button className="trip-button trip-button--danger" disabled={busy} onClick={() => deleteTrip(trip.id)} type="button">Confirm delete</button>
              <button className="trip-button" disabled={busy} onClick={() => setConfirmDelete(false)} type="button">Cancel delete</button>
            </>}
        </div>
      </div>
      {editing && <TripForm trip={trip} savedPlaces={savedPlaces} details={details} busy={busy} onSave={saveEdit} onCancel={() => setEditing(false)} />}
      <h4>Itinerary</h4>
      {trip.placeIds.length === 0
        ? <p className="places-empty">No places in this trip yet.</p>
        : <ol className="trip-places">
          {trip.placeIds.map((id, index) => {
            const place = savedPlaces?.find((item) => item.id === id && !item.unavailable) || details.get(id);
            const mapsUrl = httpsUrl(place?.mapsUrl);
            const label = place?.name || id;
            return (
              <li className="trip-place" key={id}>
                <div className="trip-place__details">
                  <strong>{label}</strong>
                  {place?.address && <span>{place.address}</span>}
                  {!place && <span>Loading place details...</span>}
                  {place?.unavailable && <span>Place details unavailable. You can still remove this place.</span>}
                  {mapsUrl && <a href={mapsUrl} rel="noreferrer" target="_blank">View on Google Maps</a>}
                  {place?.attributions?.map((attribution, attributionIndex) => {
                    const url = httpsUrl(attribution.providerUri);
                    return <span key={`${attribution.provider}-${attributionIndex}`}>
                      {url ? <a href={url} rel="noreferrer" target="_blank">{attribution.provider}</a> : attribution.provider}
                    </span>;
                  })}
                </div>
                <div className="trip-place__actions">
                  <button aria-label={`Move ${label} up in ${trip.name}`} className="trip-button" disabled={busy || index === 0} onClick={() => changePlaces(trip.id, `/${encodeURIComponent(id)}/order`, 'PUT', { direction: 'up' })} type="button">↑</button>
                  <button aria-label={`Move ${label} down in ${trip.name}`} className="trip-button" disabled={busy || index === trip.placeIds.length - 1} onClick={() => changePlaces(trip.id, `/${encodeURIComponent(id)}/order`, 'PUT', { direction: 'down' })} type="button">↓</button>
                  <button aria-label={`Remove ${label} from ${trip.name}`} className="trip-button" disabled={busy} onClick={() => changePlaces(trip.id, `/${encodeURIComponent(id)}`, 'DELETE')} type="button">Remove</button>
                </div>
              </li>
            );
          })}
        </ol>}
      {(destination && !destination.unavailable || trip.placeIds.some((id) => {
        const place = savedPlaces?.find((item) => item.id === id && !item.unavailable) || details.get(id);
        return place && !place.unavailable;
      })) && <img alt="Google Maps" className="google-attribution" src={googleMapsLogo} />}
      <form className="trip-add-place" onSubmit={addPlace}>
        <label htmlFor={`trip-${trip.id}-place`}>Add a saved place</label>
        <div>
          <select
            disabled={busy || !availablePlaces.length}
            id={`trip-${trip.id}-place`}
            onChange={(event) => setSelectedPlace(event.target.value)}
            value={selectedIsAvailable ? selectedPlace : ''}
          >
            <option value="">{savedPlaces === null ? 'Loading saved places...' : availablePlaces.length ? 'Choose a saved place' : 'No saved places available'}</option>
            {availablePlaces.map((place) => <option key={place.id} value={place.id}>{place.name || place.id}</option>)}
          </select>
          <button className="trip-button trip-button--primary" disabled={busy || !selectedIsAvailable} type="submit">Add place</button>
        </div>
      </form>
    </article>
  );
}

export default function Itineraries({ savedPlaces, savedLoadFailed = false }) {
  const [trips, setTrips] = useState(null);
  const [details, setDetails] = useState(new Map());
  const [error, setError] = useState('');
  const [detailsError, setDetailsError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    requestJson('/api/trips', { signal: controller.signal })
      .then(({ trips: loaded }) => {
        if (!controller.signal.aborted) {
          setTrips(loaded);
          setError('');
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(`Could not load trips: ${cause.message}`);
      });
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    if (!trips || (savedPlaces === null && !savedLoadFailed)) return;
    const ids = [...new Set(trips.flatMap((trip) => [trip.destinationId, ...trip.placeIds]).filter(Boolean))]
      .filter((id) => !details.has(id) && !(savedPlaces || []).some((place) => place.id === id && !place.unavailable));
    if (!ids.length) return;
    const controller = new AbortController();
    Promise.all(ids.map(async (id) => {
      try {
        const { place } = await requestJson(`/api/places/${encodeURIComponent(id)}`, { signal: controller.signal });
        return place;
      } catch (cause) {
        if (controller.signal.aborted) throw cause;
        return { id, unavailable: true };
      }
    })).then((places) => {
      if (!controller.signal.aborted) {
        setDetails((current) => new Map([...current, ...places.map((place) => [place.id, place])]));
        if (places.some((place) => place.unavailable)) setDetailsError('Some trip place details could not be loaded.');
      }
    }).catch((cause) => {
      if (!controller.signal.aborted) setDetailsError(`Could not load trip place details: ${cause.message}`);
    });
    return () => controller.abort();
  }, [trips, savedPlaces, savedLoadFailed, details]);

  async function mutate(url, method, body, apply) {
    setBusy(true);
    setError('');
    try {
      const result = await requestJson(url, {
        method,
        ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
      });
      apply(result);
      return true;
    } catch (cause) {
      setError(cause.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function replaceTrip({ trip }) {
    setTrips((current) => current.map((item) => item.id === trip.id ? trip : item));
  }

  function retryDetails() {
    setDetails((current) => new Map([...current].filter(([, place]) => !place.unavailable)));
    setDetailsError('');
  }

  return (
    <section className="itineraries" id="itineraries" aria-labelledby="itineraries-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow"><span className="eyebrow__line" /> MAKE IT YOURS</p>
          <h2 id="itineraries-title">Plan your <span>trips.</span></h2>
        </div>
      </div>
      <p className="places-empty">Save a destination, then create a trip with dates and number of people. Trips are shared with everyone using this app.</p>
      {savedPlaces?.length === 0 && <p className="places-empty">Search for a place and save it before creating a trip.</p>}
      {error && <div className="saved-error" role="alert">
        <span>{error}</span>
        {trips === null && <button onClick={() => setReload((count) => count + 1)} type="button">Retry</button>}
      </div>}
      {detailsError && <div className="saved-error" role="alert">
        <span>{detailsError}</span>
        <button onClick={retryDetails} type="button">Retry place details</button>
      </div>}
      {trips === null && !error && <p className="places-empty" role="status">Loading trips...</p>}
      {trips !== null && <>
        <TripForm savedPlaces={savedPlaces} details={details} busy={busy} onSave={(values) => mutate('/api/trips', 'POST', values, ({ trip }) => setTrips((current) => [trip, ...current]))} />
        {trips.length === 0 && <p className="places-empty">No trips yet. Create one to start planning.</p>}
        <div className="trips-list">
          {trips.map((trip) => <TripCard
            busy={busy}
            changePlaces={(id, suffix, method, body) => mutate(`/api/trips/${id}/places${suffix}`, method, body, replaceTrip)}
            deleteTrip={(id) => mutate(`/api/trips/${id}`, 'DELETE', null, () => setTrips((current) => current.filter((item) => item.id !== id)))}
            details={details}
            key={trip.id}
            savedPlaces={savedPlaces}
            trip={trip}
            updateTrip={(id, values) => mutate(`/api/trips/${id}`, 'PUT', values, replaceTrip)}
          />)}
        </div>
      </>}
    </section>
  );
}
