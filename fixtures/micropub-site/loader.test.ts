import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import { createServer } from "node:http";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const fixture = fileURLToPath(new URL(".", import.meta.url));
const example = fileURLToPath(new URL("../../example_site/", import.meta.url));
const cli = fileURLToPath(new URL("./bin/astro.mjs", import.meta.resolve("astro/package.json")));

const first = "https://cms.example/sites/one";
const second = "https://cms.example/sites/two";
const publicSite = "https://second.example";
const otherSite = "https://first.example";
const mediaBase = "https://images.example/media-files/site-two";
const portrait = `${mediaBase}/2026/12/0123456789ab-portrait-12345678`;
const landscape = `${mediaBase}/2026/12/abcdef012345-landscape-abcdef01`;
const original =
  "https://images.example/originals/site-two/2026/12/0123456789ab-1234567890abcdef-portrait.jpg";
const alt = 'Sky "after" rain & fog';
const htmlBody = `<p>A reply with <code>code</code> and a <a href="#details">section link</a></p><h2 id="details">Details</h2><iframe src="https://www.youtube.com/embed/demo"></iframe><iframe src="https://other.example/embed/demo"></iframe><script>unwanted()</script><img src="${original}"><img src="${landscape}-w960.webp" srcset="${original} 100w" onerror="unwanted()">`;
const target = "https://reference.example/article";
function fixtureProperties(path: string, site: string): Record<string, unknown[]> {
  const [section, slug] = path.split("/");
  const properties: Record<string, unknown[]> = {
    uid: [`post-${section}-${slug}`],
    url: [`${site}/${path}/`],
    "mp-slug": [decodeURIComponent(slug)],
    published: ["2026-12-08T12:00:00Z"],
    updated: ["2026-12-08T18:00:00Z"],
    category: ["fixture"],
    "post-status": [slug === "private-draft" ? "draft" : "published"],
    visibility: [
      slug === "private-post" ? "private" : slug === "unlisted-post" ? "unlisted" : "public",
    ],
  };
  switch (section) {
    case "articles":
      return {
        ...properties,
        name: [`An article from ${site}`],
        summary: ["Article summary"],
        content: ["Read this article."],
        photo: [
          { value: `${portrait}-w960.webp`, alt },
          `${landscape}-w960.webp`,
          { value: original, alt: "Original must stay private" },
          `${portrait.replace("site-two", "site-one")}-w960.webp`,
          `${portrait.replace("images.example", "untrusted.example")}-w960.webp`,
          `${mediaBase}/%2e%2e/originals/leak-w960.webp`,
        ],
      };
    case "notes":
      if (slug === "short") return { ...properties, summary: ["An update <from> the road"] };
      return {
        ...properties,
        content: [
          `**Note** with [a link](https://example.org), ![alt](${landscape}-w960.webp), ![hidden](${original}), and ![second](https://other-images.example/note.jpg)`,
        ],
      };
    case "photos":
      return {
        ...properties,
        photo: [{ value: `${portrait}-w960.webp`, alt: "First image" }, `${landscape}-w960.webp`],
      };
    case "bookmarks":
      return { ...properties, "bookmark-of": [target] };
    case "replies":
      return {
        ...properties,
        "in-reply-to": [target],
        content: [{ html: htmlBody }],
      };
    default:
      throw new Error("Unknown fixture type");
  }
}

test("build a second Astro site using only the selected CMS destination", async (t) => {
  const token = randomUUID();
  const requests: URL[] = [];
  let destinations = [second];
  let published = ["articles/sample"];
  let pageSize = 100;
  let failure: "http" | "stalled" | "replaced" | undefined;
  let mediaItems: Record<string, unknown>[] | undefined;
  let override: Record<string, unknown[]> = {};
  let serverOrigin = "http://127.0.0.1";
  const cms = createServer((req, res) => {
    const url = new URL(req.url!, serverOrigin);
    requests.push(url);
    res.setHeader("Content-Type", "application/json");
    if (req.headers.authorization !== `Bearer ${token}`) {
      res.writeHead(403).end();
    } else if (url.pathname === "/media" && url.searchParams.get("q") === "source" && mediaItems) {
      if (url.searchParams.get("mp-destination") !== second) {
        res.writeHead(403).end();
        return;
      }
      res.end(
        JSON.stringify({
          items: mediaItems,
          paging: { limit: 100, offset: 0, total: mediaItems.length, hasMore: false },
        }),
      );
    } else if (url.pathname !== "/micropub") {
      res.writeHead(403).end();
    } else if (url.searchParams.get("q") === "config") {
      res.end(
        JSON.stringify({
          ...(mediaItems ? { "media-endpoint": `${serverOrigin}/media` } : {}),
          destination: destinations.map((uid) => ({ uid })),
        }),
      );
    } else if (url.searchParams.get("q") === "source") {
      const site = url.searchParams.get("mp-destination") === second ? publicSite : otherSite;
      const offset = Number(url.searchParams.get("offset"));
      if (offset > 0 && failure === "replaced") {
        published = [...published.slice(1), "notes/backdated"];
        failure = undefined;
      }
      const paths = site === publicSite ? [...published] : ["articles/other-site"];
      if (url.searchParams.get("post-status") !== "published") paths.push("articles/private-draft");
      if (url.searchParams.get("visibility") !== "public")
        paths.push("articles/private-post", "articles/unlisted-post");
      if (offset > 0 && failure === "http") {
        res.writeHead(503).end();
        return;
      }
      const items = (
        offset > 0 && failure === "stalled" ? [] : paths.slice(offset, offset + pageSize)
      ).map((path) => ({
        type: ["h-entry"],
        properties: { ...fixtureProperties(path, site), ...override },
      }));
      res.end(
        JSON.stringify({
          items,
          paging: {
            limit: pageSize,
            offset,
            total: paths.length,
            hasMore: offset + items.length < paths.length,
          },
        }),
      );
    } else {
      res.writeHead(400).end();
    }
  });
  await new Promise<void>((resolve) => cms.listen(0, "127.0.0.1", resolve));
  t.after(() => cms.close());
  const address = cms.address();
  assert.ok(address && typeof address !== "string");
  serverOrigin = `http://127.0.0.1:${address.port}`;
  const env = {
    ...process.env,
    MPCMS_URL: `http://127.0.0.1:${address.port}`,
    MPCMS_TOKEN: token,
    MPCMS_SITE: second,
    MPCMS_PUBLIC_URL: publicSite,
    MPCMS_MEDIA_URL: mediaBase,
    ASTRO_TELEMETRY_DISABLED: "1",
  };

  const output = join(fixture, "dist");
  const testDir = ".astro/test-output";
  async function build(
    settings: NodeJS.ProcessEnv,
    expectedError?: string,
    cwd = fixture,
  ): Promise<void> {
    let log: string;
    const dir = cwd === example ? testDir : "dist";
    try {
      const { stdout, stderr } = await run(process.execPath, [cli, "build", "--outDir", dir], {
        cwd,
        env: settings,
      });
      log = stdout + stderr;
    } catch (error) {
      const { stdout, stderr } = error as { stdout: string; stderr: string };
      log = stdout + stderr;
      assert.ok(!log.includes(token), "Error log exposed the token");
      if (!expectedError) throw new Error(log);
      assert.ok(log.includes(expectedError), `Expected diagnostic naming ${expectedError}`);
      return;
    }
    assert.ok(!log.includes(token), "Build log exposed the token");
    assert.ok(!expectedError, `Build succeeded despite invalid ${expectedError}`);
    for (const entry of await readdir(join(cwd, dir), { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const bytes = await readFile(join(entry.parentPath, entry.name));
      assert.ok(!bytes.includes(token), `Public file exposed the token: ${entry.name}`);
      for (const marker of [
        otherSite,
        first,
        second,
        "private-draft",
        "private-post",
        "unlisted-post",
        "other-site",
        "/originals/site-two/",
        "/originals/leak-w960.webp",
        "Original must stay private",
        "/site-one/",
        "untrusted.example",
        "other-images.example",
        "unwanted()",
        "<script",
        "onerror=",
        "private-location",
      ]) {
        assert.ok(!bytes.includes(marker), `${entry.name} unexpectedly contains ${marker}`);
      }
    }
  }

  for (const key of [
    "MPCMS_URL",
    "MPCMS_SITE",
    "MPCMS_TOKEN",
    "MPCMS_PUBLIC_URL",
    "MPCMS_MEDIA_URL",
  ]) {
    // Override even a local .env when testing missing settings.
    for (const value of ["", "  "]) {
      await build({ ...env, [key]: value }, key);
      assert.equal(requests.length, 0);
    }
  }
  await build({ ...env, MPCMS_URL: "http://remote.invalid/" }, "MPCMS_URL must use HTTPS");
  assert.equal(requests.length, 0);
  destinations = [first, second];
  await build({ ...env, MPCMS_SITE: `${second}/` }, "MPCMS_SITE");
  assert.deepEqual(
    requests.splice(0).map((u) => u.search),
    ["?q=config"],
  );
  await build(env);
  assert.deepEqual(
    requests.map((u) => u.searchParams.get("q")),
    ["config", "source"],
  );
  assert.equal(requests[1].searchParams.get("mp-destination"), second);
  const html = await readFile(join(output, "index.html"), "utf8");
  assert.ok(html.includes(`An article from ${publicSite}`) && html.includes("Article summary"));
  const link = html.match(/<a href="([^"]+)"/)?.[1];
  assert.equal(link, `${publicSite}/articles/sample/`);
  const article = await readFile(join(output, new URL(link).pathname, "index.html"), "utf8");
  assert.ok(article.includes("Read this article."));
  assert.ok(
    article.includes(`src="${portrait}-w960.webp" alt="Sky &quot;after&quot; rain &amp; fog"`),
  );
  assert.ok(article.includes(`src="${landscape}-w960.webp" alt`));
  assert.equal(article.match(/<img /g)?.length, 2);

  await t.test(
    "render the example website with only the selected Site's public entries",
    async () => {
      published = [
        "articles/story",
        "notes/short",
        "photos/portrait",
        "bookmarks/site",
        "replies/story",
      ];
      await build(env);
      const note = await readFile(join(output, "notes/short/index.html"), "utf8");
      assert.ok(note.includes("An update &lt;from&gt; the road"));
      await build({ ...env, MPCMS_SITE: `${second}/unknown` }, "MPCMS_SITE", example);
      await build(env, undefined, example);
      await run(process.execPath, ["verify-output.ts", testDir], { cwd: example, env });
      const read = (path: string) => readFile(join(example, testDir, path), "utf8");
      const home = await read("index.html");
      const archive = await read("archive/index.html");
      const feed = await read("feed.xml");
      assert.ok(
        feed.includes("<description>An update &amp;lt;from&amp;gt; the road</description>"),
      );
      const journal = JSON.parse(await read("journal.json"));
      assert.equal(journal.length, published.length);
      for (const path of published) {
        const href = `href="/${path}/"`;
        assert.ok(home.includes(href) && archive.includes(href), path);
        assert.ok(feed.includes(`${publicSite}/${path}/`));
        assert.ok(
          journal.some(
            ({ data }: { data: { url: string[] } }) => data.url[0] === `${publicSite}/${path}/`,
          ),
        );
        const page = await read(`${path}/index.html`);
        assert.ok(page.includes(`rel="canonical" href="${publicSite}/${path}/"`));
        assert.ok(page.includes('href="/archive/"'));
      }
      const photos = await read("archive/photos/index.html");
      assert.ok(photos.includes("/photos/portrait/") && !photos.includes("/notes/short/"));
      assert.ok((await read("notes/short/index.html")).includes("An update &lt;from&gt; the road"));
      const photo = await read("photos/portrait/index.html");
      assert.ok(
        photo.includes('alt="First image"') && photo.includes(`src="${portrait}-w960.webp"`),
      );
      assert.ok((await read("bookmarks/site/index.html")).includes(`href="${target}"`));
      assert.ok((await read("replies/story/index.html")).includes(`href="${target}"`));
    },
  );

  await t.test("read all pages in production and development, without drafts", async () => {
    published = [
      "articles/story",
      "notes/update",
      "photos/portrait",
      "bookmarks/site",
      "replies/story",
    ];
    pageSize = 2;
    requests.length = 0;
    await build(env);
    assert.deepEqual(
      requests.slice(1).map((u) => u.searchParams.get("offset")),
      ["0", "2", "4", "2", "0"],
    );
    const html = await readFile(join(output, "index.html"), "utf8");
    function checkPosts(html: string): void {
      for (const path of published) {
        const url = fixtureProperties(path, publicSite).url[0];
        assert.equal(html.split(`href="${url}"`).length - 1, 1);
      }
      assert.ok(!html.includes("private-draft"));
    }
    checkPosts(html);
    const expectedKinds = ["article", "note", "photo", "bookmark", "reply"];
    const entries = JSON.parse(await readFile(join(output, "journal.json"), "utf8")) as {
      id: string;
      data: Record<string, unknown>;
    }[];
    for (const [index, path] of published.entries()) {
      const link = `${publicSite}/${path}/`;
      const markup = await readFile(join(output, new URL(link).pathname, "index.html"), "utf8");
      const kind = expectedKinds[index];
      assert.ok(markup.includes(`data-kind="${kind}"`));
      const [uid] = fixtureProperties(path, publicSite).uid;
      assert.deepEqual(entries.find(({ id }) => id === uid)?.data, {
        url: [link],
        "mp-slug": [path.split("/")[1]],
        kind,
      });
      if (!path.startsWith("articles/")) assert.ok(!markup.includes("<h1>"));
    }
    const gallery = await readFile(join(output, "photos/portrait/index.html"), "utf8");
    assert.match(gallery, /-w960\.webp" alt="First image"[^>]*>[\s\S]*-w960\.webp" alt(?:="")?>/);
    const note = await readFile(join(output, "notes/update/index.html"), "utf8");
    assert.match(note, /<strong>Note<\/strong>/);
    assert.match(note, /<a href="https:\/\/example.org">a link<\/a>/);
    assert.ok(note.includes(`src="${landscape}-w960.webp"`));
    const bookmark = await readFile(join(output, "bookmarks/site/index.html"), "utf8");
    assert.ok(bookmark.includes(`href="${target}"`));
    const reply = await readFile(join(output, "replies/story/index.html"), "utf8");
    assert.ok(reply.includes(`href="${target}"`) && reply.includes("<code>code</code>"));
    assert.ok(reply.includes('href="#details"'), "Section link lost its href");
    assert.ok(reply.includes('<h2 id="details">'), "Heading lost its anchor id");
    assert.ok(reply.includes("https://www.youtube.com/embed/demo"));
    assert.ok(!reply.includes("other.example") && !reply.includes("unwanted()"));
    // Run the Astro dev server in its own process with the same build settings.
    const { stdout } = await run(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
      import { dev } from "astro";
      const server = await dev({ server: { host: "127.0.0.1", port: 0 }, logLevel: "silent" });
      try {
        const page = await fetch("http://127.0.0.1:" + server.address.port + "/");
        if (!page.ok) throw new Error("Fixture returned HTTP " + page.status);
        process.stdout.write(await page.text());
      } finally { await server.stop(); }
    `,
      ],
      { cwd: fixture, env, timeout: 30_000 },
    );
    checkPosts(stdout);
  });

  await t.test("classify a post with an encoded non-ASCII slug and a space", async () => {
    published = ["notes/caf%C3%A9%20update"];
    await build(env);
    const [entry] = JSON.parse(await readFile(join(output, "journal.json"), "utf8"));
    assert.equal(entry.data.kind, "note");
    assert.deepEqual(entry.data["mp-slug"], ["café update"]);
    const page = await readFile(join(output, "notes/café update/index.html"), "utf8");
    assert.match(page, /<strong>Note<\/strong>/);
  });

  await t.test(
    "reject non-public entries even if the CMS ignores the request filters",
    async () => {
      for (const path of [
        "articles/private-draft",
        "articles/private-post",
        "articles/unlisted-post",
      ]) {
        published = [path];
        await build(env, "invalid published-post page");
      }
    },
  );

  await t.test("keep an unrelated originals link and a caption mentioning a folder", async () => {
    published = ["bookmarks/site"];
    const link = "https://reference.example/originals/show";
    override = {
      "bookmark-of": [link],
      photo: [{ value: `${portrait}-w960.webp`, alt: "Scanned from /originals/ today" }],
    };
    await build(env);
    const page = await readFile(join(output, "bookmarks/site/index.html"), "utf8");
    assert.ok(page.includes(`href="${link}"`));
    assert.ok(page.includes('alt="Scanned from /originals/ today"'));
    override = {};
  });

  await t.test("keep a photo post whose only image is a 1200px display URL", async () => {
    published = ["photos/portrait"];
    override = { photo: [{ value: `${portrait}-w1200.webp`, alt: "Portrait" }] };
    await build(env);
    const page = await readFile(join(output, "photos/portrait/index.html"), "utf8");
    assert.ok(page.includes(`src="${portrait}-w1200.webp" alt="Portrait"`));
    override = {};
  });

  await t.test("reject original paths in body links and photo captions", async () => {
    published = ["articles/story"];
    override = { content: [{ html: `<a href="${original}">Download</a>` }] };
    await build(env, "Refusing to publish an original media URL");
    override = { photo: [{ value: `${portrait}-w960.webp`, alt: `From ${original}` }] };
    await build(env, "Refusing to publish an original media URL");
    override = {};
  });

  await t.test("reject foreign, ambiguous and escaping permalinks", async () => {
    published = ["articles/story"];
    for (const url of [
      `${otherSite}/articles/story/`,
      `${publicSite}.untrusted.example/articles/story/`,
      `${publicSite}/articles/story/?private`,
      `${publicSite}/articles/story/#fragment`,
      `${publicSite}/%2e%2e/articles/story/`,
      `${publicSite}//articles/story/`,
      `${publicSite}/articles/%2E%2E%5Cescaped/`,
      `${publicSite}/articles/a%2Fb/`,
      `${publicSite}/articles/%252e%252e/`,
    ]) {
      override = { url: [url], "mp-slug": [decodeURIComponent(url.split("/").at(-2)!)] };
      await build(env, "Unsafe Micropub permalink");
    }
    override = { url: ["javascript:alert(1)"] };
    await build(env, "invalid published-post page");
    override = { url: [`${publicSite}/articles/story/`], "mp-slug": ["story"] };
    published = ["articles/story", "articles/duplicate"];
    await build(env, "Duplicate Micropub permalink");
    override = {};
  });

  await t.test(
    "reject incomplete pages and clear the collection after a successful empty read",
    async () => {
      published = ["articles/story", "notes/update", "photos/portrait"];
      failure = "http";
      await build(env, "HTTP 503");
      failure = "stalled";
      await build(env, "inconsistent pagination");
      failure = "replaced";
      await build(env, "listing changed during pagination");
      failure = undefined;
      published = [];
      await build(env);
      assert.ok(!(await readFile(join(output, "index.html"), "utf8")).includes("<article>"));
      assert.deepEqual((await readdir(output)).sort(), ["index.html", "journal.json"]);
    },
  );

  await t.test(
    "enrich Photo posts and Markdown embeds with WebP srcset, upright dimensions, and EXIF from media-endpoint",
    async () => {
      published = ["notes/update", "photos/portrait", "articles/with-photo"];
      pageSize = 100;
      mediaItems = [
        {
          url: `${portrait}-w960.webp`,
          location: { name: "private-location" },
          "content-type": "image/webp",
          width: 1800,
          height: 2400,
          variants: {
            "480": {
              url: `${portrait}-w480.webp`,
              width: 480,
              height: 640,
            },
            "960": {
              url: `${portrait}-w960.webp`,
              width: 960,
              height: 1280,
            },
            "1200": {
              url: `${portrait}-w1200.webp`,
              width: 1200,
              height: 1600,
            },
            "1600": {
              url: `${portrait}-w1600.webp`,
              width: 1600,
              height: 2133,
            },
          },
          exif: {
            make: "FUJIFILM",
            model: "X-T5",
            lens: "XF35mmF2 R WR",
            focalLengthMm: 35,
            aperture: 2.8,
            shutterSpeed: "1/250",
            iso: 400,
            capturedAt: "2026-11-15T09:00:00",
            tzOffset: "+05:30",
          },
        },
        {
          url: `${landscape}-w960.webp`,
          width: 1200,
          height: 800,
          variants: {
            "480": { url: `${landscape}-w480.webp`, width: 480, height: 320 },
            "960": { url: `${landscape}-w960.webp`, width: 960, height: 640 },
            "1600": { url: original, width: 1600, height: 1067 },
          },
          exif: {},
        },
      ];
      await build(env);
      const photoHtml = await readFile(join(output, "photos/portrait/index.html"), "utf8");
      assert.ok(photoHtml.includes(`src="${portrait}-w960.webp"`));
      assert.ok(
        photoHtml.includes(
          `srcset="${portrait}-w480.webp 480w, ${portrait}-w960.webp 960w, ${portrait}-w1200.webp 1200w, ${portrait}-w1600.webp 1600w"`,
        ),
      );
      assert.match(photoHtml, /width="1800"[^>]*height="2400"/);
      assert.ok(
        photoHtml.includes(
          "FUJIFILM X-T5 · XF35mmF2 R WR · 35 mm · ƒ/2.8 · 1/250 s · ISO 400 · 2026-11-15 09:00",
        ),
      );

      const noteHtml = await readFile(join(output, "notes/update/index.html"), "utf8");
      assert.ok(noteHtml.includes(`src="${landscape}-w960.webp"`));
      assert.ok(
        noteHtml.includes(`srcset="${landscape}-w480.webp 480w, ${landscape}-w960.webp 960w"`),
      );
      assert.match(noteHtml, /width="1200"[^>]*height="800"/);
      const article = await readFile(join(output, "articles/with-photo/index.html"), "utf8");
      assert.ok(article.includes(`src="${portrait}-w960.webp"`));
      assert.ok(article.includes('alt="Sky &quot;after&quot; rain &amp; fog"'));
    },
  );
});
