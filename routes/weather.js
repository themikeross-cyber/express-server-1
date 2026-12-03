import { Router } from "express";

const weatherRouter = Router();

weatherRouter.get("/weather", async (req, res) => {
  const city = typeof req.query.city === "string" ? req.query.city.trim() : "";
  if (!city) {
    return res.status(400).json({ error: "City is required" });
  }

  const url = new URL("https://api.openweathermap.org/data/2.5/weather");
  url.searchParams.set("q", city);
  url.searchParams.set("appid", process.env.OWM_KEY);
  url.searchParams.set("units", "metric");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      return res.status(502).json({ error: "Weather service returned an error" });
    }

    const data = await response.json();
    return res.json({
      city: data.name,
      temperature: data.main.temp,
      description: data.weather[0].description,
    });
  } catch (err) {
    if (err.name === "AbortError") {
      return res.status(504).json({ error: "Weather service timed out" });
    }
    console.error(err);
    return res.status(502).json({ error: "Weather service is unavailable" });
  } finally {
    clearTimeout(timeout);
  }
});

export { weatherRouter };
