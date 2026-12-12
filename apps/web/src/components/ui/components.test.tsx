// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Banner } from './banner';
import { BarList } from './bar-list';
import { Button } from './button';
import { Field } from './field';
import { Input } from './input';
import { KpiCard } from './kpi-card';
import { Segmented } from './segmented';

afterEach(cleanup);

describe('Button', () => {
  it('defaults to type="button" so it never submits a form by accident', () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('type', 'button');
  });
});

describe('Field', () => {
  it('links label, hint and error to the control', () => {
    render(
      <Field label="Phone number" hint="Ghana numbers only." error="Too short.">
        <Input />
      </Field>,
    );
    const input = screen.getByLabelText('Phone number');
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const described = (input.getAttribute('aria-describedby') ?? '').split(' ');
    const texts = described.map((id) => document.getElementById(id)?.textContent);
    expect(texts).toEqual(['Too short.', 'Ghana numbers only.']);
  });
});

describe('Banner', () => {
  it('announces errors as alerts', () => {
    render(<Banner tone="error" title="Couldn't load" />);
    expect(screen.getByRole('alert').textContent).toContain("Couldn't load");
  });
});

describe('KpiCard', () => {
  it('shows the full label and a DEMO tag for synthetic values', () => {
    render(<KpiCard label="Saved history items" value="12" demo />);
    expect(screen.getByText('Saved history items')).toBeTruthy();
    expect(screen.getByText('Demo')).toBeTruthy();
  });
});

describe('BarList', () => {
  it('renders words instead of counts when given', () => {
    render(
      <BarList
        label="Categories"
        items={[{ key: 'a', label: 'Impersonation', value: 2, display: 'Some' }]}
      />,
    );
    const list = screen.getByRole('list', { name: 'Categories' });
    expect(list.textContent).toContain('Some');
    expect(list.textContent).not.toContain('2');
  });
});

describe('Segmented', () => {
  it('is a labelled radio group that reports the chosen value', async () => {
    const onChange = vi.fn();
    render(
      <Segmented
        label="Period"
        value="7"
        onValueChange={onChange}
        options={[
          { value: '7', label: '7 days' },
          { value: '30', label: '30 days' },
        ]}
      />,
    );
    expect(screen.getByRole('radiogroup', { name: 'Period' })).toBeTruthy();
    expect(screen.getByRole<HTMLInputElement>('radio', { name: '7 days' }).checked).toBe(true);
    await userEvent.click(screen.getByText('30 days'));
    expect(onChange).toHaveBeenCalledWith('30');
  });
});
