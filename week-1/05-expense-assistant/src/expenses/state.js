import { createLedger } from "./ledger.js";
import { createPendingChanges } from "./pendingChanges.js";

/**
 * The process-wide expense state, created once: the in-memory ledger (a copy
 * of the starter data) and the store of add_expense changes awaiting
 * confirmation. Both reset when the server restarts.
 */
export const ledger = createLedger();

export const pendingChanges = createPendingChanges();
