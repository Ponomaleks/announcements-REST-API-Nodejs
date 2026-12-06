import { z } from "zod";

import { registry } from "../openapi.ts";
import {
  registerSchema,
  loginSchema,
  refreshSchema,
} from "../validators/auth.validator.ts";

export const UserSchema = registry.register(
  "User",
  z.object({
    id: z.number().int(),
    username: z.string(),
    email: z.string(),
    name: z.string(),
  }),
);

const TokensSchema = z.object({
  accessToken: z.string(),
  refreshToken: z.string(),
});

const AuthResponseSchema = TokensSchema.extend({ user: UserSchema });

export const ErrorSchema = registry.register(
  "Error",
  z.object({ error: z.string() }),
);

export const ValidationErrorSchema = registry.register(
  "ValidationError",
  z.object({
    error: z.string(),
    details: z.array(z.object({}).passthrough()),
  }),
);

const json = <T extends z.ZodType>(schema: T) => ({
  content: { "application/json": { schema } },
});

// Rate limit applies to every /auth route
const tooManyRequests = {
  description: "Too many requests: limit is 10 per 15 minutes per IP",
  ...json(ErrorSchema),
};

registry.registerPath({
  method: "post",
  path: "/auth/register",
  tags: ["Auth"],
  summary: "Register a new user",
  request: { body: json(registerSchema) },
  responses: {
    201: { description: "User created, token pair issued", ...json(AuthResponseSchema) },
    400: { description: "Validation failed", ...json(ValidationErrorSchema) },
    409: { description: "Username or email already taken", ...json(ErrorSchema) },
    429: tooManyRequests,
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/login",
  tags: ["Auth"],
  summary: "Log in with username and password",
  request: { body: json(loginSchema) },
  responses: {
    200: { description: "Token pair issued", ...json(AuthResponseSchema) },
    400: { description: "Validation failed", ...json(ValidationErrorSchema) },
    401: { description: "Invalid credentials", ...json(ErrorSchema) },
    429: tooManyRequests,
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/refresh",
  tags: ["Auth"],
  summary: "Rotate the refresh token and get a new token pair",
  request: { body: json(refreshSchema) },
  responses: {
    200: { description: "New token pair", ...json(TokensSchema) },
    400: { description: "Validation failed", ...json(ValidationErrorSchema) },
    401: { description: "Refresh token invalid, expired or revoked", ...json(ErrorSchema) },
    429: tooManyRequests,
  },
});

registry.registerPath({
  method: "post",
  path: "/auth/logout",
  tags: ["Auth"],
  summary: "Log out and delete the refresh token",
  security: [{ bearerAuth: [] }],
  responses: {
    204: { description: "Logged out" },
    401: { description: "Missing or invalid access token", ...json(ErrorSchema) },
    429: tooManyRequests,
  },
});

registry.registerPath({
  method: "get",
  path: "/auth/me",
  tags: ["Auth"],
  summary: "Current user profile",
  security: [{ bearerAuth: [] }],
  responses: {
    200: {
      description: "Current user without password",
      ...json(UserSchema.extend({ createdAt: z.string() })),
    },
    401: { description: "Missing or invalid access token", ...json(ErrorSchema) },
    429: tooManyRequests,
  },
});
