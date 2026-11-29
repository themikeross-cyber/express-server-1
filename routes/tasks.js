import { Router } from "express";
import { Task } from "../models/Task.js";

const tasksRouter = Router();

function handleDbError(err, res) {
  if (err.name === "ValidationError") {
    return res.status(400).json({ error: err.message });
  }
  if (err.name === "CastError") {
    return res.status(400).json({ error: "Invalid ID format" });
  }
  console.error(err);
  return res.status(500).json({ error: "Something went wrong" });
}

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

  try {
    const tasks = await Task.find(filter)
      .sort(sort)
      .limit(limit)
      .skip(skip)
      .populate("userId");
    res.json(tasks);
  } catch (err) {
    handleDbError(err, res);
  }
});

tasksRouter.get("/:id", async (req, res) => {
  try {
    const task = await Task.findById(req.params.id).populate("userId");
    if (!task) {
      return res.status(404).json({ error: "Not found" });
    }
    return res.status(200).json(task);
  } catch (err) {
    handleDbError(err, res);
  }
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

  try {
    const task = await Task.create({
      title: trimmedTitle,
      userId: req.body.userId,
    });
    res.status(201).json(task);
  } catch (err) {
    handleDbError(err, res);
  }
});

tasksRouter.put("/:id", async (req, res) => {
  try {
    const existing = await Task.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
    }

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
    return res.status(200).json(task);
  } catch (err) {
    handleDbError(err, res);
  }
});

tasksRouter.delete("/:id", async (req, res) => {
  try {
    const existing = await Task.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
    }

    await Task.findByIdAndDelete(req.params.id);
    return res.status(200).json({ message: "Task deleted" });
  } catch (err) {
    handleDbError(err, res);
  }
});

export { tasksRouter };
