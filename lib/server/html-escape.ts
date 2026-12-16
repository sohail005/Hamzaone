// Email templates interpolate customer-controlled strings (name, project
// name, item names) directly into HTML sent via Resend — without this, a
// customer setting their name to e.g. `<img src=x onerror=...>` at checkout
// or on a custom-creation request gets that markup emailed verbatim to
// whoever opens it (admin or the customer themselves).
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
