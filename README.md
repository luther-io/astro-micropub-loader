# Astro Micropub loader

Load published posts from [micropub-cms](https://github.com/luther-io/micropub-cms) into an Astro 7 content collection at build time.

Set these three private build environment variables:

| Setting       | Value                                                                                |
| ------------- | ------------------------------------------------------------------------------------ |
| `MPCMS_URL`   | HTTPS base URL of the CMS; HTTP is accepted for `localhost`, `127.0.0.1`, or `[::1]` |
| `MPCMS_TOKEN` | A token with read access to the site                                                 |
| `MPCMS_SITE`  | The exact `destination.uid` from `q=config`, including any trailing slash            |

In an Astro project with the workspace package installed, define a collection in `src/content.config.ts`:

```ts
import { defineCollection } from "astro:content";
import { micropubLoader } from "@luther-io/astro-micropub-loader";

export const collections = {
  journal: defineCollection({ loader: micropubLoader() }),
};
```

Use `getCollection("journal")` in a page. Entries are keyed by the CMS post UID; `entry.data` contains the Micropub properties, including `url`, `name` (when present), and `content`.

To restrict photos and inline images, pass `micropubLoader({ allowImage })` with a function that accepts a URL string and returns a boolean. With this option, the loader builds `srcset` only from allowed CMS variants.

`entry.data.kind` is `article`, `note`, `photo`, `bookmark`, or `reply`. Use Astro’s `const { Content } = await render(entry)` to display the sanitized body. Templates can use `photo`, `bookmark-of`, and `in-reply-to` directly; see the [fixture detail page](./fixtures/micropub-site/src/pages/%5B...path%5D.astro) for an example.

## Try the fixture

Use the Node version in `.nvmrc`, then run `pnpm install --frozen-lockfile` and `pnpm test`. The test builds a second Astro site against a local fixture server and needs no credentials.

To build the fixture against a CMS, set the three loader variables and these two HTTPS addresses in your environment or in `fixtures/micropub-site/.env`:

- `MPCMS_PUBLIC_URL` — the Site’s public base URL, for example `https://journal.example`. The fixture checks each permalink against this address independently of `MPCMS_SITE`.
- `MPCMS_MEDIA_URL` — the public media prefix **including the Site ID**, for example `https://images.example/media-files/site-two`. Copy the part before `YYYY/MM/` from a display image URL. The fixture allows only CMS WebP display variants under this prefix, including in Markdown and HTML.

Run `pnpm --filter micropub-site-fixture build`. The index links to each article, note, photo, bookmark or reply. `journal.json` lists only IDs, kinds, permalinks and slugs.
