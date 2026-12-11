const PREFIX = 'finxora_';

function getStorage() {
  if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  throw new Error('localStorage is not available in this environment.');
}

export function generateId(prefix = 'id') {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function get(key, fallback = null) {
  const raw = getStorage().getItem(`${PREFIX}${key}`);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function set(key, value) {
  const storage = getStorage();
  const now = new Date().toISOString();
  const payload = Array.isArray(value)
    ? value.map((item) =>
        item && typeof item === 'object'
          ? { createdAt: item.createdAt || now, ...item, updatedAt: item.updatedAt || now }
          : item
      )
    : value && typeof value === 'object'
      ? { createdAt: value.createdAt || now, ...value, updatedAt: now }
      : value;

  storage.setItem(`${PREFIX}${key}`, JSON.stringify(payload));
  return payload;
}

export function update(key, id, patch) {
  const list = get(key, []);
  if (!Array.isArray(list)) return null;

  const now = new Date().toISOString();
  let updatedItem = null;
  const next = list.map((item) => {
    if (item.id !== id) return item;
    updatedItem = { ...item, ...patch, updatedAt: now };
    return updatedItem;
  });

  if (updatedItem) {
    getStorage().setItem(`${PREFIX}${key}`, JSON.stringify(next));
  }
  return updatedItem;
}

export function remove(key, id) {
  if (id === undefined) {
    getStorage().removeItem(`${PREFIX}${key}`);
    return true;
  }
  const list = get(key, []);
  if (!Array.isArray(list)) return false;
  const next = list.filter((item) => item.id !== id);
  getStorage().setItem(`${PREFIX}${key}`, JSON.stringify(next));
  return next.length !== list.length;
}

export function clearAll() {
  const storage = getStorage();
  const keysToRemove = [];
  for (let i = 0; i < storage.length; i += 1) {
    const k = storage.key(i);
    if (k && k.startsWith(PREFIX)) {
      keysToRemove.push(k);
    }
  }
  keysToRemove.forEach((k) => storage.removeItem(k));
}
