import express from "express";
import morgan from "morgan";
import { requestTimer } from "./middleware/logger.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { helloRouter } from "./routes/hello.js";
import { tasksRouter } from "./routes/tasks.js";
import { usersRouter } from "./routes/users.js";
import { authRouter } from "./routes/auth.js";

const app = express();

app.use(morgan("dev"));
app.use(requestTimer);
app.use(express.json());
app.use("/api", helloRouter);
app.use("/tasks", tasksRouter);
app.use("/users", usersRouter);
app.use(authRouter);
app.use(errorHandler);

export { app };
