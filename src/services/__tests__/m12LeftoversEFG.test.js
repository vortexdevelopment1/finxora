import { beforeEach, describe, expect, it } from 'vitest';
import { getConfiguredSessionTimeouts } from '../../contexts/AuthContext';
import * as adminFilerService from '../admin/adminFilerService';
import * as adminTemplateService from '../admin/adminTemplateService';
import * as platformSettingsService from '../admin/platformSettingsService';
import * as taxConfigService from '../admin/taxConfigService';
import * as auditService from '../auditService';
import * as authService from '../authService';
import * as billingService from '../billingService';
import * as db from '../db';
import * as documentService from '../documentService';
import * as returnService from '../returnService';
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

describe('Finxora M12 Part A – Leftovers (C/D) & Sections E, F, G', () => {
  beforeEach(async () => {
    globalThis.localStorage = createMemoryStorage();
    await resetDemoData();
  });

  it('support access never returns decrypted or encrypted portal passwords', () => {
    authService.quickDemoLogin('usr_enreta_admin');
    // Disable requireApproval for quick grant test, or approve directly
    platformSettingsService.updatePlatformSettings({ requireApproval: false });
    adminFilerService.requestSupportClientAccess('tenant_sharma', 'Troubleshooting');

    const clients = adminFilerService.getTenantClientsForSupport('tenant_sharma');
    expect(clients.length).toBeGreaterThan(0);
    for (const c of clients) {
      expect(c.portalPassword).toBeUndefined();
      expect(c.portalPasswordEnc).toBeUndefined();
    }
  });

  it('closed account allows Owner read-only export within 30 days and blocks login after 30 days', async () => {
    authService.quickDemoLogin('usr_enreta_admin');
    adminFilerService.closeTenantAccount('tenant_sharma', 'Firm closing practice');

    const sharmaUsers = db.get('users', []).filter((u) => u.tenantId === 'tenant_sharma');
    const owner = sharmaUsers.find((u) => u.role === 'Owner');
    const nonOwner = sharmaUsers.find((u) => u.role !== 'Owner');

    // Within 30 days: Owner can log in, writes are blocked, export ZIP works
    const loginRes = authService.login({
      identifier: owner.email,
      password: 'Demo@123',
      portal: 'filer',
    });
    expect(loginRes.requires2FA).toBe(true);
    expect(loginRes.role).toBe('Owner');
    authService.quickDemoLogin(owner.id);

    expect(() => billingService.assertWritable()).toThrow(/closed/i);
    const exported = await billingService.exportAllTenantDataZip();
    expect(exported.blob).toBeTruthy();
    expect(exported.counts.clients).toBeGreaterThan(0);

    // Non-owner blocked immediately
    expect(() =>
      authService.login({
        identifier: nonOwner.email,
        password: 'Demo@123',
        portal: 'filer',
      })
    ).toThrow(/Owner/i);

    // Simulate 31 days passed -> Owner login also blocked
    const expiredDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    db.update('tenants', 'tenant_sharma', { exportExpiresAt: expiredDate });
    expect(() =>
      authService.login({
        identifier: owner.email,
        password: 'Demo@123',
        portal: 'filer',
      })
    ).toThrow(/expired/i);
  });

  it('supports template version restore and flags unknown variables in preview', () => {
    authService.quickDemoLogin('usr_enreta_admin');
    const preview = adminTemplateService.previewTemplate({
      subject: 'Hello {{clientName}}',
      body: 'Ack {{ackNo}} with {{mysteryVar}}',
    });
    expect(preview.unknownVariables).toEqual(['mysteryVar']);

    const v2 = adminTemplateService.updateTemplate('return_filed', {
      channel: 'Email',
      subject: 'Custom v2 Subject {{ay}}',
      body: 'Custom v2 Body {{clientName}}',
      note: 'v2 test',
    });
    expect(v2.currentVersion).toBe(2);

    const restored = adminTemplateService.restoreTemplateVersion('return_filed', 1);
    expect(restored.currentVersion).toBe(1);
    expect(restored.subject).toContain('ITR Filed');
  });

  it('shows announcements only to matching audience and date range', () => {
    authService.quickDemoLogin('usr_enreta_admin');
    adminTemplateService.createAnnouncement({
      title: 'Enterprise Promo',
      message: 'Only for Enterprise',
      audienceType: 'plan',
      audiencePlans: ['Enterprise'],
      startDate: '2026-01-01',
      endDate: '2027-12-31',
    });
    adminTemplateService.createAnnouncement({
      title: 'Sharma Notice',
      message: 'Only for Sharma',
      audienceType: 'tenants',
      audienceTenantIds: ['tenant_sharma'],
      startDate: '2026-01-01',
      endDate: '2027-12-31',
    });
    adminTemplateService.createAnnouncement({
      title: 'Expired Notice',
      message: 'Old',
      audienceType: 'all',
      startDate: '2020-01-01',
      endDate: '2020-12-31',
    });

    const sharma = db.get('tenants', []).find((t) => t.id === 'tenant_sharma'); // Professional
    const mehta = db.get('tenants', []).find((t) => t.id === 'tenant_mehta'); // Professional

    const now = new Date('2026-06-15T10:00:00Z');
    const sharmaVisible = adminTemplateService.getActiveAnnouncementsForFiler(
      sharma,
      'usr_sharma_owner',
      now
    );
    const mehtaVisible = adminTemplateService.getActiveAnnouncementsForFiler(
      mehta,
      'usr_mehta_owner',
      now
    );

    expect(sharmaVisible.map((a) => a.title)).toEqual(['Sharma Notice']);
    expect(mehtaVisible).toEqual([]);
  });

  it('changing session timeout and upload limit in platform settings changes Filer behaviour', () => {
    authService.quickDemoLogin('usr_enreta_admin');
    platformSettingsService.updatePlatformSettings({
      sessionTimeoutMinutes: 15,
      maxUploadSizeMb: 2,
    });

    const timeouts = getConfiguredSessionTimeouts();
    expect(timeouts.timeoutMins).toBe(15);
    expect(timeouts.logoutMs).toBe(15 * 60 * 1000);

    const file3Mb = { name: 'big.pdf', type: 'application/pdf', size: 3 * 1024 * 1024 };
    const err = documentService.validateDocumentFile(file3Mb);
    expect(err).toContain('2 MB');
  });

  it('hides disabled AY from Start Return options while keeping existing returns viewable', () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const existingReturns = returnService.getReturns({ ay: 'AY 2025-26' });
    expect(existingReturns.length).toBeGreaterThan(0);
    const sampleReturnId = existingReturns[0].id;

    authService.quickDemoLogin('usr_enreta_admin');
    taxConfigService.toggleYearFilingEnabled('AY 2025-26');
    expect(taxConfigService.getEnabledAssessmentYears()).not.toContain('AY 2025-26');

    authService.quickDemoLogin('usr_sharma_owner');
    const client = db.get('clients', []).find((c) => c.tenantId === 'tenant_sharma');
    expect(() =>
      returnService.createReturn({
        clientId: client.id,
        ay: 'AY 2025-26',
        returnType: 'Revised',
        itrForm: 'ITR-1',
      })
    ).toThrow(/disabled/i);

    // Existing return remains viewable
    expect(returnService.getReturnById(sampleReturnId)).toBeTruthy();
  });

  it('auditService has no update/delete methods and Filer Owner cannot read other tenant or platform logs', () => {
    expect(auditService.update).toBeUndefined();
    expect(auditService.remove).toBeUndefined();
    expect(auditService.deleteLog).toBeUndefined();

    // Admin platform-level log
    authService.quickDemoLogin('usr_enreta_admin');
    auditService.log('platform_action', 'Admin action', null, { entity: 'Settings' });

    // Tenant B log
    authService.quickDemoLogin('usr_mehta_owner');
    auditService.log('mehta_action', 'Mehta secret action');

    // Tenant A Owner checks logs
    authService.quickDemoLogin('usr_sharma_owner');
    const sharmaLogs = auditService.getAuditLogs();
    expect(sharmaLogs.some((l) => l.tenantId !== 'tenant_sharma')).toBe(false);
    expect(sharmaLogs.some((l) => l.action === 'platform_action')).toBe(false);
    expect(sharmaLogs.some((l) => l.action === 'mehta_action')).toBe(false);

    expect(() => auditService.getPlatformAuditLogs()).toThrow(/Access denied/i);
  });
});
