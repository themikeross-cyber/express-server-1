import crypto from "crypto";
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

    const verificationToken = crypto.randomBytes(32).toString("hex");
    const user = await User.create({
      email,
      password,
      name,
      verificationToken,
      verificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    console.log(`Verification email for ${user.email}: ${verificationToken}`);

    return res.status(201).json({
      message: "Account created. Check your email to verify your account.",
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

authRouter.post("/verify-email", authLimiter, async (req, res) => {
  try {
    const token = typeof req.body.token === "string" ? req.body.token.trim() : "";
    if (!token) {
      return res.status(400).json({ error: "Verification token is required" });
    }

    const user = await User.findOne({
      verificationToken: token,
      verificationExpires: { $gt: new Date() },
    });
    if (!user) {
      return res.status(400).json({ error: "Invalid or expired verification token" });
    }

    user.emailVerified = true;
    user.verificationToken = null;
    user.verificationExpires = null;
    await user.save();

    return res.status(200).json({ message: "Email verified" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Something went wrong" });
  }
});

authRouter.post("/forgot-password", authLimiter, async (req, res) => {
  try {
    const email =
      typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const generic = {
      message: "If that email is registered, a password reset message has been sent.",
    };

    if (!email) {
      return res.status(400).json({ error: "Email is required" });
    }

    const user = await User.findOne({ email });
    if (user) {
      const resetToken = crypto.randomBytes(32).toString("hex");
      user.resetToken = resetToken;
      user.resetExpires = new Date(Date.now() + 60 * 60 * 1000);
      await user.save();
      console.log(`Password reset email for ${user.email}: ${resetToken}`);
    }

    return res.status(200).json(generic);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Something went wrong" });
  }
});

authRouter.post("/reset-password", authLimiter, async (req, res) => {
  try {
    const token = typeof req.body.token === "string" ? req.body.token.trim() : "";
    const password = req.body.password;

    if (!token) {
      return res.status(400).json({ error: "Reset token is required" });
    }
    if (typeof password !== "string" || password.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters" });
    }

    const user = await User.findOne({
      resetToken: token,
      resetExpires: { $gt: new Date() },
    });
    if (!user) {
      return res.status(400).json({ error: "Invalid or expired reset token" });
    }

    user.password = password;
    user.resetToken = null;
    user.resetExpires = null;
    await user.save();

    return res.status(200).json({ message: "Password reset" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Something went wrong" });
  }
});

export { authRouter };
