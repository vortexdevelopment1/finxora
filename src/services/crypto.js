// Demo-only symmetric key for Web Crypto AES-GCM encryption of portal passwords.
const DEMO_KEY_MATERIAL = new Uint8Array([
  0x46, 0x69, 0x6e, 0x78, 0x6f, 0x72, 0x61, 0x4c,
  0x65, 0x64, 0x67, 0x65, 0x72, 0x4b, 0x65, 0x79,
  0x32, 0x30, 0x32, 0x36, 0x44, 0x65, 0x6d, 0x6f,
  0x41, 0x45, 0x53, 0x47, 0x43, 0x4d, 0x30, 0x31,
]);

let cachedKeyPromise = null;

function getSubtle() {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    return globalThis.crypto.subtle;
  }
  return null;
}

async function getAesKey() {
  const subtle = getSubtle();
  if (!subtle) return null;
  if (!cachedKeyPromise) {
    cachedKeyPromise = subtle.importKey(
      'raw',
      DEMO_KEY_MATERIAL,
      { name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    );
  }
  return cachedKeyPromise;
}

function toBase64(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(str) {
  const binary = atob(str);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function encryptSecret(plainText) {
  if (!plainText) return '';
  const subtle = getSubtle();
  const key = await getAesKey();
  if (!subtle || !key) {
    return `enc_fallback:${btoa(unescape(encodeURIComponent(plainText)))}`;
  }

  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plainText);
  const cipherBuffer = await subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  const combined = new Uint8Array(iv.length + cipherBuffer.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipherBuffer), iv.length);
  return `aesgcm:${toBase64(combined)}`;
}

export async function decryptSecret(cipherText) {
  if (!cipherText) return '';
  if (cipherText.startsWith('enc_fallback:')) {
    return decodeURIComponent(escape(atob(cipherText.slice('enc_fallback:'.length))));
  }
  if (!cipherText.startsWith('aesgcm:')) {
    return cipherText;
  }

  const subtle = getSubtle();
  const key = await getAesKey();
  if (!subtle || !key) return '';

  const combined = fromBase64(cipherText.slice('aesgcm:'.length));
  const iv = combined.slice(0, 12);
  const data = combined.slice(12);
  const plainBuffer = await subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
  return new TextDecoder().decode(plainBuffer);
}

export function maskSecret(value) {
  if (!value) return 'Not set';
  return '••••••••••••';
}
