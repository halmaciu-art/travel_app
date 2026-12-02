import { fireEvent, render, screen } from '@testing-library/react';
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
