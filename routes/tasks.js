import { Router } from "express";
import { Task } from "../models/Task.js";

const tasksRouter = Router();

tasksRouter.get("/", async (req, res) => {
  const filter = {};
  if (req.query.done !== undefined) {
    filter.done = req.query.done === "true";
  }

  let page = parseInt(req.query.page, 10);
  let limit = parseInt(req.query.limit, 10);
  if (!Number.isInteger(page) || page < 1) {
    page = 1;
  }
  if (!Number.isInteger(limit) || limit < 1) {
    limit = 20;
  }
  if (limit > 100) {
    limit = 100;
  }

  const skip = (page - 1) * limit;
  const sort = req.query.sort !== undefined ? req.query.sort : "-createdAt";

  const tasks = await Task.find(filter).sort(sort).limit(limit).skip(skip);
  res.json(tasks);
});

tasksRouter.get("/:id", async (req, res) => {
  const task = await Task.findById(req.params.id);
  if (!task) {
    return res.status(404).json({ error: "Task not found" });
  }
  return res.status(200).json(task);
});

tasksRouter.post("/", async (req, res) => {
  const title = req.body.title;
  if (title === undefined || title === null) {
    return res.status(400).json({ error: "Title is required" });
  }
  if (typeof title !== "string") {
    return res.status(400).json({ error: "Title must be a string" });
  }

  const trimmedTitle = title.trim();
  if (trimmedTitle.length < 1) {
    return res.status(400).json({ error: "Title cannot be empty" });
  }
  if (trimmedTitle.length > 200) {
    return res.status(400).json({ error: "Title must be at most 200 characters" });
  }

  const task = await Task.create({ title: trimmedTitle });
  res.status(201).json(task);
});

tasksRouter.put("/:id", async (req, res) => {
  const title = req.body.title;
  if (title === undefined || title === null) {
    return res.status(400).json({ error: "Title is required" });
  }
  if (typeof title !== "string") {
    return res.status(400).json({ error: "Title must be a string" });
  }

  const trimmedTitle = title.trim();
  if (trimmedTitle.length < 1) {
    return res.status(400).json({ error: "Title cannot be empty" });
  }
  if (trimmedTitle.length > 200) {
    return res.status(400).json({ error: "Title must be at most 200 characters" });
  }

  const update = { title: trimmedTitle };
  if (typeof req.body.done === "boolean") {
    update.done = req.body.done;
  }

  const task = await Task.findByIdAndUpdate(req.params.id, update, {
    new: true,
    runValidators: true,
  });
  if (!task) {
    return res.status(404).json({ error: "Task not found" });
  }
  return res.status(200).json(task);
});

tasksRouter.delete("/:id", async (req, res) => {
  const task = await Task.findByIdAndDelete(req.params.id);
  if (!task) {
    return res.status(404).json({ error: "Task not found" });
  }
  return res.status(200).json({ message: "Task deleted" });
});

export { tasksRouter };
