import cron from "node-cron";

import prisma from "../../prisma/client.ts";
import logger from "../logger.ts";
import {
  cloudinary,
  CLOUDINARY_FOLDER,
  getPublicIdFromUrl,
  isCloudinaryConfigured,
} from "../utils/cloudinary.ts";
import { findOrphanPublicIds, type CloudinaryResource } from "./orphans.ts";

const GRACE_MS = 60 * 60 * 1000;
// Admin API: up to 500 resources per page, up to 100 public_ids per delete
const PAGE_SIZE = 500;
const DELETE_BATCH_SIZE = 100;

export const listFolderResources = async (): Promise<CloudinaryResource[]> => {
  const resources: CloudinaryResource[] = [];
  let nextCursor: string | undefined;
  do {
    const page = await cloudinary.api.resources({
      type: "upload",
      resource_type: "image",
      // Trailing slash: "announcements/" does not match "announcements-old/"
      prefix: `${CLOUDINARY_FOLDER}/`,
      max_results: PAGE_SIZE,
      next_cursor: nextCursor,
    });
    resources.push(...page.resources);
    nextCursor = page.next_cursor;
  } while (nextCursor);
  return resources;
};

// null if some imageUrl cannot be parsed: a live image would look like an orphan
export const getUsedPublicIds = async (): Promise<Set<string> | null> => {
  const announcements = await prisma.announcement.findMany({
    where: { imageUrl: { not: null } },
    select: { id: true, imageUrl: true },
  });

  const used = new Set<string>();
  for (const { id, imageUrl } of announcements) {
    const publicId = getPublicIdFromUrl(imageUrl!);
    if (!publicId) {
      logger.error(
        { announcementId: id, imageUrl },
        "Orphan images cleanup aborted: cannot parse imageUrl",
      );
      return null;
    }
    used.add(publicId);
  }
  return used;
};

export const cleanupOrphanImages = async () => {
  try {
    const resources = await listFolderResources();
    const used = await getUsedPublicIds();
    if (!used) return;

    const result = findOrphanPublicIds(resources, used, Date.now(), GRACE_MS);
    if (result.refused) {
      logger.warn(
        { folder: CLOUDINARY_FOLDER, checked: resources.length },
        `Orphan images cleanup aborted: ${result.reason}`,
      );
      return;
    }

    let deleted = 0;
    for (let i = 0; i < result.orphans.length; i += DELETE_BATCH_SIZE) {
      const batch = result.orphans.slice(i, i + DELETE_BATCH_SIZE);
      const response = await cloudinary.api.delete_resources(batch);
      deleted += Object.values(response.deleted ?? {}).filter(
        (status) => status === "deleted",
      ).length;
    }

    logger.info(
      { folder: CLOUDINARY_FOLDER, checked: resources.length, deleted },
      "Orphan images cleanup finished",
    );
  } catch (err) {
    // A failed run must not crash the process: the next run will retry
    logger.error({ err }, "Orphan images cleanup failed");
  }
};

// Opt-in: the job deletes files from Cloudinary, so it runs only when CLEANUP_CRON is set
export const scheduleOrphanImagesCleanup = () => {
  const expression = process.env.CLEANUP_CRON;
  if (!expression) {
    logger.info("CLEANUP_CRON is not set: orphan images cleanup is disabled");
    return;
  }

  if (!isCloudinaryConfigured()) {
    logger.warn("Cloudinary is not configured: orphan images cleanup is not scheduled");
    return;
  }

  // cron.schedule throws on an invalid expression: it would crash the start
  if (!cron.validate(expression)) {
    logger.error(
      { expression },
      "Invalid CLEANUP_CRON: orphan images cleanup is not scheduled",
    );
    return;
  }

  cron.schedule(expression, cleanupOrphanImages, {
    name: "cleanup-orphan-images",
    noOverlap: true,
    timezone: "Europe/Kyiv",
  });
  logger.info({ expression }, "Orphan images cleanup scheduled");
};
