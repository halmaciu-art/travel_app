import { render, screen } from '@testing-library/react';
import App from './App.jsx';

test('presents the planned features as not yet available', () => {
  render(<App />);

  expect(screen.getByRole('heading', { name: 'Planned features' })).toBeTruthy();
  expect(screen.getByText('These features are not available yet.')).toBeTruthy();
  expect(screen.getByText('Build itineraries')).toBeTruthy();
});
