import { connectDB } from "./config/db.js";
import express from "express";
import morgan from "morgan";
import { requestTimer } from "./middleware/logger.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { helloRouter } from "./routes/hello.js";
import { tasksRouter } from "./routes/tasks.js";

connectDB();

const app = express();
const PORT = process.env.PORT || 4000;

app.use(morgan("dev"));
app.use(requestTimer);
app.use(express.json());
app.use("/api", helloRouter);
app.use("/tasks", tasksRouter);
app.use(errorHandler);

console.log(process.env.PORT);

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
