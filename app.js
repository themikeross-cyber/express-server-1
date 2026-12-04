import path from "path";
import cors from "cors";
import express from "express";
import morgan from "morgan";
import { requestTimer } from "./middleware/logger.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { helloRouter } from "./routes/hello.js";
import { weatherRouter } from "./routes/weather.js";
import { tasksRouter } from "./routes/tasks.js";
import { authRouter } from "./routes/auth.js";
import { meRouter } from "./routes/me.js";
import { taskImageRouter } from "./routes/taskImage.js";

const app = express();

app.use(morgan("dev"));
app.use(requestTimer);
app.use(
  cors({
    origin(requestOrigin, callback) {
      const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:8081")
        .split(",")
        .map((value) => value.trim().replace(/\/+$/, ""))
        .filter(Boolean);
      const origin = typeof requestOrigin === "string" ? requestOrigin.replace(/\/+$/, "") : "";
      if (!origin) {
        callback(null, allowedOrigins[0]);
        return;
      }
      if (allowedOrigins.includes(origin)) {
        callback(null, origin);
        return;
      }
      callback(null, false);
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
app.use(authRouter);

app.get("/", (req, res) => {
  res.json({ status: "ok", service: "Cadence API" });
});

app.use(errorHandler);

export { app };
