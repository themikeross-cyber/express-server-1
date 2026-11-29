import { Router } from "express";

const helloRouter = Router();

helloRouter.get("/hello", (req, res) => {
  res.json({ message: "hello" });
});

helloRouter.get("/time", (req, res) => {
  res.json({ now: new Date().toISOString() });
});

export { helloRouter };
