import { checkRateLimit, getAuthKV, getUserFromRequestCookie, putUser } from "@/lib/server/auth";
import { getR2, getWorkerEnv } from "@/lib/server/kv";
import { assetUrl } from "@/lib/assets";

const MAX_SIZE = 5 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp"]);

// Magic-byte sniffing (not just the file extension) so a renamed non-image
// can't slip through as an avatar — same approach as the admin assets upload.
function detectImageMimeType(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  return null;
}

export async function POST(request: Request) {
  const authKv = await getAuthKV();
  if (!authKv) {
    return Response.json({ error: "Authentication is not configured." }, { status: 503 });
  }

  const user = await getUserFromRequestCookie(authKv, request);
  if (!user) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  // Google-auth users get their photo from Google at login — letting them
  // upload one here would just get silently overwritten on the next login
  // (see app/api/auth/google/callback/route.ts), so don't let them try.
  if (user.provider === "google") {
    return Response.json({ error: "Your profile photo is synced from Google and can't be changed here." }, { status: 409 });
  }

  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  const allowed = await checkRateLimit(authKv, `account-avatar-upload:${user.id}`, 10);
  if (!allowed) {
    return Response.json({ error: "Too many uploads. Try again in a minute." }, { status: 429 });
  }

  const originalName = decodeURIComponent(request.headers.get("x-original-name") ?? "image");
  const originalSize = Number(request.headers.get("x-original-size") ?? "0");
  const ext = (originalName.split(".").pop() ?? "").toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return Response.json({ error: "Only JPG, PNG or WEBP images are allowed." }, { status: 400 });
  }
  if (!originalSize || originalSize > MAX_SIZE) {
    return Response.json({ error: "Images must be 5 MB or smaller." }, { status: 400 });
  }

  const buffer = await request.arrayBuffer();
  if (buffer.byteLength > MAX_SIZE) {
    return Response.json({ error: "Images must be 5 MB or smaller." }, { status: 400 });
  }

  const bytes = new Uint8Array(buffer);
  const mimeType = detectImageMimeType(bytes);
  if (!mimeType) {
    return Response.json({ error: "File content does not match an allowed image format." }, { status: 400 });
  }

  const env = await getWorkerEnv();
  const bucket = getR2(env, "CUSTOM_CREATIONS_FILES");
  if (!bucket) {
    return Response.json({ error: "Upload storage is not configured." }, { status: 503 });
  }

  // Fixed key per user (no random suffix) so a re-upload replaces the old
  // photo in place instead of accumulating orphaned objects in R2.
  const storageKey = `site-assets/avatars/${user.id}.${ext}`;
  try {
    await bucket.put(storageKey, buffer, {
      httpMetadata: { contentType: mimeType },
      customMetadata: { originalName, uploadedBy: user.id },
    });
  } catch (error) {
    console.error("account avatar upload: bucket.put failed", error, ip);
    return Response.json({ error: "Could not upload the photo. Please try again." }, { status: 500 });
  }

  // Bust the long-lived immutable cache on /api/assets/* (same storage key
  // every re-upload means the old cached bytes would otherwise stick around
  // for a year) by embedding a cache-busting query the <img> tag can reuse.
  const url = `${assetUrl(storageKey)}?v=${Date.now()}`;

  user.avatarUrl = url;
  await putUser(authKv, user);

  return Response.json({ avatarUrl: url });
}
