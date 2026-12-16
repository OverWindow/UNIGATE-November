import { isIP, isIPv4, SocketAddress } from "node:net";
import { NextResponse, userAgentFromString, type NextRequest } from "next/server.js";

const metaExternalAgent = /(?:^|[\s;(])meta-externalagent(?:$|[/\s;)])/i;
// Next.js 16.4.6 checks the length before looking up the action in its manifest.
const serverReferenceIdLength = 42;
const pageSections = new Set([
  "credits", "forgot-password", "ibt", "login", "open-source-licenses", "password", "pbt",
  "plans", "privacy", "settings", "signup", "terms", "verify-email", "vocabulary", "writing",
]);
const browserNames = new Set(["Chrome", "Chrome Headless", "Edge", "Firefox", "Safari", "Mobile Safari", "Opera", "Samsung Internet"]);

function maskedIp(forwardedFor: string | null) {
  // The first forwarded address is an unverified hint, never an access-control signal.
  const ip = forwardedFor?.split(",", 1)[0].trim() ?? "";
  const version = isIP(ip);
  if (!version || ip.includes("%")) return null;

  const address = version === 6 ? new SocketAddress({ family: "ipv6", address: ip }).address : ip;
  const ipv4 = address.replace(/^::ffff:/, "");
  if (isIPv4(ipv4)) return ipv4.replace(/\d+$/, "xxx");

  // Expand compressed zeros before keeping only the IPv6 /48 network.
  const [left, right] = address.split("::");
  const head = left ? left.split(":") : [];
  const tail = right ? right.split(":") : [];
  const groups = [...head, ...Array(8 - head.length - tail.length).fill("0"), ...tail];
  return groups.slice(0, 3).join(":") + "::/48";
}

function agentFamily(value: string | null) {
  if (!value) return null;
  const client = value.match(/^(python-requests|python-httpx|curl|wget|go-http-client|axios|postmanruntime|node-fetch|undici|okhttp)(?=[/\s]|$)/i);
  if (client) return client[1].toLowerCase();
  const { browser, isBot } = userAgentFromString(value.slice(0, 512));
  if (isBot || metaExternalAgent.test(value)) return "bot";
  return browser.name && browserNames.has(browser.name) ? browser.name : "other";
}

export function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const match = pathname.match(/^\/(en|id|zh|vi)(?=\/|$)/);
  const pagePath = match ? pathname.slice(match[0].length) || "/" : pathname;
  if (/^\/(login|signup)\/?$/.test(pagePath) && metaExternalAgent.test(request.headers.get("user-agent") ?? "")) {
    return new NextResponse(null, { status: 403, headers: { "Cache-Control": "private, no-store" } });
  }

  const language = match?.[1] ?? "ko";
  const actionId = request.method === "POST" ? request.headers.get("next-action") : null;
  if (actionId !== null && actionId.length !== serverReferenceIdLength) {
    // Never log raw paths, IDs or headers.
    const section = pagePath.split("/", 2)[1];
    console.warn(JSON.stringify({
      event: "topiq.invalid_server_action",
      ip: maskedIp(request.headers.get("x-forwarded-for")),
      userAgent: agentFamily(request.headers.get("user-agent")),
      method: request.method,
      section: pagePath === "/" ? "home" : pageSections.has(section) ? section : "other",
      locale: language,
      actionIdLength: actionId.length,
      hasOrigin: request.headers.has("origin"),
      status: 400,
    }));
    return new NextResponse("Invalid Server Action request.", {
      status: 400,
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Type": "text/plain",
        "x-nextjs-action-not-found": "1",
      },
    });
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-topiq-locale", language);

  if (match) {
    const url = new URL(request.url);
    url.pathname = pagePath;
    return NextResponse.rewrite(url, { request: { headers: requestHeaders } });
  }
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
