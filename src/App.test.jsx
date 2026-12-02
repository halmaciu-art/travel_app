import { act, fireEvent, render, screen } from '@testing-library/react';
import App from './App.jsx';

test('shows destination inspiration and lets travelers save a place', () => {
  render(<App />);

  expect(
    screen.getByRole('heading', { name: 'The world is closer than you think.' }),
  ).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'A little inspiration.' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Amalfi Coast' })).toBeTruthy();

  const saveButton = screen.getByRole('button', { name: 'Save Amalfi Coast' });
  fireEvent.click(saveButton);
  expect(
    screen.getByRole('button', { name: 'Remove Amalfi Coast' }).getAttribute('aria-pressed'),
  ).toBe('true');
});

test('submits the selected destination and traveler count', () => {
  render(<App />);

  fireEvent.change(screen.getByRole('textbox', { name: 'Where to?' }), {
    target: { value: 'Lisbon' },
  });
  fireEvent.change(screen.getByRole('combobox', { name: "Who's going?" }), {
    target: { value: '3 travelers' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Explore' }));

  expect(screen.getByRole('status').textContent).toBe(
    'Your search for Lisbon (3 travelers) is ready to plan.',
  );
});

test('updates the active navigation item when the page location changes', () => {
  render(<App />);

  expect(screen.getByRole('link', { name: 'Discover' }).getAttribute('aria-current')).toBe('location');
  act(() => {
    window.history.pushState(null, '', '#destinations');
    window.dispatchEvent(new Event('hashchange'));
  });
  expect(screen.getByRole('link', { name: 'Destinations' }).getAttribute('aria-current')).toBe('location');
  expect(screen.getByRole('link', { name: 'Discover' }).hasAttribute('aria-current')).toBe(false);

  act(() => {
    window.history.replaceState(null, '', '/');
    window.dispatchEvent(new Event('hashchange'));
  });
});
