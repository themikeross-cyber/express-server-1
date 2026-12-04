import jwt from "jsonwebtoken";

export function requireAuth(req, res, next) {
  const header = req.get("Authorization");

  if (!header || !header.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Authorization header must be Bearer <token>" });
  }

  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    return res.status(401).json({ error: "Authorization header must be Bearer <token>" });
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const rawId = payload?.sub ?? payload?.id;
    const id = typeof rawId === "string" ? rawId : rawId?.toString?.();
    if (!id) {
      return res.status(401).json({ error: "Invalid or expired token" });
    }
    req.user = { ...payload, sub: id, id };
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}
