import { Router } from "express";
import { User } from "../models/User.js";

const usersRouter = Router();
const safeUserFields = "email name role emailVerified";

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

usersRouter.get("/", async (req, res) => {
  try {
    const users = await User.find().select(safeUserFields);
    res.json(users);
  } catch (err) {
    handleDbError(err, res);
  }
});

usersRouter.get("/:id", async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select(safeUserFields);
    if (!user) {
      return res.status(404).json({ error: "Not found" });
    }
    return res.status(200).json(user);
  } catch (err) {
    handleDbError(err, res);
  }
});

usersRouter.post("/", async (req, res) => {
  try {
    const created = await User.create({
      email: req.body.email,
      name: req.body.name,
      password: req.body.password,
    });
    const user = await User.findById(created._id).select(safeUserFields);
    res.status(201).json(user);
  } catch (err) {
    handleDbError(err, res);
  }
});

usersRouter.put("/:id", async (req, res) => {
  try {
    const existing = await User.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
    }

    const user = await User.findByIdAndUpdate(
      req.params.id,
      {
        email: req.body.email,
        name: req.body.name,
        password: req.body.password,
      },
      { new: true, runValidators: true }
    ).select(safeUserFields);
    return res.status(200).json(user);
  } catch (err) {
    handleDbError(err, res);
  }
});

usersRouter.delete("/:id", async (req, res) => {
  try {
    const existing = await User.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
    }

    await User.findByIdAndDelete(req.params.id);
    return res.status(200).json({ message: "User deleted" });
  } catch (err) {
    handleDbError(err, res);
  }
});

export { usersRouter };
