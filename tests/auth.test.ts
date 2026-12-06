import "dotenv/config"; // must be first: loads .env before jwt.ts
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import request from "supertest";
import bcrypt from "bcrypt";

import app from "../app.ts";
import prisma from "../prisma/client.ts";
import { createAccessToken, verifyToken } from "../src/utils/jwt.ts";

const suffix = Date.now();
const registerUser = {
  username: `test_reg_${suffix}`,
  email: `test_reg_${suffix}@example.com`,
  name: "Test Register",
  password: "secret123",
};
const loginUser = {
  username: `test_login_${suffix}`,
  email: `test_login_${suffix}@example.com`,
  name: "Test Login",
  password: "secret123",
};

describe("JWT", () => {
  it("creates an access token that verifies with sub and type", () => {
    const token = createAccessToken(42);
    const { data, error } = verifyToken(token);

    expect(error).toBeNull();
    expect(data?.sub).toBe("42");
    expect(data?.type).toBe("access");
  });
});

describe("bcrypt", () => {
  it("hashes a password and compares it", async () => {
    const hash = await bcrypt.hash("secret123", 10);

    expect(hash).not.toBe("secret123");
    expect(await bcrypt.compare("secret123", hash)).toBe(true);
    expect(await bcrypt.compare("wrong-password", hash)).toBe(false);
  });
});

describe("Auth API", () => {
  beforeAll(async () => {
    await prisma.user.create({
      data: {
        ...loginUser,
        password: await bcrypt.hash(loginUser.password, 10),
      },
    });
  });

  afterAll(async () => {
    // Exact usernames, not a prefix; refresh tokens are removed by cascade
    await prisma.user.deleteMany({
      where: {
        username: { in: [registerUser.username, loginUser.username] },
      },
    });
    await prisma.$disconnect();
  });

  it("POST /auth/register with valid data returns 201", async () => {
    const res = await request(app).post("/auth/register").send(registerUser);

    expect(res.status).toBe(201);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user.username).toBe(registerUser.username);
    expect(res.body.user).not.toHaveProperty("password");
  });

  it("POST /auth/login with wrong password returns 401", async () => {
    const res = await request(app)
      .post("/auth/login")
      .send({ username: loginUser.username, password: "wrong-password" });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: "Invalid credentials" });
  });
});
