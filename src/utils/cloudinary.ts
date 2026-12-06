import { v2 as cloudinary } from "cloudinary";
import type { Logger } from "pino";

import logger from "../logger.ts";

const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } =
  process.env;

cloudinary.config({
  cloud_name: CLOUDINARY_CLOUD_NAME,
  api_key: CLOUDINARY_API_KEY,
  api_secret: CLOUDINARY_API_SECRET,
});

export { cloudinary };

export const isCloudinaryConfigured = () =>
  Boolean(CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET);

// Separate folder per environment; trim slashes, empty -> "announcements"
export const CLOUDINARY_FOLDER =
  (process.env.CLOUDINARY_FOLDER ?? "").replace(/^\/+|\/+$/g, "") ||
  "announcements";

// Throws on use, not on import: the app and tests must work without Cloudinary
export const uploadToCloudinary = async (path: string): Promise<string> => {
  if (!isCloudinaryConfigured()) {
    throw new Error(
      "Missing CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY or CLOUDINARY_API_SECRET",
    );
  }
  const result = await cloudinary.uploader.upload(path, {
    folder: CLOUDINARY_FOLDER,
  });
  return result.secure_url;
};

// https://res.cloudinary.com/<cloud>/image/upload/v1712/announcements/abc.jpg -> announcements/abc
// Not a Cloudinary upload URL -> null (URLs with transformations are not supported)
export const getPublicIdFromUrl = (url: string): string | null => {
  const marker = "/image/upload/";
  try {
    const { hostname, pathname } = new URL(url);
    const index = pathname.indexOf(marker);
    if (hostname !== "res.cloudinary.com" || index === -1) return null;

    const publicId = pathname
      .slice(index + marker.length)
      .replace(/^v\d+\//, "")
      .replace(/\.[^./]+$/, "");
    return publicId ? decodeURIComponent(publicId) : null;
  } catch {
    return null;
  }
};

// Never throws: the DB is the source of truth, a leftover file is removed by the cleanup job
export const deleteFromCloudinary = async (
  url: string,
  log: Logger = logger,
): Promise<boolean> => {
  const publicId = getPublicIdFromUrl(url);
  if (!publicId) {
    log.warn({ url }, "Image delete skipped: not a Cloudinary URL");
    return false;
  }
  try {
    const { result } = await cloudinary.uploader.destroy(publicId);
    if (result !== "ok") {
      log.warn({ publicId, result }, "Image delete failed");
      return false;
    }
    return true;
  } catch (err) {
    log.warn({ err, publicId }, "Image delete failed");
    return false;
  }
};
