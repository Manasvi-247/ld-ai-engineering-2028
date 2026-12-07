/**
 * Small in-memory cache with a time-to-live and a size cap.
 *
 * Entries live only in this process: a restart clears them, and several server
 * instances would not share them. When full, the least recently used entry is
 * evicted (a Map keeps insertion order, and reads re-insert the entry).
 */
export function createTtlCache({ ttlMs, maxEntries, now = Date.now }) {
  const entries = new Map();

  function get(key) {
    const entry = entries.get(key);
    if (!entry) {
      return undefined;
    }
    entries.delete(key);
    if (now() >= entry.expiresAt) {
      return undefined;
    }
    entries.set(key, entry);
    return entry.value;
  }

  function set(key, value) {
    if (ttlMs <= 0 || maxEntries <= 0) {
      return;
    }
    entries.delete(key);
    entries.set(key, { value, expiresAt: now() + ttlMs });
    while (entries.size > maxEntries) {
      entries.delete(entries.keys().next().value);
    }
  }

  return {
    get,
    set,
    get size() {
      return entries.size;
    },
  };
}
