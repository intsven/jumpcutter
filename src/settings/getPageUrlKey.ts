/**
 * Returns the page URL key used for per-page enable/disable (enabledPageUrls).
 * Uses origin + pathname + search (excludes hash) so that:
 * - Different query params are treated as different pages
 * - Hash fragments are ignored (they don't affect content)
 */
let cachedUrlKey: string | undefined;

export function setCachedUrlKey(key: string) {
  cachedUrlKey = key;
}

export function getPageUrlKey(url?: string): string {
  if (url) {
    const u = new URL(url);
    return u.origin + u.pathname + u.search;
  }
  if (cachedUrlKey) {
    return cachedUrlKey;
  }
  return location.origin + location.pathname + location.search;
}
