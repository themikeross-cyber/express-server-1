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
    const userId = req.user.id || req.user.sub;
    const existing = await Task.findOne({ _id: req.params.id, userId });
    if (!existing) {
      const exists = await Task.exists({ _id: req.params.id });
      if (exists) {
        return res.status(403).json({ error: "Not allowed" });
      }
      return res.status(404).json({ error: "Not found" });
    }

    const extension = path.extname(req.file.originalname || "");
    const filename = `${req.params.id}-${Date.now()}${extension}`;
    const imageUrl = await storeFile(req.file.buffer, filename);

    const task = await Task.findOneAndUpdate(
      { _id: req.params.id, userId },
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
