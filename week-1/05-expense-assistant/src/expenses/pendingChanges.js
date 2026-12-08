import { randomBytes } from "node:crypto";
import { EXPENSE_RULES } from "../limits.js";

/** Shape of a confirmation id, e.g. "exp_1a2b3c4d". */
export const CONFIRMATION_ID_PATTERN = /^exp_[0-9a-f]{8}$/;

export function createConfirmationId() {
  return `exp_${randomBytes(4).toString("hex")}`;
}

/**
 * In-memory store of proposed expenses waiting for the user's confirmation.
 *
 * add_expense can only `propose`; the HTTP route `take`s a change when the
 * client sends its id, and only then does application code write it. Each id
 * expires after `ttlMs` and can be used once.
 */
export function createPendingChanges({
  ttlMs = EXPENSE_RULES.CONFIRMATION_TTL_MS,
  maxEntries = EXPENSE_RULES.MAX_PENDING_CHANGES,
  now = Date.now,
  createId = createConfirmationId,
} = {}) {
  /** id → { change, expiresAt, used } */
  const entries = new Map();

  // Used ids stay until they expire, so a second confirm says "already used".
  function pruneExpired() {
    const time = now();
    for (const [id, entry] of entries) {
      if (entry.expiresAt <= time) {
        entries.delete(id);
      }
    }
  }

  return Object.freeze({
    /** Stores a proposed change and returns its confirmation id and expiry time. */
    propose(change) {
      pruneExpired();
      let id = createId();
      while (entries.has(id)) {
        id = createId();
      }
      const expiresAt = now() + ttlMs;
      entries.set(id, { change: Object.freeze({ ...change }), expiresAt, used: false });
      // Map keeps insertion order, so the first key is the oldest entry.
      while (entries.size > maxEntries) {
        entries.delete(entries.keys().next().value);
      }
      return { id, expiresAt };
    },

    /**
     * Claims a pending change, once.
     * @returns { ok: true, change } | { ok: false, reason: "unknown" | "expired" | "used" }
     */
    take(id) {
      const entry = entries.get(id);
      if (!entry) {
        return { ok: false, reason: "unknown" };
      }
      if (entry.expiresAt <= now()) {
        entries.delete(id);
        return { ok: false, reason: "expired" };
      }
      if (entry.used) {
        return { ok: false, reason: "used" };
      }
      entry.used = true;
      return { ok: true, change: entry.change };
    },

    /** Number of entries held (pending or used, not yet expired). */
    get size() {
      return entries.size;
    },
  });
}
