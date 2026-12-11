import { beforeEach, describe, expect, it } from 'vitest';
import * as staffRoleService from '../admin/staffRoleService';
import * as authService from '../authService';
import * as leadService from '../crm/leadService';
import * as db from '../db';
import * as mockGateway from '../payments/mockGateway';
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

describe('Finxora M12 Part B2 – CRM & Lead Management', () => {
  beforeEach(async () => {
    globalThis.localStorage = createMemoryStorage();
    await resetDemoData();
  });

  it('detects duplicates by mobile, email, and normalized firm name, and supports merge vs create anyway', () => {
    authService.quickDemoLogin('usr_enreta_admin');

    // Match LD-1001 ("Bansal & Associates", "9810011001", "rakesh@bansalca.in") via normalized firm name
    const dupFirm = leadService.createLead({
      name: 'Other Person',
      firmName: 'Bansal & Co.',
      mobile: '9999900001',
      email: 'other@bansal.in',
    });
    expect(dupFirm.duplicateDetected).toBe(true);
    expect(dupFirm.existingLead.id).toBe('LD-1001');

    // Match via 10-digit mobile (+91 prefix)
    const dupMob = leadService.createLead({
      name: 'Other',
      firmName: 'Random Firm',
      mobile: '+91 9810011001',
      email: 'new@random.in',
    });
    expect(dupMob.duplicateDetected).toBe(true);
    expect(dupMob.existingLead.id).toBe('LD-1001');

    // Merge combines timeline
    const merged = leadService.createLead(
      { name: 'Rakesh', firmName: 'Bansal & Associates', mobile: '9810011001', email: 'rakesh@bansalca.in', source: 'WhatsApp' },
      { duplicateAction: 'merge' }
    );
    expect(merged.merged).toBe(true);
    expect(merged.lead.timeline.length).toBeGreaterThan(1);

    // Create anyway requires reason
    expect(() =>
      leadService.createLead(
        { name: 'Branch', firmName: 'Bansal & Associates', mobile: '9810011001', email: 'rakesh@bansalca.in' },
        { duplicateAction: 'create_anyway', overrideReason: '' }
      )
    ).toThrow(/reason/i);

    const forced = leadService.createLead(
      { name: 'Branch', firmName: 'Bansal & Associates', mobile: '9810011001', email: 'rakesh@bansalca.in' },
      { duplicateAction: 'create_anyway', overrideReason: 'Delhi Branch' }
    );
    expect(forced.lead.id).toBeTruthy();
  });

  it('assigns leads using ordered rules (round-robin, least-open, fallback to Sales Manager)', () => {
    authService.quickDemoLogin('usr_enreta_admin');
    db.set('crm_leads', []);
    db.set('crm_rr_cursors', {});

    leadService.saveLeadAssignmentRules([
      { id: 'lr1', name: 'RR Sales', source: '', region: '', planOfInterest: '', team: 'Sales', method: 'round_robin', enabled: true },
    ]);

    const l1 = leadService.createLead({ name: 'A', firmName: 'Firm A', mobile: '9000000001', email: 'a@a.in' }).lead;
    const l2 = leadService.createLead({ name: 'B', firmName: 'Firm B', mobile: '9000000002', email: 'b@b.in' }).lead;
    expect(l1.ownerId).not.toBe(l2.ownerId);

    // Fallback when no rule matches
    leadService.saveLeadAssignmentRules([
      { id: 'lr2', name: 'Only North', source: '', region: 'North', planOfInterest: '', team: 'Sales', method: 'round_robin', enabled: true },
    ]);
    const westLead = leadService.createLead({
      name: 'West',
      firmName: 'West Firm',
      mobile: '9000000003',
      email: 'w@w.in',
      state: 'Maharashtra',
    }).lead;
    expect(westLead.ownerId).toBeNull();
    expect(westLead.ownerName).toBe('Sales Manager Queue');
  });

  it('captures public demo leads with UTM params and creates Trial lead on Filer self-signup', () => {
    const pub = leadService.createLead(
      {
        name: 'CA Public',
        firmName: 'Public Tax Advisors',
        mobile: '9700000001',
        email: 'pub@tax.in',
        state: 'Karnataka',
        source: 'Demo request',
        utm: { utm_source: 'google', utm_campaign: 'itr26', utm_medium: 'cpc' },
      },
      { duplicateAction: 'merge', isPublic: true }
    );
    expect(pub.lead.region).toBe('South');
    expect(pub.lead.utm.utm_campaign).toBe('itr26');

    const otp = authService.startSignup({
      name: 'New Owner',
      firmName: 'Fresh CA Practice',
      mobile: '9700000002',
      email: 'fresh@ca.in',
      pan: 'ABCDE1234F',
      password: 'Password@123',
      consent: true,
    });
    const { session } = authService.verifySignupOtp(otp);

    const leads = db.get('crm_leads', []);
    const trialLead = leads.find((l) => l.email === 'fresh@ca.in');
    expect(trialLead).toBeTruthy();
    expect(trialLead.stage).toBe('Trial');
    expect(trialLead.wonTenantId).toBe(session.tenantId);
  });

  it('scopes Sales Executive to assigned leads while Sales Manager sees all', () => {
    authService.quickDemoLogin('usr_enreta_sales_exec');
    const execLeads = leadService.getLeads();
    expect(execLeads.length).toBeGreaterThan(0);
    expect(execLeads.every((l) => l.ownerId === 'usr_enreta_sales_exec')).toBe(true);

    authService.quickDemoLogin('usr_enreta_sales_mgr');
    const mgrLeads = leadService.getLeads();
    expect(mgrLeads.length).toBeGreaterThan(execLeads.length);
  });

  it('requires Sales Manager approval for discount above limit before conversion is allowed', () => {
    authService.quickDemoLogin('usr_enreta_sales_exec');
    const lead = leadService.createLead({
      name: 'CA Discount',
      firmName: 'Discount Tax Firm',
      mobile: '9888800001',
      email: 'disc@tax.in',
      state: 'Maharashtra',
    }).lead;

    leadService.updateLeadStage(lead.id, 'Negotiation');
    const offered = leadService.createLeadOffer(lead.id, {
      plan: 'Professional',
      discountPct: 25,
      notes: 'Multi-year commitment',
    });
    expect(offered.offer.status).toBe('Pending approval');

    // Blocked while pending approval
    expect(() =>
      leadService.convertLeadToCustomer(lead.id, {
        firmName: lead.firmName,
        ownerName: lead.name,
        email: lead.email,
        mobile: lead.mobile,
        plan: 'Professional',
      })
    ).toThrow(/pending approval/i);

    // Approve by Sales Manager / Super Admin
    authService.quickDemoLogin('usr_enreta_admin');
    staffRoleService.resolveApproval(offered.offer.approvalRequestId, 'Approve');

    const afterApprove = leadService.getLeadById(lead.id);
    expect(afterApprove.offer.status).toBe('Approved');
  });

  it('converts lead once into tenant, invited owner, subscription and invoice, and blocks second conversion', () => {
    authService.quickDemoLogin('usr_enreta_admin');
    const lead = leadService.createLead({
      name: 'CA Convert',
      firmName: 'Convert Advisory LLP',
      mobile: '9888800002',
      email: 'conv@advisory.in',
      state: 'Maharashtra',
    }).lead;

    leadService.updateLeadStage(lead.id, 'Negotiation');
    const res = leadService.convertLeadToCustomer(lead.id, {
      firmName: 'Convert Advisory LLP',
      ownerName: 'CA Convert',
      email: 'conv@advisory.in',
      mobile: '9888800002',
      state: 'Maharashtra',
      plan: 'Professional',
      offerPrice: 13500,
    });

    expect(res.lead.stage).toBe('Won');
    expect(res.lead.wonTenantId).toBe(res.tenant.id);
    expect(res.tenant.convertedFromLeadId).toBe(lead.id);
    expect(res.owner.status).toBe('Invited');
    expect(res.invoice.pricing.taxableValue).toBe(13500);

    // Second conversion attempt throws
    expect(() =>
      leadService.convertLeadToCustomer(lead.id, {
        firmName: 'Convert Advisory LLP',
        ownerName: 'CA Convert',
        email: 'conv@advisory.in',
        mobile: '9888800002',
      })
    ).toThrow(/already been converted/i);
  });

  it('moves a Trial lead to Won automatically on the tenant first successful payment', () => {
    const otp = authService.startSignup({
      name: 'Trial Owner',
      firmName: 'Trial To Won CA',
      mobile: '9888800003',
      email: 'trialwon@ca.in',
      pan: 'TRIAL1234A',
      password: 'Password@123',
      consent: true,
    });
    const { session } = authService.verifySignupOtp(otp);

    const beforeLead = db.get('crm_leads', []).find((l) => l.wonTenantId === session.tenantId);
    expect(beforeLead.stage).toBe('Trial');

    const order = mockGateway.createOrder({
      tenantId: session.tenantId,
      targetPlanName: 'Professional',
      actionType: 'upgrade',
      buyerDetails: { state: 'Maharashtra' },
    });
    mockGateway.handlePaymentWebhook({
      eventId: 'evt_trial_won_1',
      orderId: order.id,
      status: 'Success',
      method: 'UPI',
    });

    const afterLead = db.get('crm_leads', []).find((l) => l.wonTenantId === session.tenantId);
    expect(afterLead.stage).toBe('Won');
  });

  it('generates a valid .ics calendar invite containing VEVENT, DTSTART and DTEND', () => {
    authService.quickDemoLogin('usr_enreta_admin');
    const lead = leadService.createLead({
      name: 'CA Demo ICS',
      firmName: 'ICS Tax Firm',
      mobile: '9888800004',
      email: 'ics@tax.in',
    }).lead;

    const { ics } = leadService.scheduleLeadDemo(lead.id, {
      demoAt: '2026-12-15T11:00',
      durationMinutes: 45,
      meetingLink: 'https://meet.finxora.in/ics-test',
    });

    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('DTSTART;TZID=Asia/Kolkata:');
    expect(ics).toContain('DTEND;TZID=Asia/Kolkata:');
  });

  it('computes funnel stage-to-stage and overall conversion % accurately', () => {
    const sample = [
      { stage: 'New' },
      { stage: 'New' },
      { stage: 'New' },
      { stage: 'New' },
      { stage: 'Contacted' },
      { stage: 'Contacted' },
      { stage: 'Demo Scheduled' },
      { stage: 'Trial' },
      { stage: 'Negotiation' },
      { stage: 'Won' },
    ];
    const funnel = leadService.computeFunnelMetrics(sample);
    const byStage = Object.fromEntries(funnel.rows.map((r) => [r.stage, r]));
    expect(byStage.New.count).toBe(4);
    expect(byStage.Contacted.conversionPct).toBe(50); // 2 / 4
    expect(byStage['Demo Scheduled'].conversionPct).toBe(50); // 1 / 2
    expect(funnel.overallConversionPct).toBe(10); // 1 / 10
  });

  it('computes pro-rated targets vs actuals for days passed in the month', () => {
    authService.quickDemoLogin('usr_enreta_admin');
    leadService.saveMonthlyTargets('2026-11', {
      usr_enreta_sales_exec: { leadsContacted: 30, demosDone: 10, dealsWon: 5, revenueWon: 60000, dailyFollowUpTarget: 5 },
      usr_enreta_sales_exec2: { leadsContacted: 30, demosDone: 10, dealsWon: 5, revenueWon: 60000, dailyFollowUpTarget: 5 },
    });

    // Day 15 of 30-day November 2026 -> pro-rated = 50%
    const rep = leadService.getCrmReports({
      month: '2026-11',
      nowDate: new Date('2026-11-15T12:00:00Z'),
    });
    const row = rep.targetsVsActuals.find((r) => r.executiveId === 'usr_enreta_sales_exec');
    expect(row.proRated.leadsContacted).toBe(15);
    expect(row.proRated.revenueWon).toBe(30000);
  });

  it('returns only own leads in Sales Executive CRM report', () => {
    authService.quickDemoLogin('usr_enreta_sales_exec');
    const execReport = leadService.getCrmReports();
    const myLeadsCount = leadService.getLeads().length;
    expect(execReport.totalLeads).toBe(myLeadsCount);
    expect(execReport.byExecutive.length).toBe(1);
    expect(execReport.byExecutive[0].executiveId).toBe('usr_enreta_sales_exec');
  });

  it('allows Marketing role to open lead-source report but blocks leads list', () => {
    const marketing = db
      .get('users', [])
      .find((u) => u.portal === 'admin' && (u.adminRoles || []).includes('role_marketing'));
    expect(marketing).toBeTruthy();

    authService.quickDemoLogin(marketing.id);
    expect(() => leadService.getLeads()).toThrow(/Marketing/i);

    const srcReport = leadService.getMarketingSourceReport();
    expect(srcReport.bySource.length).toBeGreaterThan(0);

    const fullRep = leadService.getCrmReports();
    expect(fullRep.marketingOnly).toBe(true);
  });

  it('copies last month targets for all executives in one click', () => {
    authService.quickDemoLogin('usr_enreta_sales_mgr');
    leadService.saveMonthlyTargets('2026-10', {
      usr_enreta_sales_exec: { leadsContacted: 25, demosDone: 9, dealsWon: 4, revenueWon: 55000, dailyFollowUpTarget: 6 },
      usr_enreta_sales_exec2: { leadsContacted: 22, demosDone: 8, dealsWon: 3, revenueWon: 48000, dailyFollowUpTarget: 5 },
    });

    const copied = leadService.copyLastMonthTargets('2026-11');
    expect(copied.usr_enreta_sales_exec.leadsContacted).toBe(25);
    expect(copied.usr_enreta_sales_exec2.revenueWon).toBe(48000);
    expect(leadService.getMonthlyTargets('2026-11').usr_enreta_sales_exec.dealsWon).toBe(4);
  });
});
