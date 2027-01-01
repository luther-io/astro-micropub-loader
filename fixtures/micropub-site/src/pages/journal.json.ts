import { publicPosts } from "../posts";

export async function GET(): Promise<Response> {
  const posts = await publicPosts();
  return Response.json(
    posts.map(({ entry: { id, data } }) => ({
      id,
      data: { kind: data.kind, url: data.url, "mp-slug": data["mp-slug"] },
    })),
  );
}
