import { v2 as cloudinary } from "cloudinary";

const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } =
  process.env;

cloudinary.config({
  cloud_name: CLOUDINARY_CLOUD_NAME,
  api_key: CLOUDINARY_API_KEY,
  api_secret: CLOUDINARY_API_SECRET,
});

// Separate folder per environment; trim slashes, empty -> "announcements"
export const CLOUDINARY_FOLDER =
  (process.env.CLOUDINARY_FOLDER ?? "").replace(/^\/+|\/+$/g, "") ||
  "announcements";

// Throws on use, not on import: the app and tests must work without Cloudinary
export const uploadToCloudinary = async (path: string): Promise<string> => {
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new Error(
      "Missing CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY or CLOUDINARY_API_SECRET",
    );
  }
  const result = await cloudinary.uploader.upload(path, {
    folder: CLOUDINARY_FOLDER,
  });
  return result.secure_url;
};
