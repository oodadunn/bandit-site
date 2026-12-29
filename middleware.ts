import { NextRequest, NextResponse } from "next/server";
import {
  FV_WIRE_PRIVATE_PATH,
  isFvWireAllowedPath,
  isFvWireHost,
  normalizeHost,
} from "@/lib/fvwire-host";

export function middleware(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  const host = normalizeHost(
    request.headers.get("x-forwarded-host") || request.headers.get("host") || request.nextUrl.host
  );
  requestHeaders.set("x-bandit-pathname", request.nextUrl.pathname);
  requestHeaders.set("x-bandit-host", host);

  if (isFvWireHost(host) && !isFvWireAllowedPath(request.nextUrl.pathname)) {
    const rewriteUrl = request.nextUrl.clone();
    rewriteUrl.pathname = FV_WIRE_PRIVATE_PATH;
    return NextResponse.rewrite(rewriteUrl, { request: { headers: requestHeaders } });
  }

  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|mp4|pdf)$).*)"],
};
