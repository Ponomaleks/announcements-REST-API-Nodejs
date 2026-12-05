import { Router } from "express";
import { validateBody, validateParams, validateQuery } from "../middleware/validate.ts";
import authenticate from "../middleware/authenticate.ts";

import { createAnnouncementSchema, updateAnnouncementSchema, announcementParamsSchema, getAnnouncementsQuerySchema } from "../validators/announcements.validator.ts";
import { createAnnouncement, getAnnouncements, getAnnouncementById, updateAnnouncementById, deleteAnnouncementById } from "../controllers/announcements.controller.ts";

const announcementsRouter = Router();

announcementsRouter.post("/", authenticate, validateBody(createAnnouncementSchema), createAnnouncement);

announcementsRouter.get("/", validateQuery(getAnnouncementsQuerySchema), getAnnouncements);

announcementsRouter.get("/:id", validateParams(announcementParamsSchema), getAnnouncementById);

announcementsRouter.patch("/:id", authenticate, validateParams(announcementParamsSchema), validateBody(updateAnnouncementSchema), updateAnnouncementById);

announcementsRouter.delete("/:id", authenticate, validateParams(announcementParamsSchema), deleteAnnouncementById);

export default announcementsRouter;