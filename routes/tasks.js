import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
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

function readPositiveInt(value, name, { fallback, max }) {
  if (value === undefined) {
    return { value: fallback };
  }
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
    return { error: `${name} must be a positive integer` };
  }
  const parsed = Number(value);
  if (max !== undefined && parsed > max) {
    return { error: `${name} must be at most ${max}` };
  }
  return { value: parsed };
}

tasksRouter.get("/", requireAuth, async (req, res) => {
  const filter = { userId: req.user.sub };
  if (req.query.done !== undefined) {
    if (req.query.done !== "true" && req.query.done !== "false") {
      return res.status(400).json({ error: "done must be true or false" });
    }
    filter.done = req.query.done === "true";
  }
  const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.title = { $regex: escaped, $options: "i" };
  }

  const pageResult = readPositiveInt(req.query.page, "page", { fallback: 1 });
  if (pageResult.error) {
    return res.status(400).json({ error: pageResult.error });
  }
  const limitResult = readPositiveInt(req.query.limit, "limit", { fallback: 20, max: 100 });
  if (limitResult.error) {
    return res.status(400).json({ error: limitResult.error });
  }
  const page = pageResult.value;
  const limit = limitResult.value;

  const skip = (page - 1) * limit;
  const sort = req.query.sort !== undefined ? req.query.sort : "-createdAt";

  try {
    const [tasks, total] = await Promise.all([
      Task.find(filter)
        .sort(sort)
        .limit(limit)
        .skip(skip)
        .populate("userId", "email name role"),
      Task.countDocuments(filter),
    ]);
    return res.json({ tasks, total, page, limit });
  } catch (err) {
    handleDbError(err, res);
  }
});

tasksRouter.get("/:id", requireAuth, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id).populate("userId", "email name role");
    if (!task) {
      return res.status(404).json({ error: "Not found" });
    }
    const ownerId = task.userId && task.userId._id ? task.userId._id : task.userId;
    if (String(ownerId) !== String(req.user.sub)) {
      return res.status(403).json({ error: "Forbidden" });
    }
    return res.status(200).json(task);
  } catch (err) {
    handleDbError(err, res);
  }
});

tasksRouter.post("/", requireAuth, async (req, res) => {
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

  let dueDate;
  if (req.body.dueDate !== undefined && req.body.dueDate !== null && req.body.dueDate !== '') {
    const parsed = new Date(req.body.dueDate);
    if (Number.isNaN(parsed.getTime())) {
      return res.status(400).json({ error: 'dueDate must be a valid date' });
    }
    dueDate = parsed;
  }

  try {
    const task = await Task.create({
      title: trimmedTitle,
      userId: req.user.sub,
      ...(dueDate ? { dueDate } : {}),
    });
    res.status(201).json(task);
  } catch (err) {
    handleDbError(err, res);
  }
});

tasksRouter.put("/:id", requireAuth, async (req, res) => {
  try {
    const existing = await Task.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
    }
    if (String(existing.userId) !== String(req.user.sub)) {
      return res.status(403).json({ error: "Not allowed" });
    }

    const update = {};
    if (req.body.title !== undefined) {
      const title = req.body.title;
      if (title === null) {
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
      update.title = trimmedTitle;
    }
    if (req.body.done !== undefined) {
      if (typeof req.body.done !== "boolean") {
        return res.status(400).json({ error: "done must be true or false" });
      }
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

tasksRouter.delete("/:id", requireAuth, async (req, res) => {
  try {
    const existing = await Task.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
    }
    if (String(existing.userId) !== String(req.user.sub)) {
      return res.status(403).json({ error: "Not allowed" });
    }

    await Task.findByIdAndDelete(req.params.id);
    return res.status(200).json({ message: "Task deleted" });
  } catch (err) {
    handleDbError(err, res);
  }
});

export { tasksRouter };
