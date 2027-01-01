import { publicBase } from "../../../shared/urls";
import { journal, siteName } from "../journal";

function escape(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export async function GET() {
  const posts = await journal();
  const items = posts.slice(0, 30).map(({ data, date, title, excerpt }) => {
    const url = escape(data.url[0]);
    // RSS readers parse item descriptions as HTML after decoding the XML.
    const descriptionHtml = escape(excerpt || title);
    return `<item><title>${escape(title)}</title><link>${url}</link><guid>${url}</guid>
      <pubDate>${date.toUTCString()}</pubDate><description>${escape(descriptionHtml)}</description></item>`;
  });
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel><title>${escape(siteName)}</title><link>${escape(publicBase)}</link>
    <description>Recent entries from ${escape(siteName)}</description>${items.join("")}</channel></rss>`,
    { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } },
  );
}
