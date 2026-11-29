import { connectDB } from "./config/db.js";
import mongoose from "mongoose";
import { app } from "./app.js";

connectDB();

const PORT = process.env.PORT || 4000;

mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => console.log("MongoDB connected"))
  .catch((err) => console.error("MongoDB connection error:", err.message));

console.log(process.env.PORT);

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
