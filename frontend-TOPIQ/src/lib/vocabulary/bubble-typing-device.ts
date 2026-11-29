import { headers } from "next/headers";
import { userAgent } from "next/server";

export async function bubbleTypingAvailability() {
  const requestHeaders = await headers();
  const { device, os } = userAgent({ headers: requestHeaders });
  const platform = requestHeaders.get("sec-ch-ua-platform");
  if (device.type || requestHeaders.get("sec-ch-ua-mobile") === "?1" ||
      platform === '"Android"' || os.name === "Android" || os.name === "iOS") return false;

  // iPad Safari can send a Mac user agent in desktop mode.
  return requestHeaders.get("user-agent")?.includes("Macintosh") ? null : true;
}
