import { type Request, type Response } from "express";

import {
  type GetAnnouncementsQuery,
  type AnnouncementParams,
  type CreateAnnouncementBody,
} from "./../validators/announcements.validator.ts";

import prisma from "../../prisma/client.ts";
import { uploadToCloudinary, deleteFromCloudinary } from "../utils/cloudinary.ts";
import { removeTempFile } from "../middleware/upload.ts";

type ParamsLocals = { params: AnnouncementParams };

const PER_PAGE = 10;

const uploadImage = async (req: Request): Promise<string | undefined> => {
  if (!req.file) return undefined;
  try {
    const imageUrl = await uploadToCloudinary(req.file.path);
    req.log.info({ userId: req.user!.id, imageUrl }, "Image uploaded");
    return imageUrl;
  } finally {
    await removeTempFile(req.file.path);
  }
};

// Response shape: author as a nested `user` object instead of `userId`
const withAuthor = {
  omit: { userId: true },
  include: {
    user: {
      select: { id: true, username: true, email: true, name: true },
    },
  },
} as const;

export const getAnnouncements = async (
  _req: Request,
  res: Response<unknown, { query: GetAnnouncementsQuery }>,
) => {
  const { page = 1, sort = "newest", search } = res.locals.query;
  const skip = (page - 1) * PER_PAGE;

  const where = search
    ? { title: { contains: search, mode: "insensitive" as const } }
    : {};

  const [data, total] = await Promise.all([
    prisma.announcement.findMany({
      ...withAuthor,
      where,
      skip,
      take: PER_PAGE,
      orderBy: {
        createdAt: sort === "oldest" ? "asc" : "desc",
      },
    }),
    prisma.announcement.count({ where }),
  ]);
  const totalPages = Math.ceil(total / PER_PAGE);

  res.json({
    data,
    pagination: {
      total,
      page,
      totalPages,
      perPage: PER_PAGE,
    },
  });
};

export const getAnnouncementById = async (
  _req: Request,
  res: Response<unknown, ParamsLocals>,
) => {
  const { id } = res.locals.params;
  const announcement = await prisma.announcement.findUnique({
    ...withAuthor,
    where: { id },
  });
  if (!announcement) {
    return res.status(404).json({ error: "Announcement not found" });
  }
  res.json(announcement);
};

export const createAnnouncement = async (
  req: Request<{}, unknown, CreateAnnouncementBody>,
  res: Response,
) => {
  const { id: userId } = req.user!;
  const imageUrl = await uploadImage(req);
  const newAnnouncement = await prisma.announcement.create({
    ...withAuthor,
    data: {
      ...req.body,
      imageUrl,
      userId,
    },
  });
  req.log.info(
    { announcementId: newAnnouncement.id, userId },
    "Announcement created",
  );
  res.status(201).json(newAnnouncement);
};

const checkOwnership = async (
  req: Request,
  res: Response<unknown, ParamsLocals>,
) => {
  const { id } = res.locals.params;
  const announcement = await prisma.announcement.findUnique({
    where: { id },
    select: { userId: true, imageUrl: true },
  });
  if (!announcement) {
    res.status(404).json({ error: "Announcement not found" });
    return null;
  }
  if (announcement.userId !== req.user!.id) {
    res.status(403).json({ error: "Access denied" });
    return null;
  }
  return announcement;
};

// Called after the DB change (if the DB fails, it still points to a working image)
// and after the response: never throws, so it is safe to run without await
const deleteImage = async (
  req: Request,
  announcementId: number,
  imageUrl: string | null,
) => {
  if (!imageUrl) return;
  if (await deleteFromCloudinary(imageUrl, req.log)) {
    req.log.info({ announcementId, imageUrl }, "Image deleted");
  }
};

export const updateAnnouncementById = async (
  req: Request,
  res: Response<unknown, ParamsLocals>,
) => {
  const announcement = await checkOwnership(req, res);
  if (!announcement) return;

  const { id } = res.locals.params;
  const { hasImage, ...fields } = req.body;
  const imageUrl = await uploadImage(req);

  const updatedAnnouncement = await prisma.announcement.update({
    ...withAuthor,
    where: { id },
    data: { ...fields, imageUrl },
  });

  res.json(updatedAnnouncement);

  if (imageUrl && announcement.imageUrl !== imageUrl) {
    void deleteImage(req, id, announcement.imageUrl);
  }
};

export const deleteAnnouncementById = async (
  req: Request,
  res: Response<unknown, ParamsLocals>,
) => {
  const announcement = await checkOwnership(req, res);
  if (!announcement) return;

  const { id } = res.locals.params;
  await prisma.announcement.delete({
    where: { id },
  });

  res.status(204).end();

  void deleteImage(req, id, announcement.imageUrl);
};
