import { getCollection } from "astro:content";
import { postPath } from "./urls";

const originalMediaPath = /\/originals\/[\w-]+\/\d{4}\/\d{2}\//;

export async function publicPosts() {
  const posts = await getCollection("journal");
  const paths = new Set<string>();
  return posts.map((entry) => {
    const { data } = entry;
    const path = postPath(data.url[0], data["mp-slug"][0]);
    if (paths.has(path)) throw new Error("Duplicate Micropub permalink.");
    // A regular link or a caption can also contain an original's private storage path.
    const fields = [
      entry.rendered?.html,
      data.name?.[0],
      data.summary?.[0],
      data["bookmark-of"]?.[0],
      data["in-reply-to"]?.[0],
      ...(data.photo ?? []).map((photo) => (typeof photo === "string" ? photo : photo.alt)),
    ];
    if (fields.some((value) => value && originalMediaPath.test(value))) {
      throw new Error("Refusing to publish an original media URL.");
    }
    paths.add(path);
    return { entry, path };
  });
}

export async function journalResponse() {
  const posts = await publicPosts();
  return Response.json(
    posts.map(({ entry: { id, data } }) => ({
      id,
      data: { kind: data.kind, url: data.url, "mp-slug": data["mp-slug"] },
    })),
  );
}
