import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatAdminPublishedDate, sortAdminBlogPosts } from "../lib/admin-blog";

describe("sortAdminBlogPosts", () => {
  it("puts drafts first, then published, and keeps other statuses below both", () => {
    const posts = [
      { id: "rej", status: "rejected", created_at: "2026-12-21T18:00:00.000Z", published_at: null },
      { id: "pub-old", status: "published", created_at: "2026-12-01T00:00:00.000Z", published_at: "2026-12-02T00:00:00.000Z" },
      { id: "draft-old", status: "draft", created_at: "2026-12-10T00:00:00.000Z", published_at: null },
      { id: "archived", status: "archived", created_at: "2026-12-21T20:00:00.000Z", published_at: null },
      { id: "pub-new", status: "published", created_at: "2026-11-01T00:00:00.000Z", published_at: "2026-12-20T00:00:00.000Z" },
      { id: "draft-new", status: "draft", created_at: "2026-12-21T12:00:00.000Z", published_at: null },
      { id: "pending", status: "pending", created_at: "2026-12-21T21:00:00.000Z", published_at: null },
    ];

    const ordered = sortAdminBlogPosts(posts).map((post) => post.id);

    assert.deepEqual(ordered, [
      "draft-new",
      "draft-old",
      "pub-new",
      "pub-old",
      "pending",
      "archived",
      "rej",
    ]);
  });

  it("orders published posts by published_at, not created_at", () => {
    const ordered = sortAdminBlogPosts([
      { id: "early-live", status: "published", created_at: "2026-12-20T00:00:00.000Z", published_at: "2026-12-18T00:00:00.000Z" },
      { id: "late-live", status: "published", created_at: "2026-12-01T00:00:00.000Z", published_at: "2026-12-21T00:00:00.000Z" },
    ]).map((post) => post.id);

    assert.deepEqual(ordered, ["late-live", "early-live"]);
  });

  it("does not mutate the input list", () => {
    const posts = [
      { id: "b", status: "published", created_at: "2026-12-02T00:00:00.000Z", published_at: "2026-12-02T00:00:00.000Z" },
      { id: "a", status: "draft", created_at: "2026-12-03T00:00:00.000Z", published_at: null },
    ];
    const snapshot = posts.map((post) => post.id);

    sortAdminBlogPosts(posts);

    assert.deepEqual(posts.map((post) => post.id), snapshot);
  });
});

describe("formatAdminPublishedDate", () => {
  it("formats a timestamp as a UTC calendar date", () => {
    assert.equal(formatAdminPublishedDate("2026-12-21T22:23:00.000Z"), "Dec 21, 2026");
  });

  it("returns null for missing or invalid timestamps", () => {
    assert.equal(formatAdminPublishedDate(null), null);
    assert.equal(formatAdminPublishedDate(undefined), null);
    assert.equal(formatAdminPublishedDate("not-a-date"), null);
  });
});
