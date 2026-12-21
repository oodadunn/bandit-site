export interface AdminBlogListPost {
  status: string;
  created_at?: string | null;
  published_at?: string | null;
}

/** Drafts first, then published, then anything else (rejected, archived, …). */
function statusRank(status: string): number {
  if (status === "draft") return 0;
  if (status === "published") return 1;
  return 2;
}

function timestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
}

/** Newest first. Missing or invalid timestamps sort after real ones. */
function compareNewestFirst(a: string | null | undefined, b: string | null | undefined): number {
  const left = timestamp(a);
  const right = timestamp(b);
  if (left === null && right === null) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return right - left;
}

/**
 * Admin blog list order:
 * 1. drafts, newest `created_at` first
 * 2. published posts, newest `published_at` first
 * 3. every other status, newest `created_at` first
 *
 * Other statuses stay below drafts so a rejected or archived row cannot
 * sit above work that still needs publishing.
 */
export function sortAdminBlogPosts<T extends AdminBlogListPost>(posts: readonly T[]): T[] {
  return [...posts].sort((a, b) => {
    const rank = statusRank(a.status) - statusRank(b.status);
    if (rank !== 0) return rank;
    if (a.status === "published") {
      return compareNewestFirst(a.published_at, b.published_at);
    }
    return compareNewestFirst(a.created_at, b.created_at);
  });
}

const publishedDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

/** `Dec 21, 2026`, or null when the timestamp is missing or unparseable. */
export function formatAdminPublishedDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return publishedDateFormatter.format(date);
}
