import { beforeEach, describe, expect, it } from 'vitest';
import * as authService from '../authService';
import * as clientService from '../clientService';
import * as db from '../db';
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

describe('Finxora M4 Client Master', () => {
  beforeEach(() => {
    globalThis.localStorage = createMemoryStorage();
    resetDemoData();
  });

  it('enforces PAN 4th-character rule matching entity status', () => {
    expect(clientService.validatePanForStatus('ABCPC1234K', 'Individual')).toBe('');
    expect(clientService.validatePanForStatus('ABCCC1234K', 'Company')).toBe('');
    expect(clientService.validatePanForStatus('ABCCC1234K', 'Individual')).toMatch(
      /4th character of PAN/
    );
    expect(clientService.validatePanForStatus('ABCPC1234K', 'Company')).toMatch(
      /4th character of PAN/
    );
  });

  it('blocks duplicate PAN within same tenant but allows same PAN across different tenants', async () => {
    authService.quickDemoLogin('usr_sharma_owner');
    await clientService.createClient({
      name: 'Unique Sharma Client',
      pan: 'ZZZPA9999K',
      status: 'Individual',
      mobile: '9820099999',
    });

    // Duplicate in same tenant fails
    await expect(
      clientService.createClient({
        name: 'Duplicate In Sharma',
        pan: 'ZZZPA9999K',
        status: 'Individual',
      })
    ).rejects.toThrow(/already exists in your firm/);

    // Same PAN in Tenant B (Mehta Tax Consultants) succeeds
    authService.quickDemoLogin('usr_mehta_owner');
    const crossTenantClient = await clientService.createClient({
      name: 'Same PAN In Mehta',
      pan: 'ZZZPA9999K',
      status: 'Individual',
    });
    expect(crossTenantClient.pan).toBe('ZZZPA9999K');
    expect(crossTenantClient.tenantId).toBe('tenant_mehta');
  });

  it('enforces plan client limit', async () => {
    authService.quickDemoLogin('usr_sharma_owner');
    // Temporarily set tenant_sharma clientLimit to current count (18) to test boundary
    const tenants = db.get('tenants', []);
    const sharma = tenants.find((t) => t.id === 'tenant_sharma');
    db.update('tenants', sharma.id, { clientLimit: 18 });

    await expect(
      clientService.createClient({
        name: 'Over Limit Client',
        pan: 'XYWPA1234Z',
        status: 'Individual',
      })
    ).rejects.toThrow(/client limit reached/i);
  });

  it('prevents Staff from revealing portal credentials while allowing Owner', async () => {
    authService.quickDemoLogin('usr_sharma_staff');
    const staffClients = clientService.getClients();
    const target = staffClients[0];

    await expect(clientService.revealPortalPassword(target.id)).rejects.toThrow(
      /do not have permission/i
    );

    authService.quickDemoLogin('usr_sharma_owner');
    const plain = await clientService.revealPortalPassword(target.id);
    expect(plain).toBeTruthy();
  });
});
