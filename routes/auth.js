import { Router } from "express";
import { User } from "../models/User.js";

const authRouter = Router();

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

authRouter.post("/signup", async (req, res) => {
  try {
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : req.body.email;
    const password = req.body.password;
    const name = typeof req.body.name === "string" ? req.body.name.trim() : req.body.name;

    if (email === undefined || email === null || email === "") {
      return res.status(400).json({ error: "Email is required" });
    }
    if (password === undefined || password === null || password === "") {
      return res.status(400).json({ error: "Password is required" });
    }
    if (name === undefined || name === null || name === "") {
      return res.status(400).json({ error: "Name is required" });
    }
    if (typeof email !== "string" || !isEmail(email)) {
      return res.status(400).json({ error: "Email must be a valid email address" });
    }
    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters" });
    }
    if (typeof name !== "string") {
      return res.status(400).json({ error: "Name must be a string" });
    }

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(409).json({ error: "Email already registered." });
    }

    const user = await User.create({ email, password, name });

    return res.status(201).json({
      id: user._id,
      email: user.email,
      name: user.name,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Something went wrong" });
  }
});

export { authRouter };
