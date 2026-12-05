import dotenv from "dotenv";
import mongoose from "mongoose";
import request from "supertest";
import { app } from "../app.js";
import { User } from "../models/User.js";

dotenv.config();

const TEST_DB_NAME = "express_server_test";

function testDatabaseUri(uri) {
  const queryIndex = uri.indexOf("?");
  const beforeQuery = queryIndex === -1 ? uri : uri.slice(0, queryIndex);
  const query = queryIndex === -1 ? "" : uri.slice(queryIndex);
  const schemeIndex = beforeQuery.indexOf("://");
  const afterScheme = beforeQuery.slice(schemeIndex + 3);
  const slashIndex = afterScheme.indexOf("/");

  if (slashIndex === -1) {
    return `${beforeQuery}/${TEST_DB_NAME}${query}`;
  }

  const prefix = beforeQuery.slice(0, schemeIndex + 3 + slashIndex);
  return `${prefix}/${TEST_DB_NAME}${query}`;
}

beforeAll(async () => {
  if (!process.env.MONGODB_URI) {
    throw new Error("MONGODB_URI is not set");
  }

  await mongoose.connect(testDatabaseUri(process.env.MONGODB_URI));

  if (mongoose.connection.name !== TEST_DB_NAME) {
    throw new Error("Refusing to run tests against a non-test database");
  }
});

afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const collection of Object.values(collections)) {
    await collection.deleteMany({});
  }
});

afterAll(async () => {
  if (mongoose.connection.name === TEST_DB_NAME) {
    await mongoose.connection.dropDatabase();
  }
  await mongoose.disconnect();
});

describe("tasks", () => {
  let token;

  beforeEach(async () => {
    await request(app).post("/signup").send({
      email: "tasks@example.com",
      password: "password12",
      name: "Tasks User",
    });
    await User.updateOne({ email: "tasks@example.com" }, { emailVerified: true });
    const login = await request(app).post("/login").send({
      email: "tasks@example.com",
      password: "password12",
    });
    token = login.body.token;
  });

  test("GET /tasks returns an array", async () => {
    const response = await request(app)
      .get("/tasks")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.tasks)).toBe(true);
    expect(response.body.page).toBe(1);
    expect(response.body.limit).toBe(20);
    expect(typeof response.body.total).toBe("number");
  });

  test("GET /tasks/:id returns one task", async () => {
    const user = await User.create({
      email: "one@example.com",
      name: "One",
      password: "secret12",
    });
    const created = await request(app)
      .post("/tasks")
      .set("Authorization", `Bearer ${token}`)
      .send({
        title: "One task",
        userId: user._id.toString(),
      });

    const response = await request(app)
      .get(`/tasks/${created.body._id}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.title).toBe("One task");
    expect(response.body._id).toBe(created.body._id);
  });

  test("POST /tasks creates a task", async () => {
    const user = await User.create({
      email: "create@example.com",
      name: "Create",
      password: "secret12",
    });

    const response = await request(app)
      .post("/tasks")
      .set("Authorization", `Bearer ${token}`)
      .send({
        title: "Buy milk",
        userId: user._id.toString(),
      });

    expect(response.status).toBe(201);
    expect(response.body.title).toBe("Buy milk");
    expect(response.body._id).toBeDefined();
  });

  test("PUT /tasks/:id updates a valid dueDate and rejects an invalid one", async () => {
    const created = await request(app)
      .post("/tasks")
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Due date task" });

    const updated = await request(app)
      .put(`/tasks/${created.body._id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ dueDate: "2026-12-04" });

    expect(updated.status).toBe(200);
    expect(new Date(updated.body.dueDate).toISOString()).toBe(new Date("2026-12-04").toISOString());

    const invalid = await request(app)
      .put(`/tasks/${created.body._id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ dueDate: "not-a-date" });

    expect(invalid.status).toBe(400);
    expect(invalid.body.error).toBe("dueDate must be a valid date");
  });

  test("DELETE /tasks/:id deletes the owner's task and a follow-up GET returns 404", async () => {
    const created = await request(app)
      .post("/tasks")
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Delete me" });

    const deleted = await request(app)
      .delete(`/tasks/${created.body._id}`)
      .set("Authorization", `Bearer ${token}`);

    expect(deleted.status).toBe(200);
    expect(deleted.body.message).toBe("Task deleted");

    const followUp = await request(app)
      .get(`/tasks/${created.body._id}`)
      .set("Authorization", `Bearer ${token}`);

    expect(followUp.status).toBe(404);
    expect(followUp.body.error).toBe("Not found");
  });

  test("PUT /tasks/:id with an invalid body on a missing id returns 400", async () => {
    const missingId = new mongoose.Types.ObjectId().toString();

    const response = await request(app)
      .put(`/tasks/${missingId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "" });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Title cannot be empty");
  });

  test("POST /tasks with a missing title returns 400", async () => {
    const response = await request(app)
      .post("/tasks")
      .set("Authorization", `Bearer ${token}`)
      .send({});

    expect(response.status).toBe(400);
  });
});
