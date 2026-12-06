/** FastAPI's `detail` message from an error body, or the fallback for validation and network errors. */
export function apiErrorMessage(
  error: unknown,
  fallback = "Something went wrong. Please try again.",
): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "detail" in error &&
    typeof error.detail === "string"
  ) {
    return error.detail;
  }
  return fallback;
}

/** A redirect target from the URL, accepted only if it stays on this site. */
export function safeRedirectPath(
  next: string | null,
  fallback = "/account",
): string {
  return next?.startsWith("/") && !next.startsWith("//") ? next : fallback;
}
