"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ImageIcon, RefreshCw, Loader2, CheckCircle2, AlertCircle, Wand2, CreditCard, ExternalLink, Send } from "lucide-react";
import { formatAdminPublishedDate, sortAdminBlogPosts } from "@/lib/admin-blog";

/**
 * Detect Gemini "billing required" 429s.
 *
 * The API returns a verbose JSON envelope (`Gemini API error 429: { ... }`) that
 * looks awful when dumped onto a post card. We sniff for the signature strings
 * and surface a single friendly sentence instead. Returns `null` if the error
 * is not a quota/billing block.
 */
function detectQuotaError(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const lower = raw.toLowerCase();
  const isQuota =
    lower.includes('"code": 429') ||
    lower.includes("error 429") ||
    lower.includes("quota") ||
    lower.includes("rate-limits") ||
    lower.includes("free_tier_requests");
  return isQuota ? "Billing required — enable on Google Cloud" : null;
}

/** Same idea, but for the bootstrap/asset paths. Used only for the banner. */
function isQuotaError(raw: string | undefined | null): boolean {
  return detectQuotaError(raw) !== null;
}

interface Post {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: string;
  status: string;
  image_url: string | null;
  published_at: string | null;
  created_at?: string | null;
}

interface PageAsset {
  slug: string;
  display_name: string;
  prompt: string;
  url: string | null;
  updated_at: string | null;
}

export default function AdminBlogPage() {
  const router = useRouter();
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [posts, setPosts] = useState<Post[]>([]);
  const [assets, setAssets] = useState<PageAsset[]>([]);
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [results, setResults] = useState<Record<string, { ok: boolean; msg: string }>>({});
  const [publishing, setPublishing] = useState<Record<string, boolean>>({});
  const [publishResults, setPublishResults] = useState<Record<string, { ok: boolean; msg: string }>>({});
  const [assetBusy, setAssetBusy] = useState<Record<string, boolean>>({});
  const [assetResults, setAssetResults] = useState<Record<string, { ok: boolean; msg: string }>>({});
  const [bootstrapBusy, setBootstrapBusy] = useState(false);
  const [bootstrapResult, setBootstrapResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [rekeyBusy, setRekeyBusy] = useState(false);
  const [rekeyResult, setRekeyResult] = useState<{ ok: boolean; msg: string } | null>(null);
  const [imageGenModel, setImageGenModel] = useState<string | null>(null);

  // Auth check (mirrors /admin/dashboard pattern)
  useEffect(() => {
    fetch("/api/admin/auth")
      .then((r) => setAuthed(r.ok))
      .catch(() => setAuthed(false));
  }, []);

  useEffect(() => {
    if (authed !== true) return;
    fetch("/api/admin/blog-posts")
      .then((r) => r.json())
      .then((d) => {
        setPosts(sortAdminBlogPosts(d.posts ?? []));
        setImageGenModel(typeof d.imageGenModel === "string" ? d.imageGenModel : null);
      })
      .catch(() => setPosts([]));
    fetch("/api/admin/page-assets")
      .then((r) => r.json())
      .then((d) => setAssets(d.assets ?? []))
      .catch(() => setAssets([]));
  }, [authed]);

  const generateAsset = async (slug: string) => {
    setAssetBusy((b) => ({ ...b, [slug]: true }));
    setAssetResults((r) => { const n = { ...r }; delete n[slug]; return n; });
    try {
      const r = await fetch("/api/admin/generate-header-asset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug }),
      });
      const d = await r.json();
      if (d.ok) {
        setAssetResults((res) => ({ ...res, [slug]: { ok: true, msg: "Generated" } }));
        setAssets((list) => list.map((a) => a.slug === slug ? { ...a, url: d.url, updated_at: new Date().toISOString() } : a));
      } else {
        setAssetResults((res) => ({ ...res, [slug]: { ok: false, msg: d.error ?? "Failed" } }));
      }
    } catch (e: any) {
      setAssetResults((res) => ({ ...res, [slug]: { ok: false, msg: e.message } }));
    } finally {
      setAssetBusy((b) => ({ ...b, [slug]: false }));
    }
  };

  if (authed === null) {
    return (
      <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center text-gray-400">
        Loading…
      </div>
    );
  }
  if (authed === false) {
    if (typeof window !== "undefined") router.replace("/admin");
    return null;
  }

  const publish = async (postId: string) => {
    setPublishing((b) => ({ ...b, [postId]: true }));
    setPublishResults((r) => {
      const next = { ...r };
      delete next[postId];
      return next;
    });

    try {
      const r = await fetch("/api/admin/publish-post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId }),
      });
      let d: { ok?: boolean; error?: string; post?: { published_at?: unknown } } = {};
      try {
        d = await r.json();
      } catch {
        setPublishResults((res) => ({ ...res, [postId]: { ok: false, msg: "Publish failed" } }));
        return;
      }
      if (r.ok && d.ok) {
        const publishedAt = typeof d.post?.published_at === "string" ? d.post.published_at : new Date().toISOString();
        setPublishResults((res) => ({ ...res, [postId]: { ok: true, msg: "Published" } }));
        setPosts((ps) =>
          sortAdminBlogPosts(
            ps.map((p) =>
              p.id === postId ? { ...p, status: "published", published_at: publishedAt } : p
            )
          )
        );
      } else {
        setPublishResults((res) => ({
          ...res,
          [postId]: { ok: false, msg: d.error ?? "Failed to publish" },
        }));
      }
    } catch (e: any) {
      setPublishResults((res) => ({ ...res, [postId]: { ok: false, msg: e.message } }));
    } finally {
      setPublishing((b) => ({ ...b, [postId]: false }));
    }
  };

  const generate = async (postId: string, regen: boolean) => {
    setBusy((b) => ({ ...b, [postId]: true }));
    setResults((r) => {
      const next = { ...r };
      delete next[postId];
      return next;
    });

    try {
      const r = await fetch("/api/admin/generate-post-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId, trigger: "manual" }),
      });
      const d = await r.json();
      if (d.ok) {
        setResults((res) => ({ ...res, [postId]: { ok: true, msg: regen ? "Regenerated" : "Generated" } }));
        setPosts((ps) => ps.map((p) => (p.id === postId ? { ...p, image_url: d.imageUrl } : p)));
      } else {
        setResults((res) => ({ ...res, [postId]: { ok: false, msg: d.error ?? "Failed" } }));
      }
    } catch (e: any) {
      setResults((res) => ({ ...res, [postId]: { ok: false, msg: e.message } }));
    } finally {
      setBusy((b) => ({ ...b, [postId]: false }));
    }
  };

  // Re-run the chroma keyer on every existing header asset (no Gemini call).
  // Used to fix images whose original generation didn't produce transparent
  // backgrounds — e.g. when Gemini painted a flat green wall that slipped
  // through the old RGB-distance keyer.
  const rekeyAll = async () => {
    setRekeyBusy(true);
    setRekeyResult(null);
    try {
      const r = await fetch("/api/admin/rekey-header-asset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const d = await r.json();
      const ok = d.ok;
      const okCount = (d.results ?? []).filter((x: any) => x.ok).length;
      const total = (d.results ?? []).length;
      setRekeyResult({ ok, msg: `Re-keyed ${okCount}/${total} assets` });
      // Refresh the asset list so the new URLs + thumbnails show up
      fetch("/api/admin/page-assets")
        .then((r) => r.json())
        .then((d) => setAssets(d.assets ?? []))
        .catch(() => {});
    } catch (e: any) {
      setRekeyResult({ ok: false, msg: e.message });
    } finally {
      setRekeyBusy(false);
    }
  };

  const bootstrap = async () => {
    setBootstrapBusy(true);
    setBootstrapResult(null);
    try {
      const r = await fetch("/api/admin/bootstrap-references", { method: "POST" });
      const d = await r.json();
      if (d.ok) {
        setBootstrapResult({ ok: true, msg: "References uploaded to Supabase Storage" });
      } else {
        setBootstrapResult({ ok: false, msg: d.error ?? "Failed" });
      }
    } catch (e: any) {
      setBootstrapResult({ ok: false, msg: e.message });
    } finally {
      setBootstrapBusy(false);
    }
  };

  // Surface a single banner if any recent generate call hit a Gemini billing
  // wall. Cheaper than annotating every card with the same long explanation.
  const quotaHit =
    Object.values(results).some((r) => !r.ok && isQuotaError(r.msg)) ||
    Object.values(assetResults).some((r) => !r.ok && isQuotaError(r.msg));

  return (
    <div className="text-white pb-20">
      <div className="max-w-5xl mx-auto px-6 lg:px-10 pt-10">
        {quotaHit && (
          <div className="mb-6 rounded-lg border border-yellow-500/40 bg-yellow-500/10 p-4 flex items-start gap-3">
            <CreditCard size={18} className="text-yellow-400 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-bold text-yellow-300 mb-1">
                Image generation paused — Google Cloud billing required
              </p>
              <p className="text-yellow-100/80 leading-relaxed">
                Google moved <code className="text-yellow-300">gemini-2.5-flash-image</code> off
                the free tier. Adding a card to the project unblocks it (≈$0.04 per image,
                roughly $20/mo at our 500-image cap).
              </p>
              <a
                href="https://aistudio.google.com/app/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 mt-2 text-yellow-300 font-bold hover:underline"
              >
                Open AI Studio → find the project → "Set up billing"
                <ExternalLink size={12} />
              </a>
            </div>
          </div>
        )}
        <div className="flex items-start justify-between flex-wrap gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-black">Blog Image Pipeline</h1>
            <p className="text-gray-400 mt-1 text-sm max-w-2xl">
              Generate Pixar-style hero images for blog posts (model set in image_gen_config
              {imageGenModel ? ` — currently ${imageGenModel}` : ""}). The same image is used for the post hero AND the
              thumbnail. References (mascot + baler) are attached to every call for character consistency.
            </p>
          </div>

          <div className="flex flex-col items-end gap-2">
            <button
              onClick={bootstrap}
              disabled={bootstrapBusy}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#39FF14]/30 text-[#39FF14] text-sm font-bold hover:bg-[#39FF14]/10 disabled:opacity-50"
            >
              {bootstrapBusy ? <Loader2 size={14} className="animate-spin" /> : <Wand2 size={14} />}
              Bootstrap brand references
            </button>
            {bootstrapResult && (
              <p className={`text-xs ${bootstrapResult.ok ? "text-[#39FF14]" : "text-red-400"}`}>
                {bootstrapResult.msg}
              </p>
            )}
          </div>
        </div>

        {/* ── PAGE HEADER ASSETS ──────────────────────────────────────── */}
        {assets.length > 0 && (
          <div className="mb-12">
            <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
              <h2 className="text-lg font-bold">Page Header Art</h2>
              <div className="flex items-center gap-3">
                {rekeyResult && (
                  <p className={`text-[10px] ${rekeyResult.ok ? "text-[#39FF14]" : "text-red-400"}`}>
                    {rekeyResult.msg}
                  </p>
                )}
                <button
                  type="button"
                  onClick={rekeyAll}
                  disabled={rekeyBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-[11px] font-bold border border-white/20 text-white hover:bg-white/10 disabled:opacity-50"
                  title="Re-runs the chroma keyer on every existing asset. No Gemini call, no cost."
                >
                  {rekeyBusy ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />}
                  Re-key existing (free)
                </button>
                <span className="text-[10px] text-gray-600 uppercase tracking-wider">
                  Transparent 1:1 PNGs · used as decorative element on each menu page
                </span>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {assets.map((a) => {
                const r = assetResults[a.slug];
                const isBusy = assetBusy[a.slug];
                return (
                  <div key={a.slug} className="card-dark p-3 flex flex-col">
                    <div
                      className="w-full aspect-square rounded bg-[#111] bg-contain bg-center bg-no-repeat mb-2 flex items-center justify-center text-gray-700"
                      style={a.url ? { backgroundImage: `url(${a.url})` } : undefined}
                    >
                      {!a.url && <ImageIcon size={20} />}
                    </div>
                    <p className="text-xs font-bold text-white mb-2">{a.display_name}</p>
                    <button
                      onClick={() => generateAsset(a.slug)}
                      disabled={isBusy}
                      className="inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded text-[11px] font-bold bg-[#39FF14] text-black hover:bg-[#39FF14]/90 disabled:opacity-50"
                    >
                      {isBusy ? (
                        <><Loader2 size={11} className="animate-spin" /> Generating…</>
                      ) : a.url ? (
                        <><RefreshCw size={11} /> Regenerate</>
                      ) : (
                        <><Wand2 size={11} /> Generate</>
                      )}
                    </button>
                    {r && (
                      <p className={`text-[10px] mt-1 flex items-start gap-1 ${r.ok ? "text-[#39FF14]" : "text-red-400"} break-words`}>
                        {r.ok ? <CheckCircle2 size={10} className="shrink-0 mt-0.5" /> : <AlertCircle size={10} className="shrink-0 mt-0.5" />}
                        <span className="line-clamp-2">{r.ok ? r.msg : (detectQuotaError(r.msg) ?? r.msg)}</span>
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <h2 className="text-lg font-bold mb-3">Blog Posts</h2>
        {posts.length === 0 ? (
          <div className="card-dark p-12 text-center text-gray-500">No posts found.</div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {posts.map((p) => {
              const r = results[p.id];
              const isBusy = busy[p.id];
              const publishResult = publishResults[p.id];
              const isPublishing = publishing[p.id];
              const publishedLabel =
                p.status === "published" ? formatAdminPublishedDate(p.published_at) : null;
              return (
                <div key={p.id} className="card-dark p-4 flex flex-col gap-3 sm:flex-row sm:gap-4 sm:items-stretch min-w-0">
                  <div className="flex gap-4 min-w-0 flex-1">
                  {/* Thumbnail */}
                  <div
                    className="w-20 h-14 sm:w-32 sm:h-20 shrink-0 rounded bg-[#111] bg-cover bg-center flex items-center justify-center text-gray-700"
                    style={p.image_url ? { backgroundImage: `url(${p.image_url})` } : undefined}
                  >
                    {!p.image_url && <ImageIcon size={20} />}
                  </div>

                  {/* Meta */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">
                        {p.category}
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                          p.status === "published"
                            ? "bg-[#39FF14]/10 text-[#39FF14]"
                            : "bg-yellow-500/10 text-yellow-400"
                        }`}
                      >
                        {p.status}
                      </span>
                      {publishedLabel && (
                        <span className="text-[10px] text-gray-400">Published {publishedLabel}</span>
                      )}
                    </div>
                    <h3 className="font-bold text-white truncate">
                      {p.status === "published" ? (
                        <a
                          href={`/blog/${p.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="hover:text-[#39FF14] hover:underline transition-colors"
                        >
                          {p.title}
                        </a>
                      ) : (
                        p.title
                      )}
                    </h3>
                    <p className="text-xs text-gray-500 truncate">{p.excerpt}</p>
                  </div>
                  </div>

                  {/* Action */}
                  <div className="flex flex-row flex-wrap items-center gap-2 sm:flex-col sm:items-end shrink-0">
                    {p.status === "draft" && (
                      <button
                        type="button"
                        onClick={() => publish(p.id)}
                        disabled={isPublishing}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-[#39FF14]/40 text-[#39FF14] text-sm font-bold whitespace-nowrap hover:bg-[#39FF14]/10 disabled:opacity-50"
                      >
                        {isPublishing ? (
                          <>
                            <Loader2 size={14} className="animate-spin" />
                            Publishing…
                          </>
                        ) : (
                          <>
                            <Send size={14} />
                            Publish
                          </>
                        )}
                      </button>
                    )}
                    {publishResult && (
                      <p
                        className={`text-[11px] flex items-start gap-1 max-w-[200px] text-right ${
                          publishResult.ok ? "text-[#39FF14]" : "text-red-400"
                        }`}
                      >
                        {publishResult.ok ? (
                          <CheckCircle2 size={11} className="shrink-0 mt-0.5" />
                        ) : (
                          <AlertCircle size={11} className="shrink-0 mt-0.5" />
                        )}
                        <span className="line-clamp-3">{publishResult.msg}</span>
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() => generate(p.id, !!p.image_url)}
                      disabled={isBusy}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#39FF14] text-black text-sm font-bold hover:bg-[#39FF14]/90 disabled:opacity-50"
                    >
                      {isBusy ? (
                        <>
                          <Loader2 size={14} className="animate-spin" />
                          Generating…
                        </>
                      ) : p.image_url ? (
                        <>
                          <RefreshCw size={14} />
                          Regenerate
                        </>
                      ) : (
                        <>
                          <Wand2 size={14} />
                          Generate
                        </>
                      )}
                    </button>
                    {r && (
                      <p
                        className={`text-[11px] flex items-start gap-1 max-w-[200px] text-right ${
                          r.ok ? "text-[#39FF14]" : "text-red-400"
                        }`}
                      >
                        {r.ok ? <CheckCircle2 size={11} className="shrink-0 mt-0.5" /> : <AlertCircle size={11} className="shrink-0 mt-0.5" />}
                        <span className="line-clamp-2">
                          {r.ok ? r.msg : (detectQuotaError(r.msg) ?? r.msg)}
                        </span>
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-xs text-gray-600 mt-8">
          Budget: 30 generations/day, 500/month. Kill switch: <code>image_gen_config.enabled</code> in Supabase.
        </p>
      </div>
    </div>
  );
}
