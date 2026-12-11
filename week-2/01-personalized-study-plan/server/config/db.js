import mongoose from "mongoose";

// Logs the database name only; the connection string holds credentials.
export async function connectDB() {
  if (!process.env.MONGO_URI) throw new Error("Set MONGO_URI in .env");
  await mongoose.connect(process.env.MONGO_URI);
  console.log(`[db] MongoDB connected · database ${mongoose.connection.name}`);
}
