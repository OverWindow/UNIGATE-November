import { NextResponse, type NextRequest } from "next/server";

const metaExternalAgent = /(?:^|[\s;(])meta-externalagent(?:$|[/\s;)])/i;

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const match = pathname.match(/^\/(en|id)(?=\/|$)/);
  const pagePath = match ? pathname.slice(match[0].length) || "/" : pathname;
  if (/^\/(login|signup)\/?$/.test(pagePath) && metaExternalAgent.test(request.headers.get("user-agent") ?? "")) {
    return new NextResponse(null, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  }

  const language = match?.[1] ?? "ko";
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-topiq-locale", language);

  if (match) {
    const url = request.nextUrl.clone();
    url.pathname = pagePath;
    return NextResponse.rewrite(url, { request: { headers: requestHeaders } });
  }
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
