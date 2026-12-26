import { NextResponse } from "next/server";
import { extractRoleFromToken } from "@/utils/Auth/middlewareUtils";

function getHomeByRole(role) {
  switch (role) {
    case "VENDOR_MANAGER":
      return "/user";
    case "BUSINESS_USER":
      return "/business-user/digital-initiative";
    case "IT_VENDOR":
      return "/vendor/openings";
    case "HIRING_MANAGER":
      return "/hiring-manager/openings";
    default:
      return "/";
  }
}

export function middleware(request) {
  const path = request.nextUrl.pathname;

  const isPublicPath =
    path === "/login" ||
    path === "/register" ||
    path === "/setup-totp" ||
    path.startsWith("/api/");

  const accessToken = request.cookies.get("access_token")?.value;
  const refreshToken = request.cookies.get("refresh_token")?.value;
  const registrationToken = request.cookies.get("registration_token")?.value;

  const isAuthenticated = !!accessToken && !!refreshToken;
  const isRegistering = !!registrationToken;

  const response = NextResponse.next();
  let userRole = null;

  if (isAuthenticated && accessToken) {
    userRole = extractRoleFromToken(accessToken);

    if (userRole) {
      response.cookies.set("role", userRole, {
        httpOnly: false,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 60 * 60 * 24,
      });
    } else {
      response.cookies.delete("role");
    }
  } else if (!isAuthenticated) {
    response.cookies.delete("role");
  }

  if (isRegistering) {
    if (path !== "/setup-totp") {
      return NextResponse.redirect(new URL("/setup-totp", request.url));
    }
    return response;
  }

  if (isPublicPath && isAuthenticated && userRole) {
    const target = getHomeByRole(userRole);
    if (target !== "/") {
      return NextResponse.redirect(new URL(target, request.url));
    }
  }

  if (!isPublicPath && !isAuthenticated) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Authenticated users with no recognized role must not reach role-scoped routes
  if (isAuthenticated && !userRole && !isPublicPath) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  // Strict UI-level RBAC route guards
  if (isAuthenticated && userRole) {
    if (path.startsWith("/vendor") && userRole !== "IT_VENDOR") {
      return NextResponse.redirect(new URL(getHomeByRole(userRole), request.url));
    }
    if (path.startsWith("/hiring-manager") && userRole !== "HIRING_MANAGER") {
      return NextResponse.redirect(new URL(getHomeByRole(userRole), request.url));
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/user/:path*",
    "/vendor/:path*",
    "/hiring-manager/:path*",
    "/business-user/:path*",
    "/login",
    "/register",
    "/setup-totp",
  ],
};
