/**
 * Simple TTL in-memory cache to reduce Firebase reads
 */
const store = new Map();

function get(key) {
  const hit = store.get(key);
  if (!hit) return null;
  if (Date.now() > hit.expires) {
    store.delete(key);
    return null;
  }
  return hit.value;
}

function set(key, value, ttlMs = 30000) {
  store.set(key, { value, expires: Date.now() + ttlMs });
  return value;
}

function del(key) {
  store.delete(key);
}

function clear() {
  store.clear();
}

module.exports = { get, set, del, clear };
