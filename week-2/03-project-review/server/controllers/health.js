import mongoose from "mongoose";

// readyState 1 means connected. A down database is a 503 so monitors see it as unhealthy.
export function healthOf(readyState) {
  const up = readyState === 1;
  return { code: up ? 200 : 503, body: { status: up ? "ok" : "degraded", db: up ? "up" : "down" } };
}

export function getHealth(req, res) {
  const { code, body } = healthOf(mongoose.connection.readyState);
  res.status(code).json(body);
}
