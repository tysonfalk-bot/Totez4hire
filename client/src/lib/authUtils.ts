export function isUnauthorizedError(error: Error): boolean {
  return (error as any)?.status === 401;
}

/** Only allow same-site relative redirects (prevents open redirects). */
export function safeNext(defaultPath = "/"): string {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : defaultPath;
}
