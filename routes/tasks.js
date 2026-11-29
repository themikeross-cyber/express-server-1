import { Router } from "express";

const tasks = [
  { id: "1", title: "Learn Express routes", done: false },
  { id: "2", title: "Add JSON body parsing", done: true },
  { id: "3", title: "Build a tasks API", done: false },
];

const tasksRouter = Router();

tasksRouter.get("/", (req, res) => {
  res.json(tasks);
});

tasksRouter.get("/:id", (req, res) => {
  const task = tasks.find((task) => task.id === req.params.id);
  if (!task) {
    return res.status(404).json({ error: "Task not found" });
  }
  return res.status(200).json(task);
});

tasksRouter.post("/", (req, res) => {
  const title = req.body.title;
  if (typeof title !== "string" || title.trim() === "") {
    return res.status(400).json({ error: "Title is required" });
  }

  const task = {
    id: Date.now().toString(),
    title,
    done: Boolean(req.body.done),
  };
  tasks.push(task);
  res.status(201).json(task);
});

tasksRouter.put("/:id", (req, res) => {
  const task = tasks.find((task) => task.id === req.params.id);
  if (!task) {
    return res.status(404).json({ error: "Task not found" });
  }
  task.title = req.body.title;
  task.done = Boolean(req.body.done);
  return res.status(200).json(task);
});

tasksRouter.delete("/:id", (req, res) => {
  const index = tasks.findIndex((task) => task.id === req.params.id);
  if (index === -1) {
    return res.status(404).json({ error: "Task not found" });
  }
  const [removed] = tasks.splice(index, 1);
  return res.status(200).json(removed);
});

export { tasksRouter };
