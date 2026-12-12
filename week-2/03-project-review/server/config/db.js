import mongoose from "mongoose";

// Logs the database name only; the connection string holds credentials.
export async function connectDB(mongoUri) {
  await mongoose.connect(mongoUri);
  console.log(`[db] MongoDB connected · database ${mongoose.connection.name}`);
}
