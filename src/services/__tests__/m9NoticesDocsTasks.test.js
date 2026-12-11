import { beforeEach, describe, expect, it } from 'vitest';
import * as authService from '../authService';
import * as blobStore from '../blobStore';
import * as db from '../db';
import * as documentService from '../documentService';
import * as noticeService from '../noticeService';
import * as notificationService from '../notificationService';
import * as returnService from '../returnService';
import { resetDemoData } from '../seed';
import * as taskService from '../taskService';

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

describe('Finxora M9 Notices, Documents & Tasks', () => {
  beforeEach(() => {
    globalThis.localStorage = createMemoryStorage();
    blobStore.clearMemoryBlobs();
    resetDemoData();
  });

  it('defective return creates exactly one 139(9) notice without duplicates', () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const ret = returnService.getReturns()[0];
    const defectiveRet = {
      ...ret,
      status: 'Defective',
      processingOutcome: { outcome: 'Defective Return u/s 139(9)', defectReason: 'Mismatch in 26AS' },
    };

    const first = noticeService.ensureNoticeFromOutcome(defectiveRet);
    const second = noticeService.ensureNoticeFromOutcome(defectiveRet);

    expect(first).not.toBeNull();
    expect(first.section).toBe('139(9) Defective');
    expect(second).toBeNull();
  });

  it('Staff cannot see unassigned notices or tasks', () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const allNotices = noticeService.getNotices();
    const allTasks = taskService.getTasks();

    authService.quickDemoLogin('usr_sharma_staff');
    const staffNotices = noticeService.getNotices();
    const staffTasks = taskService.getTasks();

    expect(staffNotices.length).toBeLessThan(allNotices.length);
    expect(staffNotices.every((n) => n.assignedTo === 'usr_sharma_staff')).toBe(true);

    expect(staffTasks.length).toBeLessThan(allTasks.length);
    expect(staffTasks.every((t) => t.assignedTo === 'usr_sharma_staff')).toBe(true);
  });

  it('upload rejects wrong file type and >5 MB files', async () => {
    authService.quickDemoLogin('usr_sharma_owner');

    await expect(
      documentService.uploadDocument({
        file: { name: 'malware.exe', type: 'application/x-msdownload', size: 1024 },
        ay: 'AY 2025-26',
        category: 'Other',
      })
    ).rejects.toThrow(/Unsupported file type/);

    await expect(
      documentService.uploadDocument({
        file: { name: 'huge.pdf', type: 'application/pdf', size: 6 * 1024 * 1024 },
        ay: 'AY 2025-26',
        category: 'Form 16',
      })
    ).rejects.toThrow(/exceeds max size/);
  });

  it('storage limit blocks upload and deleting a document removes its blob', async () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const baseline = documentService.getStorageUsage().usedBytes;
    db.update('tenants', 'tenant_sharma', { storageLimitBytes: baseline + 1500 });

    const doc = await documentService.uploadDocument({
      file: { name: 'form16.pdf', type: 'application/pdf', size: 1000 },
      ay: 'AY 2025-26',
      category: 'Form 16',
    });

    expect(await blobStore.getBlob(doc.blobKey)).not.toBeNull();

    // Second upload exceeds 1500 byte limit
    await expect(
      documentService.uploadDocument({
        file: { name: 'bank.pdf', type: 'application/pdf', size: 800 },
        ay: 'AY 2025-26',
        category: 'Bank statements',
      })
    ).rejects.toThrow(/storage limit reached/i);

    await documentService.deleteDocument(doc.id);
    expect(await blobStore.getBlob(doc.blobKey)).toBeNull();
  });

  it('overdue notice notification is not duplicated across reminder runs', () => {
    authService.quickDemoLogin('usr_sharma_owner');
    const now = new Date();
    notificationService.runReminderJob(now);
    const overdueFirst = notificationService.list().filter((n) => n.title.startsWith('Overdue Notice:'));
    expect(overdueFirst.length).toBeGreaterThan(0);

    notificationService.runReminderJob(now);
    const overdueSecond = notificationService.list().filter((n) => n.title.startsWith('Overdue Notice:'));
    expect(overdueSecond.length).toBe(overdueFirst.length);
  });
});
