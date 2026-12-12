// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Sidebar } from './sidebar';

vi.mock('next/navigation', () => ({ usePathname: () => '/admin/audit' }));

afterEach(cleanup);

describe('Sidebar', () => {
  it('marks the current page and hides the admin section from users', () => {
    render(<Sidebar role="USER" variant="drawer" />);
    const nav = screen.getByRole('navigation', { name: 'Main' });
    expect(within(nav).queryByRole('link', { name: 'Moderation' })).toBeNull();
    expect(within(nav).queryByRole('link', { name: 'Audit logs' })).toBeNull();
  });

  it('shows the admin links for admins and sets aria-current', () => {
    render(<Sidebar role="ADMIN" variant="drawer" />);
    const current = screen.getByRole('link', { name: 'Audit logs' });
    expect(current.getAttribute('aria-current')).toBe('page');
    expect(
      screen.getByRole('link', { name: /^Overview$/ }).getAttribute('aria-current'),
    ).toBeNull();
  });
});
