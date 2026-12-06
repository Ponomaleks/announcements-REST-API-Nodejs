import { z } from "zod";
import { Category } from "../../generated/prisma/client.ts";

export const createAnnouncementSchema = z.object({
  title: z.string().min(5).max(50),
  description: z.string().min(10),
  price: z.coerce.number().positive(),
  category: z.enum(Category),
});

export type CreateAnnouncementBody = z.infer<typeof createAnnouncementSchema>;

export const updateAnnouncementSchema = createAnnouncementSchema
  .partial()
  .extend({ hasImage: z.literal(true).optional() })
  .refine(
    (data) => {
      return Object.keys(data).length > 0;
    },
    {
      error: "At least one field must be provided",
    },
  );

export const getAnnouncementsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  sort: z.enum(["newest", "oldest"]).default("newest"),
  search: z.string().trim().optional()
});

export type GetAnnouncementsQuery = z.infer<typeof getAnnouncementsQuerySchema>;


export const announcementParamsSchema = z.object({
  id: z.coerce.number().int().positive()
})

export type AnnouncementParams = {
  id: z.infer<typeof announcementParamsSchema>["id"]
}