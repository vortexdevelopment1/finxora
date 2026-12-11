// @vitest-environment jsdom
import { render, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ErrorBoundary from '../../components/common/ErrorBoundary';
import { AppProvider } from '../../contexts/AppContext';
import { AuthProvider } from '../../contexts/AuthContext';
import { ToastProvider } from '../../contexts/ToastContext';
import * as authService from '../../services/authService';
import * as db from '../../services/db';
import { resetDemoData } from '../../services/seed';
import { routesConfig } from '../router';

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function renderRoute(route) {
  const memRouter = createMemoryRouter(routesConfig, { initialEntries: [route] });
  return render(
    <ErrorBoundary>
      <AppProvider>
        <ToastProvider>
          <AuthProvider>
            <RouterProvider router={memRouter} />
          </AuthProvider>
        </ToastProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}

describe('Finxora Route Smoke Tests across all roles', () => {
  let errorSpy;

  beforeEach(async () => {
    globalThis.ResizeObserver = ResizeObserverMock;
    if (!window.matchMedia) {
      window.matchMedia = () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      });
    }
    localStorage.clear();
    await resetDemoData();
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    errorSpy?.mockRestore();
  });

  const roleRoutes = [
    {
      role: 'Owner',
      userId: 'usr_sharma_owner',
      routes: ['/filer/dashboard', '/filer/clients', '/filer/returns', '/filer/notices', '/filer/documents', '/filer/tasks', '/filer/reports', '/filer/billing', '/filer/settings/team', '/filer/help', '/filer/support'],
    },
    {
      role: 'Reviewer',
      userId: 'usr_sharma_reviewer',
      routes: ['/filer/dashboard', '/filer/clients', '/filer/returns', '/filer/notices', '/filer/tasks', '/filer/support'],
    },
    {
      role: 'Staff',
      userId: 'usr_sharma_staff',
      routes: ['/filer/dashboard', '/filer/clients', '/filer/returns', '/filer/tasks', '/filer/help'],
    },
    {
      role: 'Super Admin',
      userId: 'usr_enreta_admin',
      routes: ['/admin/dashboard', '/admin/filers', '/admin/plans', '/admin/subscriptions', '/admin/staff', '/admin/roles-permissions', '/admin/approvals', '/admin/templates', '/admin/announcements', '/admin/tax-configuration', '/admin/audit-logs', '/admin/settings', '/admin/tickets', '/admin/tickets/settings', '/admin/tickets/reports', '/admin/leads', '/admin/leads/settings', '/admin/leads/targets', '/admin/leads/reports'],
    },
    {
      role: 'Support Agent',
      userId: 'usr_enreta_support_agent',
      routes: ['/admin/dashboard', '/admin/tickets'],
    },
    {
      role: 'Sales Executive',
      userId: 'usr_enreta_sales_exec',
      routes: ['/admin/dashboard', '/admin/leads', '/admin/leads/reports'],
    },
  ];

  it.each(roleRoutes)('renders all accessible routes for $role without throwing or console.error', async ({ userId, routes }) => {
    authService.quickDemoLogin(userId);

    for (const r of routes) {
      const { unmount } = renderRoute(r);
      await waitFor(() => {
        expect(document.body.textContent.length).toBeGreaterThan(0);
      });
      unmount();
    }

    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('renders lead-source report for Marketing role without throwing or console.error', async () => {
    const marketing = db
      .get('users', [])
      .find((u) => u.portal === 'admin' && (u.adminRoles || []).includes('role_marketing'));
    expect(marketing).toBeTruthy();
    authService.quickDemoLogin(marketing.id);

    const { unmount } = renderRoute('/admin/leads/reports');
    await waitFor(() => {
      expect(document.body.textContent).toContain('Marketing Lead-Source');
    });
    unmount();
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
