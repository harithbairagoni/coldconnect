export interface SocialEvidence {
  url: string;
  excerpt: string;
  author: string;
}

export const SOCIAL_EVIDENCE_LIMIT = 8;
export const SOCIAL_EXCERPT_LIMIT = 1500;

export function normalizeSocialUrl(value: string): string | null {
  if (value.length > 1000) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;

    const host = url.hostname.replace(/^www\./, "");
    const path = url.pathname.replace(/\/$/, "");
    if (
      host === "github.com" &&
      /^\/[\w.-]+\/[\w.-]+\/(issues|pull|discussions)\/\d+$/.test(path)
    ) {
      return `https://github.com${path}${/^#(?:issuecomment|discussioncomment|discussion_r|pullrequestreview)-?\d+$/.test(url.hash) ? url.hash : ""}`;
    }
    if ((host === "x.com" || host === "twitter.com") && /^\/[\w]+\/status\/\d+$/.test(path)) {
      return `https://x.com${path}`;
    }
    if (
      host === "reddit.com" &&
      /^\/r\/\w+\/comments\/[a-z0-9]+(?:\/[\w-]+(?:\/[a-z0-9]+)?)?$/.test(path)
    ) {
      return `https://www.reddit.com${path}/`;
    }
    if (
      host === "linkedin.com" &&
      /^(?:\/posts\/[\w%-]+|\/feed\/update\/urn:li:(?:activity|ugcPost):\d+)$/.test(path)
    ) {
      const comment = url.searchParams.get("commentUrn");
      const commentQuery =
        comment && /^urn:li:comment:\((?:urn:li:)?(?:activity|ugcPost):\d+,\d+\)$/.test(comment)
          ? `?commentUrn=${encodeURIComponent(comment)}`
          : "";
      return `https://www.linkedin.com${path}/${commentQuery}`;
    }
    if (host === "youtube.com" && path === "/watch") {
      const id = url.searchParams.get("v");
      if (id && /^[\w-]{11}$/.test(id)) {
        const comment = url.searchParams.get("lc");
        const commentQuery = comment && /^[\w.-]{1,150}$/.test(comment) ? `&lc=${comment}` : "";
        return `https://www.youtube.com/watch?v=${id}${commentQuery}`;
      }
    }
    if (host === "youtu.be" && /^\/[\w-]{11}$/.test(path)) {
      return `https://www.youtube.com/watch?v=${path.slice(1)}`;
    }
    if (host === "instagram.com" && /^\/(p|reel)\/[\w-]+$/.test(path)) {
      return `https://www.instagram.com${path}/`;
    }
  } catch {
    return null;
  }
  return null;
}
