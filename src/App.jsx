const plannedFeatures = [
  'Discover destinations',
  'Build itineraries',
  'Track trip budgets',
  'Prepare packing checklists',
  'Save favorite places',
];

export default function App() {
  return (
    <main className="workspace">
      <header className="workspace__header">
        <span className="workspace__mark" aria-hidden="true">*</span>
        <span>Travel App</span>
      </header>

      <section className="intro" aria-labelledby="intro-title">
        <p className="intro__eyebrow">Your frontend starting point</p>
        <h1 id="intro-title">A little space for big adventures.</h1>
        <p className="intro__description">
          The workspace is ready. This is a starting screen for the travel
          planning experience we will build.
        </p>
      </section>

      <section className="feature-list" aria-labelledby="features-title">
        <h2 id="features-title">Planned features</h2>
        <p>These features are not available yet.</p>
        <ul>
          {plannedFeatures.map((feature) => (
            <li key={feature}>{feature}</li>
          ))}
        </ul>
      </section>
    </main>
  );
}
