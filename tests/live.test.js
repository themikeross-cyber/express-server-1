import request from "supertest";

const REQUIRED_ENV = ["LIVE_API_URL", "LIVE_TEST_EMAIL", "LIVE_TEST_PASSWORD"];
const missing = REQUIRED_ENV.filter((name) => !process.env[name]);

if (missing.length > 0) {
  const message = `Live API tests skipped. Missing ${missing.join(", ")}.`;
  console.warn(message);
  describe.skip(message, () => {
    test("requires LIVE_API_URL, LIVE_TEST_EMAIL, and LIVE_TEST_PASSWORD", () => {});
  });
} else {
  const baseUrl = process.env.LIVE_API_URL.replace(/\/$/, "");
  const email = process.env.LIVE_TEST_EMAIL;
  const password = process.env.LIVE_TEST_PASSWORD;

  describe("live API", () => {
    const createdTaskIds = [];
    let token = "";

    beforeAll(async () => {
      const response = await request(baseUrl).post("/login").send({ email, password });
      if (response.status !== 200 || typeof response.body.token !== "string") {
        throw new Error(`Live login failed with status ${response.status}`);
      }
      token = response.body.token;
    });

    afterAll(async () => {
      if (!token) {
        return;
      }
      for (const id of createdTaskIds) {
        try {
          await request(baseUrl)
            .delete(`/tasks/${id}`)
            .set("Authorization", `Bearer ${token}`);
        } catch {
          console.error(`Could not delete live test task ${id}`);
        }
      }
    });

    test("GET / returns 200", async () => {
      const response = await request(baseUrl).get("/");
      expect(response.status).toBe(200);
    });

    test("GET /tasks without a token returns 401", async () => {
      const response = await request(baseUrl).get("/tasks");
      expect(response.status).toBe(401);
    });

    test("POST /login returns a token", async () => {
      const response = await request(baseUrl).post("/login").send({ email, password });
      expect(response.status).toBe(200);
      expect(typeof response.body.token).toBe("string");
      expect(response.body.token.length).toBeGreaterThan(0);
    });

    test("creates, fetches, updates, and deletes a task", async () => {
      const title = `Live test ${Date.now()}`;
      const created = await request(baseUrl)
        .post("/tasks")
        .set("Authorization", `Bearer ${token}`)
        .send({ title });

      expect(created.status).toBe(201);
      const id = created.body._id;
      expect(typeof id).toBe("string");
      createdTaskIds.push(id);

      const fetched = await request(baseUrl)
        .get(`/tasks/${id}`)
        .set("Authorization", `Bearer ${token}`);
      expect(fetched.status).toBe(200);
      expect(fetched.body._id).toBe(id);
      expect(fetched.body.title).toBe(title);

      const updatedTitle = `${title} updated`;
      const updated = await request(baseUrl)
        .put(`/tasks/${id}`)
        .set("Authorization", `Bearer ${token}`)
        .send({ title: updatedTitle });
      expect(updated.status).toBe(200);
      expect(updated.body.title).toBe(updatedTitle);

      const deleted = await request(baseUrl)
        .delete(`/tasks/${id}`)
        .set("Authorization", `Bearer ${token}`);
      expect(deleted.status).toBe(200);

      const gone = await request(baseUrl)
        .get(`/tasks/${id}`)
        .set("Authorization", `Bearer ${token}`);
      expect(gone.status).toBe(404);
    });

    test("POST /tasks with no title returns 400", async () => {
      const response = await request(baseUrl)
        .post("/tasks")
        .set("Authorization", `Bearer ${token}`)
        .send({});
      expect(response.status).toBe(400);
    });
  });
}
