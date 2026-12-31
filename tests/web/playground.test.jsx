// @vitest-environment jsdom
import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { defaultRules, validateForm } from '@ifv/validation-core';
import { Playground } from '../../apps/web/src/features/form-validation/Playground.jsx';
vi.mock('../../apps/web/src/services/api.js', () => ({ api: vi.fn(async (path, body) => {
  if (path === '/validation/validate-form') return validateForm(body.values, defaultRules, { country: body.country });
  return { valid: false, errors: [{ message: 'Invalid' }] };
}) }));
afterEach(cleanup);
it('filters scenarios and validates each example', async () => {
  render(<Playground rules={defaultRules} notify={vi.fn()} refresh={vi.fn()}/>);
  expect(screen.getByRole('button', { name: /View all 9 scenarios/ })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Invalid', exact: true }));
  expect(screen.queryByRole('button', { name: /^Valid Input/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /View all 7 scenarios/ }));
  for (const [name, field, value] of [
    ['Invalid Email', 'Email', 'john.doe@@example.com'],
    ['Unusual Phone Format', 'Phone', '+44 20.7946.0958'],
    ['Postal Separator', 'Postal code', 'K1A-0B1'],
    ['Repeated Username Separator', 'Username', 'john..doe'],
    ['Numeric Full Name', 'Full name', '123456'],
    ['Incomplete Address', 'Address', '12/A'],
    ['Invalid Promo Symbol', 'Promo code', 'SAVE@20'],
  ]) {
    fireEvent.click(screen.getByRole('button', { name: new RegExp('^' + name) }));
    expect(screen.getByLabelText(new RegExp('^' + field, 'i')).value).toBe(value);
    expect(screen.getByLabelText('Postal country').value).toBe(name === 'Postal Separator' ? 'CA' : 'US');
    fireEvent.click(screen.getByRole('button', { name: 'Validate form' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/was rejected/));
  }
  fireEvent.click(screen.getByRole('button', { name: 'Valid', exact: true }));
  for (const name of ['Valid Input', 'International Name']) {
    fireEvent.click(screen.getByRole('button', { name: new RegExp('^' + name) }));
    fireEvent.click(screen.getByRole('button', { name: 'Validate form' }));
    await waitFor(() => expect(screen.getAllByText(/Accepted ·/)).toHaveLength(7));
  }
});
