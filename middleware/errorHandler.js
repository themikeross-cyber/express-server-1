import multer from "multer";

export function errorHandler(err, req, res, next) {
  if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ error: "File too large, max 5 MB" });
  }

  if (err && err.code === "LIMIT_FILE_TYPE") {
    return res.status(400).json({ error: "Only PNG, JPG, and WEBP images are allowed" });
  }

  console.error(err);
  if (res.headersSent) {
    return next(err);
  }
  res.status(500).json({ error: "Internal server error" });
}
