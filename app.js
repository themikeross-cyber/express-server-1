import path from "path";
import cors from "cors";
import express from "express";
import morgan from "morgan";
import { requestTimer } from "./middleware/logger.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { helloRouter } from "./routes/hello.js";
import { weatherRouter } from "./routes/weather.js";
import { tasksRouter } from "./routes/tasks.js";
import { usersRouter } from "./routes/users.js";
import { authRouter } from "./routes/auth.js";
import { meRouter } from "./routes/me.js";
import { taskImageRouter } from "./routes/taskImage.js";

const app = express();

app.use(morgan("dev"));
app.use(requestTimer);
app.use(
  cors({
    origin(requestOrigin, callback) {
      const allowedOrigin = process.env.CLIENT_URL || "http://localhost:8081";
      if (!requestOrigin || requestOrigin === allowedOrigin) {
        callback(null, allowedOrigin);
      } else {
        callback(null, false);
      }
    },
  })
);
app.use(express.json());
app.use("/uploads", express.static(path.resolve("uploads")));
app.use("/api", helloRouter);
app.use("/api", meRouter);
app.use("/api", weatherRouter);
app.use("/api", taskImageRouter);
app.use("/tasks", tasksRouter);
app.use("/users", usersRouter);
app.use(authRouter);

app.get("/", (req, res) => {
  res.json({ status: "ok", service: "Cadence API" });
});

app.use(errorHandler);

export { app };
