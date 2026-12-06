// Pure logic without prisma/Cloudinary imports: unit-tested without DB and .env

export type CloudinaryResource = {
  public_id: string;
  created_at: string;
};

export type OrphansResult =
  | { refused: false; orphans: string[] }
  | { refused: true; reason: string };

// Orphan = not referenced in the DB and older than graceMs.
// The grace period protects uploads whose DB record is not saved yet.
export const findOrphanPublicIds = (
  resources: CloudinaryResource[],
  usedPublicIds: Set<string>,
  now: number,
  graceMs: number,
): OrphansResult => {
  // Unparsable created_at -> NaN -> never treated as old
  const oldResources = resources.filter(
    (resource) => now - Date.parse(resource.created_at) > graceMs,
  );

  // Empty DB with old images in the folder: likely a reset DB or another
  // environment using the same folder, not "everything is an orphan"
  if (usedPublicIds.size === 0 && oldResources.length > 0) {
    return {
      refused: true,
      reason: "No images in the DB, but the Cloudinary folder is not empty",
    };
  }

  return {
    refused: false,
    orphans: oldResources
      .filter((resource) => !usedPublicIds.has(resource.public_id))
      .map((resource) => resource.public_id),
  };
};
