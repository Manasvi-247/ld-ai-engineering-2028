import mongoose from "mongoose";

// A down database must fail within seconds (selection timeout) and must not
// queue operations (no buffering), so requests get a controlled 500 quickly.
export const CONNECT_OPTIONS = Object.freeze({ serverSelectionTimeoutMS: 5000, bufferCommands: false });

/** The database name from a connection string, for logs: the rest of the string can hold a password. */
export function databaseName(uri) {
  const path = uri.replace(/^mongodb(\+srv)?:\/\/[^/]*/, "");
  return path.replace(/^\//, "").split("?")[0] || "test";
}

/** Connects once at startup. Logs only the database name, never the connection string. */
export async function connectDB(uri, logger) {
  await mongoose.connect(uri, CONNECT_OPTIONS);
  logger.info("db", `MongoDB connected · database ${mongoose.connection.name}`);
}

/** Logs later connection changes, so the terminal shows when DB-backed requests start or stop failing. */
export function watchConnection(logger) {
  mongoose.connection.on("disconnected", () =>
    logger.error("db", "MongoDB disconnected · DB-backed requests return 500 until it reconnects"),
  );
  mongoose.connection.on("reconnected", () => logger.info("db", "MongoDB reconnected"));
}

export function isDbUp() {
  return mongoose.connection.readyState === mongoose.ConnectionStates.connected;
}
