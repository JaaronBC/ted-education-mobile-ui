import * as SecureStore from 'expo-secure-store';

// SecureStore values are small on some iOS versions. Use ASCII chunks and two
// generations: publish the new pointer only after every chunk is persisted.
// The owner-specific keys contain no answers; all payload chunks use the OS store.
const CHUNK = 1500;
const MAX_CHUNKS = 256;
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
function namespace(owner: string) {
  if (typeof owner !== 'string' || !owner.trim()) throw new Error('Sign in to access assessments.');
  return 'ted.track.v3.' + Array.from(owner).map(c => c.codePointAt(0)!.toString(16).padStart(6, '0')).join('');
}
const read = (key: string) => SecureStore.getItemAsync(key, options);
const write = (key: string, value: string) => SecureStore.setItemAsync(key, value, options);
const drop = (key: string) => SecureStore.deleteItemAsync(key, options);
async function available() {
  if (!await SecureStore.isAvailableAsync()) throw new Error('Protected local storage is unavailable on this device.');
}
function count(raw: string | null): number {
  if (raw === null) return 0;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < 1 || n > MAX_CHUNKS || String(n) !== raw) throw new Error('Saved assessment metadata is invalid.');
  return n;
}
async function pointer(base: string): Promise<'a' | 'b' | null> {
  const p = await read(base + '.active');
  if (p !== null && p !== 'a' && p !== 'b') throw new Error('Saved assessment metadata is invalid.');
  return p;
}
async function clearSlot(base: string, slot: 'a' | 'b') {
  const root = base + '.' + slot;
  const n = count(await read(root + '.count'));
  // Keep count until every deletion completes, so a failed cleanup is retryable.
  for (let i = 0; i < n; i++) await drop(root + '.' + i);
  if (n) await drop(root + '.count');
}
export async function readProtected(owner: string): Promise<unknown> {
  const base = namespace(owner);
  await available();
  const slot = await pointer(base);
  if (slot === null) return null;
  const root = base + '.' + slot;
  const n = count(await read(root + '.count'));
  if (!n) throw new Error('Saved assessment data is incomplete.');
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const part = await read(root + '.' + i);
    if (part === null) throw new Error('Saved assessment data is incomplete.');
    parts.push(part);
  }
  try { return JSON.parse(parts.join('')); } catch { throw new Error('Saved assessment data could not be read.'); }
}
export async function writeProtected(owner: string, value: unknown, requireCleanup = false): Promise<void> {
  const base = namespace(owner);
  await available();
  const payload = JSON.stringify(value).replace(/[^\x20-\x7e]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  const n = Math.ceil(payload.length / CHUNK);
  if (!n || n > MAX_CHUNKS) throw new Error('Protected storage is full. Share or delete older records before saving.');
  const old = await pointer(base);
  const slot = old === 'a' ? 'b' : 'a';
  await clearSlot(base, slot);
  const root = base + '.' + slot;
  await write(root + '.count', String(n));
  for (let i = 0; i < n; i++) await write(root + '.' + i, payload.slice(i * CHUNK, (i + 1) * CHUNK));
  await write(base + '.active', slot);
  // New snapshot is committed. Failed cleanup does not turn a successful save
  // into a duplicate submission; inactive slot is removed on next write/delete.
  if (old !== null) { try { await clearSlot(base, old); } catch { if (requireCleanup) throw new Error('History was updated, but protected copy cleanup could not be confirmed. Retry deletion.'); } }
}
export async function clearProtected(owner: string): Promise<void> {
  const base = namespace(owner);
  await available();
  await drop(base + '.active');
  await clearSlot(base, 'a');
  await clearSlot(base, 'b');
}
