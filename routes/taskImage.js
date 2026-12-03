import path from "path";
import { Router } from "express";
import multer from "multer";
import { requireAuth } from "../middleware/auth.js";
import { Task } from "../models/Task.js";
import { storeFile } from "../services/storeFile.js";

const ALLOWED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

function fileFilter(req, file, cb) {
  if (!ALLOWED_IMAGE_TYPES.includes(file.mimetype)) {
    const error = new Error("Only PNG, JPG, and WEBP images are allowed");
    error.code = "LIMIT_FILE_TYPE";
    cb(error);
    return;
  }
  cb(null, true);
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter,
});

const taskImageRouter = Router();

taskImageRouter.post("/tasks/:id/image", requireAuth, upload.single("image"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "Image file is required" });
  }

  try {
    const existing = await Task.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: "Not found" });
    }
    if (String(existing.userId) !== String(req.user.sub)) {
      return res.status(403).json({ error: "Not allowed" });
    }

    const extension = path.extname(req.file.originalname || "");
    const filename = `${req.params.id}-${Date.now()}${extension}`;
    const imageUrl = await storeFile(req.file.buffer, filename);

    const task = await Task.findByIdAndUpdate(
      req.params.id,
      { imageUrl },
      { new: true, runValidators: true }
    );
    return res.status(200).json(task);
  } catch (err) {
    if (err.name === "CastError") {
      return res.status(400).json({ error: "Invalid ID format" });
    }
    console.error(err);
    return res.status(500).json({ error: "Something went wrong" });
  }
});

export { taskImageRouter };
