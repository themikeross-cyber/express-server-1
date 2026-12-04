import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { Task } from "../models/Task.js";

const tasksRouter = Router();

tasksRouter.use(requireAuth);

function currentUserId(req) {
  return req.user.id || req.user.sub;
}

function handleDbError(err, res) {
  if (err.name === "ValidationError") {
    console.error(err);
    return res.status(400).json({ error: "Invalid data" });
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
  const userId = currentUserId(req);
  console.log("GET /tasks userId", userId);
  const filter = { userId };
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
  const allowedSorts = ["createdAt", "-createdAt", "title", "-title", "dueDate", "-dueDate", "done", "-done"];
  const sort = req.query.sort !== undefined ? req.query.sort : "-createdAt";
  if (!allowedSorts.includes(sort)) {
    return res.status(400).json({ error: `sort must be one of: ${allowedSorts.join(", ")}` });
  }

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
  const userId = currentUserId(req);
  console.log("GET /tasks/:id userId", userId);
  try {
    const task = await Task.findOne({ _id: req.params.id, userId }).populate(
      "userId",
      "email name role"
    );
    if (!task) {
      return res.status(404).json({ error: "Not found" });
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

  const userId = currentUserId(req);
  console.log("POST /tasks userId", userId);

  try {
    const task = await Task.create({
      title: trimmedTitle,
      userId,
      ...(dueDate ? { dueDate } : {}),
    });
    res.status(201).json(task);
  } catch (err) {
    handleDbError(err, res);
  }
});

tasksRouter.put("/:id", requireAuth, async (req, res) => {
  const userId = currentUserId(req);
  try {
    const existing = await Task.findOne({ _id: req.params.id, userId });
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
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
    if (req.body.dueDate !== undefined && req.body.dueDate !== null && req.body.dueDate !== "") {
      const parsed = new Date(req.body.dueDate);
      if (Number.isNaN(parsed.getTime())) {
        return res.status(400).json({ error: "dueDate must be a valid date" });
      }
      update.dueDate = parsed;
    }

    const task = await Task.findOneAndUpdate({ _id: req.params.id, userId }, update, {
      new: true,
      runValidators: true,
    });
    return res.status(200).json(task);
  } catch (err) {
    handleDbError(err, res);
  }
});

tasksRouter.delete("/:id", requireAuth, async (req, res) => {
  const userId = currentUserId(req);
  try {
    const existing = await Task.findOne({ _id: req.params.id, userId });
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
    }

    await Task.findOneAndDelete({ _id: req.params.id, userId });
    return res.status(200).json({ message: "Task deleted" });
  } catch (err) {
    handleDbError(err, res);
  }
});

export { tasksRouter };
