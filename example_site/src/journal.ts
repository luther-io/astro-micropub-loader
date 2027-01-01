import { publicPosts } from "../../shared/posts";
import type { MicropubPost } from "@luther-io/astro-micropub-loader";

export const siteName = "Fieldnotes";
export const sections = {
  article: "Articles",
  note: "Notes",
  photo: "Photos",
  bookmark: "Bookmarks",
  reply: "Replies",
} as const;

const dateFormat = new Intl.DateTimeFormat("en", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

export async function journal() {
  const posts = await publicPosts();
  return posts
    .map(({ entry, path }) => {
      const data: MicropubPost = entry.data;
      const date = new Date(data.published[0]);
      const target = data["bookmark-of"]?.[0] ?? data["in-reply-to"]?.[0];
      // Use only plain text for previews. The full post uses Astro's sanitized rendering.
      const text = data.content?.[0];
      const summary =
        data.summary?.[0]?.trim() ||
        (typeof text === "string" && !/[<>[\]`*_]|https?:/.test(text) ? text.trim() : "");
      const title =
        data.name?.[0]?.trim() ||
        (target && new URL(target).hostname) ||
        (summary.length <= 70 && summary) ||
        data["mp-slug"][0].replace(/[-_]+/g, " ");
      const excerpt = summary.length > 160 ? `${summary.slice(0, 157).trimEnd()}…` : summary;
      return {
        entry,
        path,
        data,
        date,
        target,
        title,
        excerpt: excerpt.toLowerCase() === title.toLowerCase() ? "" : excerpt,
        href: new URL(data.url[0]).pathname,
        dateLabel: dateFormat.format(date),
      };
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime() || a.path.localeCompare(b.path));
}

export type Post = Awaited<ReturnType<typeof journal>>[number];
