import crypto from "crypto";
import request from "supertest";

const REQUIRED_ENV = ["LIVE_API_URL", "LIVE_TEST_EMAIL", "LIVE_TEST_PASSWORD"];
const missing = REQUIRED_ENV.filter((name) => !process.env[name]);

function publicBody(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return body;
  }
  const copy = { ...body };
  if (typeof copy.token === "string") {
    copy.token = "[redacted]";
  }
  if (typeof copy.password === "string") {
    copy.password = "[redacted]";
  }
  return copy;
}

if (missing.length > 0) {
  const message = `Attack tests skipped. Missing ${missing.join(", ")}.`;
  console.warn(message);
  describe.skip(message, () => {
    test("requires LIVE_API_URL, LIVE_TEST_EMAIL, and LIVE_TEST_PASSWORD", () => {});
  });
} else {
  const baseUrl = process.env.LIVE_API_URL.replace(/\/$/, "");
  const email = process.env.LIVE_TEST_EMAIL;
  const password = process.env.LIVE_TEST_PASSWORD;

  async function call(method, path, configure) {
    const response = await configure(request(baseUrl)[method](path));
    console.log(method.toUpperCase(), path, response.status, publicBody(response.body));
    return response;
  }

  describe("live API attacks", () => {
    const createdTaskIds = [];
    let token = "";
    let attackTaskId = "";

    beforeAll(async () => {
      const response = await call("post", "/login", (req) => req.send({ email, password }));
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
          await call("delete", `/tasks/${id}`, (req) => req.set("Authorization", `Bearer ${token}`));
        } catch {
          console.error(`Could not delete attack test task ${id}`);
        }
      }
    });

    test("missing token cannot delete a task", async () => {
      const created = await call("post", "/tasks", (req) =>
        req.set("Authorization", `Bearer ${token}`).send({ title: "Attack test" })
      );
      expect(created.status).toBe(201);
      attackTaskId = created.body._id;
      expect(typeof attackTaskId).toBe("string");
      createdTaskIds.push(attackTaskId);

      const deleted = await call("delete", `/tasks/${attackTaskId}`, (req) => req);
      expect(deleted.status).toBe(401);

      const fetched = await call("get", `/tasks/${attackTaskId}`, (req) =>
        req.set("Authorization", `Bearer ${token}`)
      );
      expect(fetched.status).toBe(200);
      expect(fetched.body._id).toBe(attackTaskId);
      expect(fetched.body.title).toBe("Attack test");
    });

    test("tampered token is rejected", async () => {
      const chars = token.split("");
      const index = Math.floor(chars.length / 2);
      chars[index] = chars[index] === "a" ? "b" : "a";

      const response = await call("get", "/tasks", (req) =>
        req.set("Authorization", `Bearer ${chars.join("")}`)
      );
      expect(response.status).toBe(401);
    });

    test("bad task input is rejected", async () => {
      const bodies = [{}, { title: { $gt: "" } }, { title: "a".repeat(100000) }];

      for (const body of bodies) {
        const response = await call("post", "/tasks", (req) =>
          req.set("Authorization", `Bearer ${token}`).send(body)
        );
        if (response.status >= 200 && response.status < 300 && response.body && response.body._id) {
          createdTaskIds.push(response.body._id);
          await call("delete", `/tasks/${response.body._id}`, (req) =>
            req.set("Authorization", `Bearer ${token}`)
          );
        }
        expect(response.status).toBe(400);
      }
    });

    test("another user's task id is not found", async () => {
      const foreignId = crypto.randomBytes(12).toString("hex");
      const attempts = [
        ["get", (req) => req.set("Authorization", `Bearer ${token}`)],
        ["put", (req) => req.set("Authorization", `Bearer ${token}`).send({ title: "nope" })],
        ["delete", (req) => req.set("Authorization", `Bearer ${token}`)],
      ];

      for (const [method, configure] of attempts) {
        const response = await call(method, `/tasks/${foreignId}`, configure);
        expect(response.status).toBe(404);
      }
    });

    test("oversized and disallowed uploads are rejected", async () => {
      expect(typeof attackTaskId).toBe("string");
      expect(attackTaskId.length).toBeGreaterThan(0);
      const path = `/api/tasks/${attackTaskId}/image`;

      const tooBig = await call("post", path, (req) =>
        req.set("Authorization", `Bearer ${token}`).attach("image", Buffer.alloc(5 * 1024 * 1024 + 1), {
          filename: "big.png",
          contentType: "image/png",
        })
      );
      expect([400, 413]).toContain(tooBig.status);

      const wrongType = await call("post", path, (req) =>
        req
          .set("Authorization", `Bearer ${token}`)
          .attach("image", Buffer.from("not an image"), {
            filename: "notes.txt",
            contentType: "text/plain",
          })
      );
      expect([400, 413]).toContain(wrongType.status);

      const fetched = await call("get", `/tasks/${attackTaskId}`, (req) =>
        req.set("Authorization", `Bearer ${token}`)
      );
      expect(fetched.status).toBe(200);
      expect(fetched.body.imageUrl).toBeFalsy();
    });
  });
}
