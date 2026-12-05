import { jest } from "@jest/globals";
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

describe("auth", () => {
  test("POST /signup stores a bcrypt hash, not the plaintext password", async () => {
    const password = "password12";
    const response = await request(app).post("/signup").send({
      email: "new@example.com",
      password,
      name: "New User",
    });

    expect(response.status).toBe(201);

    const stored = await User.findOne({ email: "new@example.com" });
    expect(stored.password).not.toBe(password);
    expect(stored.password.startsWith("$2")).toBe(true);
  });

  test("POST /login with correct credentials returns 200 and a token", async () => {
    const credentials = {
      email: "login@example.com",
      password: "password12",
      name: "Login User",
    };
    await request(app).post("/signup").send(credentials);
    await User.updateOne({ email: credentials.email }, { emailVerified: true });

    const response = await request(app).post("/login").send({
      email: credentials.email,
      password: credentials.password,
    });

    expect(response.status).toBe(200);
    expect(typeof response.body.token).toBe("string");
  });

  test("POST /login for an unverified user returns 403 with needsVerification", async () => {
    await request(app).post("/signup").send({
      email: "unverified@example.com",
      password: "password12",
      name: "Unverified User",
    });

    const response = await request(app).post("/login").send({
      email: "unverified@example.com",
      password: "password12",
    });

    expect(response.status).toBe(403);
    expect(response.body.needsVerification).toBe(true);
    expect(response.body.token).toBeUndefined();
  });

  test("POST /login with a malformed email returns 400", async () => {
    const findOne = jest.spyOn(User, "findOne");

    try {
      const response = await request(app).post("/login").send({
        email: "not-an-email",
        password: "password12",
      });

      expect(response.status).toBe(400);
      expect(response.body.error).toBe("Email must be a valid email address");
      expect(response.body.token).toBeUndefined();
      expect(findOne).not.toHaveBeenCalled();
    } finally {
      findOne.mockRestore();
    }
  });

  test("POST /login with an empty password returns 400", async () => {
    await request(app).post("/signup").send({
      email: "empty-password@example.com",
      password: "password12",
      name: "Empty Password",
    });

    const response = await request(app).post("/login").send({
      email: "empty-password@example.com",
      password: "",
    });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Email and password are required");
    expect(response.body.token).toBeUndefined();
  });

  test("POST /forgot-password with a malformed email returns 400", async () => {
    const response = await request(app).post("/forgot-password").send({
      email: "not-an-email",
    });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe("Email must be a valid email address");
  });

  test("POST /login with a wrong password returns 401 and no token", async () => {
    await request(app).post("/signup").send({
      email: "wrong@example.com",
      password: "password12",
      name: "Wrong Password",
    });

    const response = await request(app).post("/login").send({
      email: "wrong@example.com",
      password: "not-the-password",
    });

    expect(response.status).toBe(401);
    expect(response.body.token).toBeUndefined();
  });

  test("GET /tasks with no Authorization header returns 401", async () => {
    const response = await request(app).get("/tasks");

    expect(response.status).toBe(401);
  });

  test("a logged-in user deleting another user's task returns 404", async () => {
    await request(app).post("/signup").send({
      email: "a@example.com",
      password: "password12",
      name: "User A",
    });
    await request(app).post("/signup").send({
      email: "b@example.com",
      password: "password12",
      name: "User B",
    });
    await User.updateOne({ email: "a@example.com" }, { emailVerified: true });
    await User.updateOne({ email: "b@example.com" }, { emailVerified: true });

    const loginA = await request(app).post("/login").send({
      email: "a@example.com",
      password: "password12",
    });
    const loginB = await request(app).post("/login").send({
      email: "b@example.com",
      password: "password12",
    });

    const created = await request(app)
      .post("/tasks")
      .set("Authorization", `Bearer ${loginA.body.token}`)
      .send({ title: "User A task" });

    const response = await request(app)
      .delete(`/tasks/${created.body._id}`)
      .set("Authorization", `Bearer ${loginB.body.token}`);

    expect(created.status).toBe(201);
    expect(response.status).toBe(404);
  });
});
