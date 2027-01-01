# Astro Micropub loader

Load published posts from [micropub-cms](https://github.com/luther-io/micropub-cms) into an Astro 7 content collection at build time.

Set these three private build environment variables:

| Setting       | Value                                                                                |
| ------------- | ------------------------------------------------------------------------------------ |
| `MPCMS_URL`   | HTTPS base URL of the CMS; HTTP is accepted for `localhost`, `127.0.0.1`, or `[::1]` |
| `MPCMS_TOKEN` | A token with read access to the site                                                 |
| `MPCMS_SITE`  | The public destination URL registered with the CMS                                   |

In an Astro project with the workspace package installed, define a collection in `src/content.config.ts`:

```ts
import { defineCollection } from "astro:content";
import { micropubLoader } from "@luther-io/astro-micropub-loader";

export const collections = {
  journal: defineCollection({ loader: micropubLoader() }),
};
```

Use `getCollection("journal")` in a page. Entries are keyed by the CMS post UID; `entry.data` contains the Micropub properties, including `url`, `name` (when present), and `content`.

`entry.data.kind` is `article`, `note`, `photo`, `bookmark`, or `reply`. Use Astro’s `const { Content } = await render(entry)` to display the sanitized body. Templates can use `photo`, `bookmark-of`, and `in-reply-to` directly; see the [fixture detail page](./fixtures/micropub-site/src/pages/%5B...path%5D.astro) for an example.

## Try the fixture

Use the Node version in `.nvmrc`, then run `pnpm install --frozen-lockfile` and `pnpm test`. The test builds a second Astro site against a local fixture server and needs no credentials.

To build against your own CMS, set the three variables in your environment or in `fixtures/micropub-site/.env` and run `pnpm --filter micropub-site-fixture build`.
