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

## Build the example website

[Fieldnotes](./example_site/) is a static Astro journal. It features the newest photo, lists recent entries, and groups the archive by year and post type. It also publishes `/feed.xml` and `/journal.json`. Change the title in `example_site/src/journal.ts` and the theme in `example_site/src/style.css`.

Use the Node version in `.nvmrc` and pnpm from `package.json`. From the repository root:

```sh
pnpm install --frozen-lockfile
cp -n example_site/.env.example example_site/.env
```

Fill in the three settings above in `example_site/.env`. Copy `MPCMS_SITE` from the selected destination's `uid` in the CMS `q=config` response. Use a read-only token scoped to that Site. Set two more values:

- `MPCMS_PUBLIC_URL` — the canonical website origin, e.g. `https://journal.example`. The CMS permalinks must use this origin. Navigation stays on the current hostname, including on an alias.
- `MPCMS_MEDIA_URL` — the public display image prefix **including the Site ID**, e.g. `https://images.example/media-files/site-two`. Copy everything before `YYYY/MM/` from a display image URL.

```sh
pnpm --filter micropub-example-site build
pnpm --filter micropub-example-site preview
```

Open the local URL printed by Astro. The build checks `example_site/dist/` for the CMS token and original media paths. Serve only that directory. To work on templates, use `pnpm --filter micropub-example-site dev`.

### Cloudflare Workers Builds

Connect the repository at its root. Use `main` as the production branch for the staging Worker. Set the five CMS settings in the build environment, marking `MPCMS_TOKEN` as a secret. Set `ASTRO_WORKER_NAME` to the existing Worker's name.

| Step                        | Command or path                                            |
| --------------------------- | ---------------------------------------------------------- |
| Build                       | `pnpm --filter micropub-example-site build`                |
| Static output               | `example_site/dist/`                                       |
| Deploy from repository root | `cd example_site && unset MPCMS_TOKEN && cf deploy ./dist` |

Use a deployment credential scoped to this Worker. Configure custom domains on the Worker in Cloudflare. The [deployment config](./example_site/cloudflare.config.ts) leaves domains out so a content update doesn't need to modify DNS. Point the Site's deploy hook at the same branch. Keep the hook URL private.

## Test the loader

Run `pnpm test` from the repository root. It builds the fixture and example against a local two-Site server without live credentials.

To build just the fixture against a CMS, set the same five CMS variables in your environment or in `fixtures/micropub-site/.env`. Both sites allow only CMS WebP display variants under the selected media prefix, including in Markdown and HTML.

Run `pnpm --filter micropub-site-fixture build`. The index links to each article, note, photo, bookmark or reply. `journal.json` lists only IDs, kinds, permalinks and slugs.
