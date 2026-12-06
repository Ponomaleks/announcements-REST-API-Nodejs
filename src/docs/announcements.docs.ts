import { z } from "zod";

import { registry } from "../openapi.ts";
import {
  createAnnouncementSchema,
  getAnnouncementsQuerySchema,
  announcementParamsSchema,
} from "../validators/announcements.validator.ts";
import { UserSchema, ErrorSchema, ValidationErrorSchema } from "./auth.docs.ts";

const AnnouncementSchema = registry.register(
  "Announcement",
  createAnnouncementSchema.extend({
    id: z.number().int(),
    createdAt: z.string(),
    updatedAt: z.string(),
    imageUrl: z.string().nullable(),
    user: UserSchema,
  }),
);

const AnnouncementListSchema = z.object({
  data: z.array(AnnouncementSchema),
  pagination: z.object({
    total: z.number().int(),
    page: z.number().int(),
    totalPages: z.number().int(),
    perPage: z.number().int(),
  }),
});

const json = <T extends z.ZodType>(schema: T) => ({
  content: { "application/json": { schema } },
});

// zod-to-openapi has no file type: format "binary" gives a file picker in Swagger UI
const imageField = {
  image: z
    .string()
    .openapi({ type: "string", format: "binary", description: "Image file (image/*, up to 5 MB)" })
    .optional(),
};

// Same fields as JSON or as multipart/form-data with an optional image
const jsonOrMultipart = <T extends z.ZodObject>(schema: T) => ({
  content: {
    "application/json": { schema },
    "multipart/form-data": { schema: schema.extend(imageField) },
  },
});

const unauthorized = {
  description: "Missing or invalid access token",
  ...json(ErrorSchema),
};
const notFound = { description: "Announcement not found", ...json(ErrorSchema) };
const forbidden = {
  description: "Announcement belongs to another user (Access denied)",
  ...json(ErrorSchema),
};
const validationFailed = {
  description: "Validation failed",
  ...json(ValidationErrorSchema),
};
const invalidBodyOrFile = {
  description:
    "Validation failed, or invalid image: not image/*, larger than 5 MB, file field other than `image`",
  ...json(z.union([ValidationErrorSchema, ErrorSchema])),
};

registry.registerPath({
  method: "get",
  path: "/announcements",
  tags: ["Announcements"],
  summary: "List announcements (10 per page) with search by title and sorting",
  request: { query: getAnnouncementsQuerySchema },
  responses: {
    200: { description: "Page of announcements", ...json(AnnouncementListSchema) },
    400: validationFailed,
  },
});

registry.registerPath({
  method: "get",
  path: "/announcements/{id}",
  tags: ["Announcements"],
  summary: "Get an announcement with its author",
  request: { params: announcementParamsSchema },
  responses: {
    200: { description: "Announcement", ...json(AnnouncementSchema) },
    400: validationFailed,
    404: notFound,
  },
});

registry.registerPath({
  method: "post",
  path: "/announcements",
  tags: ["Announcements"],
  summary: "Create an announcement (author is taken from the token)",
  security: [{ bearerAuth: [] }],
  request: { body: jsonOrMultipart(createAnnouncementSchema) },
  responses: {
    201: { description: "Created announcement", ...json(AnnouncementSchema) },
    400: invalidBodyOrFile,
    401: unauthorized,
  },
});

registry.registerPath({
  method: "patch",
  path: "/announcements/{id}",
  tags: ["Announcements"],
  summary: "Partially update own announcement (at least one field or an image)",
  security: [{ bearerAuth: [] }],
  request: {
    params: announcementParamsSchema,
    body: jsonOrMultipart(createAnnouncementSchema.partial()),
  },
  responses: {
    200: { description: "Updated announcement", ...json(AnnouncementSchema) },
    400: invalidBodyOrFile,
    401: unauthorized,
    403: forbidden,
    404: notFound,
  },
});

registry.registerPath({
  method: "delete",
  path: "/announcements/{id}",
  tags: ["Announcements"],
  summary: "Delete own announcement",
  security: [{ bearerAuth: [] }],
  request: { params: announcementParamsSchema },
  responses: {
    204: { description: "Deleted, no content" },
    400: validationFailed,
    401: unauthorized,
    403: forbidden,
    404: notFound,
  },
});
