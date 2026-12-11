import { beforeEach, describe, expect, it } from 'vitest';
import * as clock from '../../utils/clock';
import * as authService from '../authService';
import * as db from '../db';
import { resetDemoData } from '../seed';
import * as ticketService from '../support/ticketService';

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

describe('Finxora M12 Part B1 – Customer Support & Helpdesk', () => {
  beforeEach(async () => {
    globalThis.localStorage = createMemoryStorage();
    await resetDemoData();
    clock.resetClock();
  });

  it('assigns tickets using round-robin and least-open methods', async () => {
    authService.quickDemoLogin('usr_enreta_admin');
    db.set('support_tickets', []);
    db.set('support_rr_cursors', {});

    // Round-robin on L1 (2 active agents: Divya and Arjun)
    ticketService.saveAssignmentRules([
      { id: 'r1', name: 'RR L1', category: '', priority: '', plan: '', team: 'L1', method: 'round_robin', enabled: true },
    ]);

    authService.quickDemoLogin('usr_sharma_owner');
    const t1 = await ticketService.createTicket({ subject: 'RR 1', description: 'desc', category: 'Other', priority: 'Medium' });
    const t2 = await ticketService.createTicket({ subject: 'RR 2', description: 'desc', category: 'Other', priority: 'Medium' });
    expect(t1.assignedTo).not.toBe(t2.assignedTo);

    // Least-open: give agent1 one extra open ticket -> next goes to agent2
    authService.quickDemoLogin('usr_enreta_admin');
    ticketService.saveAssignmentRules([
      { id: 'r2', name: 'Least Open L1', category: '', priority: '', plan: '', team: 'L1', method: 'least_open', enabled: true },
    ]);
    await ticketService.createTicket({ tenantId: 'tenant_sharma', subject: 'Open for agent 1', description: 'd', source: 'Staff' });
    // Now make sure one agent has fewer open tickets
    const tickets = db.get('support_tickets', []);
    const leastAgent = 'usr_enreta_support_agent2';
    tickets.forEach((t) => {
      if (t.assignedTo === leastAgent) {
        t.status = 'Resolved';
      }
    });
    db.set('support_tickets', tickets);

    const tLeast = await ticketService.createTicket({ tenantId: 'tenant_sharma', subject: 'Goes to least open', description: 'd', source: 'Staff' });
    expect(tLeast.assignedTo).toBe(leastAgent);
  });

  it('respects rule order and falls back to Support Manager unassigned queue', async () => {
    authService.quickDemoLogin('usr_enreta_admin');
    ticketService.saveAssignmentRules([
      { id: 'r_first', name: 'Billing First', category: 'Billing & subscription', priority: '', plan: '', team: 'Billing', method: 'round_robin', enabled: true },
      { id: 'r_second', name: 'All to L1', category: '', priority: '', plan: '', team: 'L1', method: 'round_robin', enabled: true },
    ]);

    authService.quickDemoLogin('usr_sharma_owner');
    const billingTkt = await ticketService.createTicket({
      subject: 'Invoice issue',
      description: 'GSTIN missing',
      category: 'Billing & subscription',
      priority: 'Medium',
    });
    expect(billingTkt.team).toBe('Billing');
    expect(billingTkt.assignedTo).toBe('usr_enreta_finance');

    // No matching rule -> unassigned (Manager queue)
    authService.quickDemoLogin('usr_enreta_admin');
    ticketService.saveAssignmentRules([
      { id: 'r_only_urgent', name: 'Only Urgent', category: '', priority: 'Urgent', plan: '', team: 'L1', method: 'round_robin', enabled: true },
    ]);
    const fallbackTkt = await ticketService.createTicket({
      tenantId: 'tenant_sharma',
      subject: 'Low prio',
      description: 'desc',
      priority: 'Low',
      source: 'Staff',
    });
    expect(fallbackTkt.assignedTo).toBeNull();
    expect(fallbackTkt.status).toBe('New');
  });

  it('pauses SLA timer while in Waiting for Customer', async () => {
    authService.quickDemoLogin('usr_enreta_admin');
    db.set('support_tickets', []);

    const t = await ticketService.createTicket({
      tenantId: 'tenant_sharma',
      subject: 'SLA Pause Test',
      description: 'desc',
      priority: 'Urgent', // 1h FR, 4h Resolution
      source: 'Staff',
    });

    ticketService.updateTicketMeta(t.id, { status: 'Waiting for Customer' });
    clock.advanceClockHours(3); // 3 hours pass while waiting

    const fetched = ticketService.getAdminTicketById(t.id);
    expect(fetched.sla.paused).toBe(true);
    expect(fetched.sla.firstResponse.pct).toBe(0);
    expect(fetched.sla.resolution.pct).toBe(0);
  });

  it('sends deduped at-risk notification at 80% and auto-escalates on breach via demo clock', async () => {
    authService.quickDemoLogin('usr_enreta_admin');
    db.set('support_tickets', []);
    db.set('notifications', []);

    const t = await ticketService.createTicket({
      tenantId: 'tenant_sharma',
      subject: 'Urgent ERI Down',
      description: 'Cannot file',
      priority: 'Urgent', // 1h First Response
      source: 'Staff',
    });

    // Advance 50 minutes -> 83% of 1h FR target
    clock.advanceClockHours(50 / 60);
    ticketService.evaluateTicketSlasAndAutoClose();
    ticketService.evaluateTicketSlasAndAutoClose(); // second run must not duplicate

    const atRiskNotifs = db
      .get('notifications', [])
      .filter((n) => n.dedupeKey === `sla_atrisk_${t.id}_firstResponse`);
    expect(atRiskNotifs.length).toBe(1);

    // Advance another 20 minutes -> 70 mins (> 1h) -> Breached -> Escalated
    clock.advanceClockHours(20 / 60);
    ticketService.evaluateTicketSlasAndAutoClose();
    const afterBreach = db.get('support_tickets', []).find((x) => x.id === t.id);
    expect(afterBreach.status).toBe('Escalated');
  });

  it('prevents Filer users from seeing internal notes', async () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const t = await ticketService.createTicket({
      subject: 'Secret note test',
      description: 'Public question',
    });

    authService.quickDemoLogin('usr_enreta_admin');
    await ticketService.addAdminReply(t.id, { body: 'Internal agent debug note', internal: true });
    await ticketService.addAdminReply(t.id, { body: 'Public agent response', internal: false });

    authService.quickDemoLogin('usr_sharma_owner');
    const filerView = ticketService.getFilerTicketById(t.id);
    expect(filerView.messages.some((m) => m.body.includes('Internal agent debug note'))).toBe(false);
    expect(filerView.messages.some((m) => m.body.includes('Public agent response'))).toBe(true);
  });

  it('allows reopening Resolved ticket within 7 days and auto-closes after 7 days', async () => {
    authService.quickDemoLogin('usr_enreta_admin');
    db.set('support_tickets', []);
    const t = await ticketService.createTicket({
      tenantId: 'tenant_sharma',
      subject: 'Reopen window test',
      description: 'desc',
      source: 'Staff',
    });
    ticketService.updateTicketMeta(t.id, { status: 'Resolved' });

    // Within 3 days -> Filer can reopen
    clock.advanceClockDays(3);
    authService.quickDemoLogin('usr_sharma_owner');
    const reopened = ticketService.reopenFilerTicket(t.id, 'Still broken');
    expect(reopened.status).toBe('In Progress');

    // Resolve again and advance 8 days -> auto-closed, reopen blocked
    authService.quickDemoLogin('usr_enreta_admin');
    ticketService.updateTicketMeta(t.id, { status: 'Resolved' });
    clock.advanceClockDays(8);

    authService.quickDemoLogin('usr_sharma_owner');
    const after8Days = ticketService.getFilerTicketById(t.id);
    expect(after8Days.status).toBe('Closed');
    expect(() => ticketService.reopenFilerTicket(t.id)).toThrow();
  });

  it('closes duplicate ticket with a link when merged', async () => {
    authService.quickDemoLogin('usr_enreta_admin');
    const t1 = await ticketService.createTicket({ tenantId: 'tenant_sharma', subject: 'Main', description: 'd', source: 'Staff' });
    const t2 = await ticketService.createTicket({ tenantId: 'tenant_sharma', subject: 'Duplicate', description: 'd', source: 'Staff' });

    const { source } = ticketService.mergeTickets(t2.id, t1.id);
    expect(source.status).toBe('Closed');
    expect(source.mergedIntoId).toBe(t1.id);
  });

  it('scopes Support Agent to only tickets assigned to them', () => {
    authService.quickDemoLogin('usr_enreta_support_agent');
    const agentTickets = ticketService.getAdminTickets({ view: 'all' });
    expect(agentTickets.length).toBeGreaterThan(0);
    expect(agentTickets.every((t) => t.assignedTo === 'usr_enreta_support_agent')).toBe(true);
  });
});
