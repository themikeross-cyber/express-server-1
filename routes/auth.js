import bcrypt from "bcryptjs";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import { User } from "../models/User.js";

const authRouter = Router();

const invalidUserPasswordHash = bcrypt.hashSync("timing-safe-placeholder", 12);

const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => process.env.NODE_ENV === "test",
  handler: (req, res) => {
    res.status(429).json({
      error: "Too many attempts. Try again in a minute.",
    });
  },
});

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

authRouter.post("/signup", authLimiter, async (req, res) => {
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

authRouter.post("/login", authLimiter, async (req, res) => {
  try {
    const email =
      typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : req.body.email;
    const password = typeof req.body.password === "string" ? req.body.password : "";

    const user = await User.findOne({ email });
    const passwordMatches = await bcrypt.compare(
      password,
      user ? user.password : invalidUserPasswordHash
    );
    if (!user || !passwordMatches) {
      return res.status(401).json({ error: "Invalid email or password" });
    }

    const token = jwt.sign(
      { sub: user._id, email: user.email, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: "1h" }
    );

    return res.status(200).json({
      token,
      user: {
        id: user._id,
        email: user.email,
        name: user.name,
        role: user.role,
      },
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Something went wrong" });
  }
});

export { authRouter };
