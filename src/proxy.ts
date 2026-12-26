import { NextResponse, type NextRequest } from "next/server";

// Retire category variants before rendering, preserving item search and location.
export function proxy(request: NextRequest) {
  const url = request.nextUrl;
  if ((url.pathname === "/" || url.pathname === "/ads") && url.searchParams.has("category")) {
    const destination = url.clone();
    destination.searchParams.delete("category");
    return NextResponse.redirect(destination, 308);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/", "/ads"] };
