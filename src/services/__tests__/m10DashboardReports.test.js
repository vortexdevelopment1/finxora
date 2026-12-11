import { beforeEach, describe, expect, it } from 'vitest';
import * as authService from '../authService';
import * as dashboardService from '../dashboardService';
import * as messagingService from '../messagingService';
import * as notificationService from '../notificationService';
import * as reportService from '../reportService';
import { resetDemoData } from '../seed';

function createMemoryStorage() {
  const store = new Map();
  return {
    get length() {
      return store.size;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
    removeItem(key) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

describe('Finxora M10 Dashboard, Notifications, Messaging & Reports', () => {
  beforeEach(() => {
    globalThis.localStorage = createMemoryStorage();
    resetDemoData();
  });

  it('scopes dashboard counts to tenant and restricts Staff to own work', () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const ownerDash = dashboardService.getDashboardData('AY 2025-26');
    expect(ownerDash.isMyWork).toBe(false);
    expect(ownerDash.counts.totalClients).toBe(18);

    authService.quickDemoLogin('usr_sharma_staff');
    const staffDash = dashboardService.getDashboardData('AY 2025-26');
    expect(staffDash.isMyWork).toBe(true);
    expect(staffDash.counts.totalClients).toBeLessThan(18);
  });

  it('reminder job does not create duplicate notifications on repeated runs', () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const fixedNow = new Date('2026-12-10T10:00:00Z');

    const firstRun = notificationService.runReminderJob(fixedNow);
    const countAfterFirst = notificationService.list().length;
    expect(firstRun.length).toBeGreaterThan(0);

    const secondRun = notificationService.runReminderJob(fixedNow);
    expect(secondRun.length).toBe(0);
    expect(notificationService.list().length).toBe(countAfterFirst);
  });

  it('template rendering replaces variables and escapes HTML', () => {
    const out = messagingService.renderTemplate(
      'Hello {{clientName}}, Ack: {{ackNo}}',
      { clientName: '<script>alert(1)</script>', ackNo: '123456789012345' }
    );
    expect(out).not.toContain('<script>');
    expect(out).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(out).toContain('123456789012345');
  });

  it('disabled notification preference blocks that messaging channel', () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const prefs = notificationService.getPreferences();
    prefs.return_filed.whatsapp = false;
    notificationService.savePreferences(prefs);

    const blocked = messagingService.sendMessage({
      channel: 'WhatsApp',
      recipient: '9820010001',
      templateId: 'return_filed',
      eventKey: 'return_filed',
      variables: { clientName: 'Ramesh', ay: 'AY 2025-26', ackNo: '111', firmName: 'Sharma' },
    });
    expect(blocked).toBeNull();

    const allowed = messagingService.sendMessage({
      channel: 'Email',
      recipient: 'ramesh@example.in',
      templateId: 'return_filed',
      eventKey: 'return_filed',
      variables: { clientName: 'Ramesh', ay: 'AY 2025-26', ackNo: '111', firmName: 'Sharma' },
    });
    expect(allowed).not.toBeNull();
  });

  it('report export row count equals filtered rows', () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const report = reportService.getYearWiseFilingReport({ ay: 'AY 2025-26', status: 'Draft' });
    const cols = [
      { key: 'client', label: 'Client' },
      { key: 'pan', label: 'PAN' },
      { key: 'status', label: 'Status' },
    ];
    const exported = reportService.buildExportData(cols, report.rows);
    expect(exported.length).toBe(report.rows.length);
  });
});
