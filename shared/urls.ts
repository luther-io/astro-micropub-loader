function baseUrl(name: string, value: string | undefined): string {
  const base = value?.replace(/\/$/, "");
  const url = base && URL.parse(base);
  if (
    !url ||
    url.protocol !== "https:" ||
    !/^\/(?:[\w-]+\/)*[\w-]*$/.test(url.pathname) ||
    base !== url.origin + url.pathname.replace(/\/$/, "")
  ) {
    throw new Error(`${name} must be an HTTPS base URL with a safe path.`);
  }
  return `${base}/`;
}

export const publicBase = baseUrl(
  "MPCMS_PUBLIC_URL",
  import.meta.env.MPCMS_PUBLIC_URL ?? process.env.MPCMS_PUBLIC_URL,
);
const mediaBase = baseUrl(
  "MPCMS_MEDIA_URL",
  import.meta.env.MPCMS_MEDIA_URL ?? process.env.MPCMS_MEDIA_URL,
);

// The CMS appends YYYY/MM/<hash>-<name>-<attempt>-w<tier>.webp to the Site's media prefix.
export function isDisplayImage(value: string): boolean {
  return (
    value.startsWith(mediaBase) &&
    /^\d{4}\/\d{2}\/[a-f0-9]{12}-[a-z0-9-]+-w(?:480|960|1200|1600)\.webp$/.test(
      value.slice(mediaBase.length),
    )
  );
}

export function postPath(permalink: string, slug: string): string {
  // The loader checks the section and slug. Check the raw URL before Astro decodes it.
  const section = permalink.slice(publicBase.length).split("/")[0];
  if (
    !/^[a-z]+$/.test(section) ||
    !/^[\p{L}\p{M}\p{N}_-]+(?: [\p{L}\p{M}\p{N}_-]+)*$/u.test(slug) ||
    permalink !== `${publicBase}${section}/${encodeURIComponent(slug)}/`
  ) {
    throw new Error("Unsafe Micropub permalink.");
  }
  return decodeURIComponent(new URL(permalink).pathname.slice(1, -1));
}
