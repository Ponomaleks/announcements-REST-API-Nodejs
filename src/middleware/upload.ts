import fs from "node:fs/promises";
import multer from "multer";
import createHttpError from "http-errors";
import type { Request, Response, NextFunction } from "express";

import logger from "../logger.ts";

export const upload = multer({
  dest: "uploads/",
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (!file.mimetype.startsWith("image/")) {
      return callback(createHttpError(400, "Only image files are allowed"));
    }
    callback(null, true);
  },
});

export const removeTempFile = (path: string) =>
  fs.unlink(path).catch((err) => {
    if (err.code !== "ENOENT") {
      logger.warn({ err, path }, "Temp file cleanup failed");
    }
  });

export const handleImageField = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  req.body ??= {};
  delete req.body.hasImage;

  if (req.file) {
    req.body.hasImage = true;
    const { path } = req.file;
    res.on("close", () => removeTempFile(path));
  }
  next();
};
