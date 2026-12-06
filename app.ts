import "dotenv/config";
import express from "express";
import type { NextFunction, Request, Response } from "express";
import swaggerUi from "swagger-ui-express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import cors from "cors";
import createHttpError from "http-errors";
import { pinoHttp } from "pino-http";
import multer from "multer";

import logger from "./src/logger.ts";
import { generateOpenApiDocument } from "./src/openapi.ts";
import "./src/docs/auth.docs.ts";
import "./src/docs/announcements.docs.ts";
import authRouter from "./src/routes/auth.routes.ts";
import announcementsRouter from "./src/routes/announcements.routes.ts";
import { scheduleOrphanImagesCleanup } from "./src/jobs/cleanup-orphan-images.ts";

const app = express();

const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

if (allowedOrigins.length === 0) {
  logger.warn("ALLOWED_ORIGINS is empty: all browser requests with Origin will be rejected");
}

// First middleware: logs every request, including ones rejected by CORS
app.use(
  pinoHttp({
    logger,
    serializers: {
      req: (req) => ({ id: req.id, method: req.method, url: req.url }),
      res: (res) => ({ statusCode: res.statusCode }),
    },
    customLogLevel: (_req, res, err) => {
      if (err || res.statusCode >= 500) return "error";
      if (res.statusCode >= 400) return "warn";
      return "info";
    },
  }),
);
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      // Requests without Origin (curl, Postman, server-to-server) are allowed
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      callback(createHttpError(403, "Not allowed by CORS"));
    },
    methods: ["GET", "POST", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 86400,
  }),
);
app.use(express.json());
app.use(cookieParser());
const openApiDocument = generateOpenApiDocument();
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

app.use('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: "ok" });
});

app.use('/auth', authRouter);
app.use('/announcements', announcementsRouter);

// 404 Not Found handler - must be after all routes (pino-http logs it as warn)
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: "Not found" });
});

// Error handling middleware: 4xx -> warn, 500 -> error with stack
app.use((err: any, req: Request, res: Response, _next: NextFunction) => {
  if (err.type === "entity.parse.failed") {
    req.log.warn({ err: err.message, status: 400 }, "Request failed");
    return res.status(400).json({
      error: "Validation failed",
      details: {
        body: ["Invalid JSON format in request body"],
      },
    });
  }

  // LIMIT_FILE_SIZE, LIMIT_UNEXPECTED_FILE, etc.
  if (err instanceof multer.MulterError) {
    req.log.warn({ err: err.message, code: err.code, status: 400 }, "Request failed");
    return res.status(400).json({ error: err.message });
  }

  if (err.status && err.status >= 400 && err.status < 500) {
    req.log.warn({ err: err.message, status: err.status }, "Request failed");
    return res.status(err.status).json({ error: err.message });
  }

  const logPrismaError = (status: number) =>
    req.log.warn(
      { err: err.message, status, code: err.code, meta: err.meta },
      "Request failed",
    );

  if (err.code === "P2025") {
    logPrismaError(404);
    return res.status(404).json({ error: "Resource not found" });
  }

  if (err.code === "P2002") {
    logPrismaError(409);
    return res.status(409).json({ error: "Unique constraint violation" });
  }

  if (err.code === "P2003") {
    logPrismaError(400);
    return res.status(400).json({ error: "Foreign key constraint failed" });
  }

  req.log.error(err);
  res.status(500).json({ error: "Internal server error" });
});

const PORT = process.env.PORT || 3000;

// Vitest imports app for supertest: no real server and no cron there
if (!process.env.VITEST) {
  app.listen(PORT, () => {
    logger.info(
      `Server is running on port ${PORT}: http://localhost:${PORT}/api-docs`,
    );
  });
  scheduleOrphanImagesCleanup();
}

export default app;
