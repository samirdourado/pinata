import type { NextRequest } from "next/server";

/**
 * Same-origin proxy to the Pinata API (pinata_back/api). The browser only ever
 * calls /api/... on the app's own origin; the API's address is read here, on
 * the server, at request time (API_URL, never sent to the browser), so the
 * API itself does not need to be reachable from the internet.
 *
 * The session cookie set by the API becomes a first-party cookie of the app.
 */
const API_URL = (process.env.API_URL || "http://localhost:8080").replace(/\/$/, "");

/** Request headers the API uses; everything else stays in the browser. */
const FORWARDED_REQUEST_HEADERS = ["cookie", "content-type"];
/** Response headers the browser needs. */
const FORWARDED_RESPONSE_HEADERS = ["content-type", "cache-control"];

async function forward(request: NextRequest, ctx: RouteContext<"/api/[...path]">) {
  const { path } = await ctx.params;
  const target = `${API_URL}/${path.map(encodeURIComponent).join("/")}${request.nextUrl.search}`;

  const headers = new Headers();
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const hasBody = request.method !== "GET" && request.method !== "HEAD";

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      method: request.method,
      headers,
      body: hasBody ? await request.text() : undefined,
      cache: "no-store",
      redirect: "manual",
    });
  } catch {
    return Response.json(
      { error: "Could not reach the Pinata API. Check that it is running." },
      { status: 502 },
    );
  }

  const responseHeaders = new Headers();
  for (const name of FORWARDED_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) responseHeaders.set(name, value);
  }
  for (const cookie of upstream.headers.getSetCookie()) {
    responseHeaders.append("set-cookie", cookie);
  }
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}

export { forward as GET, forward as POST, forward as PATCH };
