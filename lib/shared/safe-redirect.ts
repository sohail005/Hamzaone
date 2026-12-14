// "//evil.com" and "/\evil.com" both pass a bare startsWith("/") check but
// are protocol-relative URLs browsers will follow off-site — require a
// single leading slash followed by a non-slash, non-backslash character.
// Shared by both server redirects (e.g. the Google OAuth callback) and
// client-side navigation (e.g. the post-login redirect) so every consumer
// of a user-supplied "next" path uses the same guard.
export function isSafeNextPath(value: unknown): value is string {
  return typeof value === "string" && /^\/(?!\/|\\)/.test(value);
}
