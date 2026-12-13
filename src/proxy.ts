import { NextResponse, type NextRequest } from "next/server";
import { HERO_VARIANT_COOKIE, HERO_VARIANT_COOKIE_MAX_AGE } from "@/config/experiments";
import { isAuthorized } from "@/lib/dashboard/access";
import { decideVariant, variantPath } from "@/lib/experiments/assignment";

/**
 * Runs before render for three paths:
 *  - "/":          A/B assignment for the landing page (below)
 *  - "/lp/*":      redirect direct visits back through assignment
 *  - "/dashboard": Basic auth for live data, when DASHBOARD_ACCESS_KEY is set
 *
 * A/B assignment for the landing page, decided before render.
 *
 * "/" is rewritten (not redirected) to /lp/a or /lp/b. Both are prerendered
 * static pages, so the visitor gets the right variant in the first byte of
 * HTML: no client-side swap, no flicker, no layout shift, and the URL stays "/".
 *
 * The variant is stored in a first-party cookie that contains only "A" or "B"
 * (no identifier), so returning visitors keep seeing the same page.
 */
export function proxy(request: NextRequest) {
  const { pathname, searchParams } = request.nextUrl;

  // Live (collected) dashboard data is behind Basic auth when an access key is set.
  if (pathname === "/dashboard") {
    const key = process.env.DASHBOARD_ACCESS_KEY?.trim();
    if (key && searchParams.get("data") === "live" && !isAuthorized(request.headers.get("authorization"), key)) {
      return new NextResponse("Authentication required", {
        status: 401,
        headers: { "WWW-Authenticate": 'Basic realm="SoulSync dashboard", charset="UTF-8"', "Cache-Control": "no-store" },
      });
    }
    return NextResponse.next();
  }

  // /lp/* exists only as a rewrite target; a direct visit goes through assignment.
  if (pathname.startsWith("/lp")) {
    return NextResponse.redirect(new URL("/", request.url));
  }

  const decision = decideVariant(searchParams.get("variant"), request.cookies.get(HERO_VARIANT_COOKIE)?.value);

  const target = request.nextUrl.clone();
  target.pathname = variantPath(decision.variant);
  target.searchParams.delete("variant");

  const response = NextResponse.rewrite(target);
  if (decision.setCookie) {
    response.cookies.set(HERO_VARIANT_COOKIE, decision.variant, {
      path: "/",
      maxAge: HERO_VARIANT_COOKIE_MAX_AGE,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
      // Readable by the page so conversion events can be attributed to the variant.
      httpOnly: false,
    });
  }
  return response;
}

export const config = {
  matcher: ["/", "/lp/:path*", "/dashboard"],
};
