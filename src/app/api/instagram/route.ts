import { instagramId } from "@/lib/videoSync";

// Resolve on demand. Instagram signs the media URL for a limited time.
// Redirect so the browser can make byte-range requests directly to the CDN.
export async function GET(request: Request) {
  const code = instagramId.exec(new URL(request.url).searchParams.get("id") ?? "")?.[1];
  if (!code) return new Response(null, { status: 400 });
  try {
    const response = await fetch(`https://www.instagram.com/p/${code}/embed/`, {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (response.ok) {
      const html = await response.text();
      // Embed data is a JSON string containing another JSON document.
      const match = /\\"video_url\\":\\"([^"]+)\\"/.exec(html);
      if (match) {
        const escaped = JSON.parse('"' + match[1] + '"');
        const url = new URL(JSON.parse('"' + escaped + '"'));
        if (url.protocol === "https:" && !url.port && !url.username && !url.password &&
            (url.hostname.endsWith(".cdninstagram.com") || url.hostname.endsWith(".fbcdn.net"))) {
          return new Response(null, {
            status: 307,
            headers: { Location: url.href, "Cache-Control": "private, no-store" },
          });
        }
      }
    }
  } catch {
    // Missing, restricted and malformed embeds all use instrument playback.
  }
  return new Response(null, { status: 502 });
}
