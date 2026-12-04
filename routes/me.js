import bcrypt from "bcryptjs";
import { Router } from "express";
import { requireAuth } from "../middleware/auth.js";
import { User } from "../models/User.js";

const meRouter = Router();

function interestTags(value, email) {
  const source = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(",")
      : [];
  const emailKey = typeof email === "string" ? email.trim().toLowerCase() : "";
  const tags = [];
  for (const item of source) {
    if (typeof item !== "string") {
      continue;
    }
    const tag = item.trim();
    if (!tag || (emailKey && tag.toLowerCase() === emailKey)) {
      continue;
    }
    if (tags.some((existing) => existing.toLowerCase() === tag.toLowerCase())) {
      continue;
    }
    tags.push(tag);
  }
  return tags;
}

function publicProfile(user) {
  return {
    name: user.name,
    email: user.email,
    address: user.address || "",
    interests: interestTags(user.interests, user.email),
  };
}

async function currentUser(req, res) {
  const user = await User.findById(req.user.id);
  if (!user) {
    res.status(404).json({ error: "Account not found" });
    return null;
  }
  return user;
}

meRouter.get("/me", requireAuth, async (req, res) => {
  try {
    const user = await currentUser(req, res);
    if (!user) {
      return;
    }
    return res.json(publicProfile(user));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Something went wrong" });
  }
});

meRouter.patch("/me", requireAuth, async (req, res) => {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : null;
    const address = typeof req.body.address === "string" ? req.body.address.trim() : null;
    const interests =
      req.body.interests === undefined ? null : interestTags(req.body.interests, "");

    if (req.body.name !== undefined && name === null) {
      return res.status(400).json({ error: "Name must be a string" });
    }
    if (name !== null && name.length < 1) {
      return res.status(400).json({ error: "Name is required" });
    }
    if (name !== null && name.length > 80) {
      return res.status(400).json({ error: "Name must be at most 80 characters" });
    }
    if (req.body.address !== undefined && address === null) {
      return res.status(400).json({ error: "Address must be a string" });
    }
    if (address !== null && address.length > 200) {
      return res.status(400).json({ error: "Address must be at most 200 characters" });
    }
    if (
      req.body.interests !== undefined &&
      !Array.isArray(req.body.interests) &&
      typeof req.body.interests !== "string"
    ) {
      return res.status(400).json({ error: "Interests must be a list of words" });
    }
    if (interests !== null && interests.length > 20) {
      return res.status(400).json({ error: "You can save up to 20 interests" });
    }
    if (interests !== null && interests.some((tag) => tag.length > 40)) {
      return res.status(400).json({ error: "Each interest must be at most 40 characters" });
    }

    const user = await currentUser(req, res);
    if (!user) {
      return;
    }

    if (name !== null) {
      user.name = name;
    }
    if (address !== null) {
      user.address = address;
    }
    if (interests !== null) {
      user.interests = interestTags(interests, user.email).join(", ");
    }
    await user.save();
    return res.json(publicProfile(user));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Something went wrong" });
  }
});

meRouter.post("/me/password", requireAuth, async (req, res) => {
  try {
    const currentPassword =
      typeof req.body.currentPassword === "string" ? req.body.currentPassword : "";
    const newPassword = typeof req.body.newPassword === "string" ? req.body.newPassword : "";

    if (!currentPassword) {
      return res.status(400).json({ error: "Current password is required" });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters" });
    }

    const user = await currentUser(req, res);
    if (!user) {
      return;
    }

    const matches = await bcrypt.compare(currentPassword, user.password);
    if (!matches) {
      return res.status(400).json({ error: "Current password is incorrect" });
    }

    user.password = newPassword;
    await user.save();
    return res.json({ message: "Password changed" });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Something went wrong" });
  }
});

export { meRouter };
