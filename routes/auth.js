import crypto from "crypto";
import bcrypt from "bcryptjs";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import jwt from "jsonwebtoken";
import { Resend } from "resend";
import { User } from "../models/User.js";
import { emailTemplate } from "../utils/emailTemplate.js";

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

function frontendLink(path, token) {
  const base = (process.env.FRONTEND_URL || "").replace(/\/$/, "");
  return `${base}${path}?token=${encodeURIComponent(token)}`;
}

const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;
const VERIFICATION_RESEND_MS = 5 * 60 * 1000;

function newVerification() {
  return {
    verificationToken: crypto.randomBytes(32).toString("hex"),
    verificationExpires: new Date(Date.now() + VERIFICATION_TTL_MS),
  };
}

function verificationEmailSentRecently(user) {
  if (!user.verificationExpires) {
    return false;
  }
  const sentAt = new Date(user.verificationExpires).getTime() - VERIFICATION_TTL_MS;
  return Date.now() - sentAt < VERIFICATION_RESEND_MS;
}

async function sendVerificationEmail(user) {
  const link = frontendLink("/verify", user.verificationToken);
  const { html, text } = emailTemplate({
    heading: "Verify your email",
    message: "Confirm this address so you can sign in to Cadence.",
    buttonLabel: "Verify email",
    link,
  });
  await sendAuthEmail({
    to: user.email,
    subject: "Verify your email",
    html,
    text,
  });
}

async function sendAuthEmail({ to, subject, html, text }) {
  if (process.env.NODE_ENV === "test") {
    return;
  }

  const resend = new Resend(process.env.RESEND_API_KEY);
  const { error } = await resend.emails.send({
    from: process.env.FROM_EMAIL,
    to,
    subject,
    html,
    text,
  });
  if (error) {
    const failure = new Error("Email provider rejected the message");
    failure.cause = error;
    throw failure;
  }
}

async function verifyEmailToken(token) {
  if (!token) {
    return { status: 400, body: { error: "Verification token is required" } };
  }

  const user = await User.findOne({
    verificationToken: token,
    verificationExpires: { $gt: new Date() },
  });
  if (!user) {
    return { status: 400, body: { error: "Invalid or expired verification token" } };
  }

  user.emailVerified = true;
  user.verificationToken = null;
  user.verificationExpires = null;
  await user.save();
  return { status: 200, body: { message: "Email verified" } };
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

    const verification = newVerification();
    const user = await User.create({
      email,
      password,
      name,
      verificationToken: verification.verificationToken,
      verificationExpires: verification.verificationExpires,
    });

    try {
      await sendVerificationEmail(user);
    } catch (err) {
      await User.deleteOne({ _id: user._id });
      console.error("Failed to send verification email");
      return res.status(500).json({ error: "Could not send verification email" });
    }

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

    if (typeof email !== "string" || email === "" || typeof password !== "string" || password === "") {
      return res.status(400).json({ error: "Email and password are required" });
    }
    if (!isEmail(email)) {
      return res.status(400).json({ error: "Email must be a valid email address" });
    }

    const user = await User.findOne({ email });
    const passwordMatches = await bcrypt.compare(
      password,
      user ? user.password : invalidUserPasswordHash
    );
    if (!user || !passwordMatches) {
      return res.status(401).json({ error: "Invalid email or password" });
    }
    if (user.emailVerified !== true) {
      if (!verificationEmailSentRecently(user)) {
        const verification = newVerification();
        user.verificationToken = verification.verificationToken;
        user.verificationExpires = verification.verificationExpires;
        await user.save();
        try {
          await sendVerificationEmail(user);
        } catch (err) {
          console.error(err);
          return res.status(403).json({ error: "Could not send verification email" });
        }
      }
      return res.status(403).json({
        error: "Please verify your email. We just sent you a new link.",
        needsVerification: true,
      });
    }

    const token = jwt.sign(
      { sub: String(user._id), email: user.email, role: user.role },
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

authRouter.get("/verify", authLimiter, async (req, res) => {
  try {
    const token = typeof req.query.token === "string" ? req.query.token.trim() : "";
    const result = await verifyEmailToken(token);
    return res.status(result.status).json(result.body);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Something went wrong" });
  }
});

authRouter.post("/verify-email", authLimiter, async (req, res) => {
  try {
    const token = typeof req.body.token === "string" ? req.body.token.trim() : "";
    const result = await verifyEmailToken(token);
    return res.status(result.status).json(result.body);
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
    if (!isEmail(email)) {
      return res.status(400).json({ error: "Email must be a valid email address" });
    }

    const user = await User.findOne({ email });
    if (user) {
      const resetToken = crypto.randomBytes(32).toString("hex");
      const resetTtlMs = 60 * 60 * 1000;
      user.resetToken = resetToken;
      user.resetExpires = new Date(Date.now() + resetTtlMs);
      await user.save();
      try {
        const link = frontendLink("/reset-password", resetToken);
        const resetHours = resetTtlMs / (60 * 60 * 1000);
        const resetLifetime = resetHours === 1 ? "1 hour" : `${resetHours} hours`;
        const { html, text } = emailTemplate({
          heading: "Reset your password",
          message: `Choose a new password. This link lasts ${resetLifetime}.`,
          buttonLabel: "Reset password",
          link,
        });
        await sendAuthEmail({
          to: user.email,
          subject: "Reset your password",
          html,
          text,
        });
      } catch (err) {
        console.error("Failed to send password reset email");
      }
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
