import { describe, it, expect } from "vitest";

import { findOrphanPublicIds } from "../src/jobs/orphans.ts";
import { getPublicIdFromUrl } from "../src/utils/cloudinary.ts";

const HOUR = 60 * 60 * 1000;
const now = Date.parse("2026-12-06T12:00:00Z");
const createdAgo = (ms: number) => new Date(now - ms).toISOString();

describe("findOrphanPublicIds", () => {
  const resources = [
    { public_id: "announcements/old-orphan", created_at: createdAgo(2 * HOUR) },
    { public_id: "announcements/fresh-orphan", created_at: createdAgo(10 * 60 * 1000) },
    { public_id: "announcements/used", created_at: createdAgo(5 * HOUR) },
  ];
  const used = new Set(["announcements/used"]);

  it("returns an old image that is not in the DB", () => {
    const result = findOrphanPublicIds(resources, used, now, HOUR);
    expect(result).toEqual({ refused: false, orphans: ["announcements/old-orphan"] });
  });

  it("keeps a fresh image within the grace period", () => {
    const result = findOrphanPublicIds(resources, used, now, HOUR);
    expect(result.refused === false && result.orphans).not.toContain(
      "announcements/fresh-orphan",
    );
  });

  it("keeps an image that is used in the DB", () => {
    const result = findOrphanPublicIds(resources, used, now, HOUR);
    expect(result.refused === false && result.orphans).not.toContain(
      "announcements/used",
    );
  });

  it("refuses when the DB has no images but the folder has old ones", () => {
    const result = findOrphanPublicIds(resources, new Set(), now, HOUR);
    expect(result.refused).toBe(true);
  });

  it("does not refuse for an empty DB when all images are fresh", () => {
    const fresh = [{ public_id: "announcements/new", created_at: createdAgo(1000) }];
    expect(findOrphanPublicIds(fresh, new Set(), now, HOUR)).toEqual({
      refused: false,
      orphans: [],
    });
  });

  it("never treats an unparsable created_at as old", () => {
    const broken = [{ public_id: "announcements/broken", created_at: "not a date" }];
    expect(findOrphanPublicIds(broken, used, now, HOUR)).toEqual({
      refused: false,
      orphans: [],
    });
  });
});

describe("getPublicIdFromUrl", () => {
  const base = "https://res.cloudinary.com/demo/image/upload";

  it.each([
    ["with version", `${base}/v1712/announcements/abc.jpg`, "announcements/abc"],
    ["without version", `${base}/announcements/abc.jpg`, "announcements/abc"],
    ["nested folder", `${base}/v1/a/b/c.png`, "a/b/c"],
    ["dot in folder name", `${base}/v1/my.folder/abc.png`, "my.folder/abc"],
    ["encoded characters", `${base}/v1/announcements/%D1%84%D0%BE%D1%82%D0%BE.png`, "announcements/фото"],
  ])("parses a URL %s", (_name, url, expected) => {
    expect(getPublicIdFromUrl(url)).toBe(expected);
  });

  it.each([
    ["another host", "https://example.com/image/upload/v1/announcements/abc.jpg"],
    ["not an image upload", `https://res.cloudinary.com/demo/video/upload/v1/x.mp4`],
    ["not a URL", "not a url"],
  ])("returns null for %s", (_name, url) => {
    expect(getPublicIdFromUrl(url)).toBeNull();
  });
});
