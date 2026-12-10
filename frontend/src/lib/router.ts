import { useEffect, useState } from "react";

export type AppRoute =
  | { name: "login" }
  | { name: "register" }
  | { name: "projects" }
  | { name: "project"; projectId: string }
  | { name: "endpoint"; projectId: string; endpointId: string }
  | { name: "not_found"; path: string };

export function parseRoute(pathname: string): AppRoute {
  const normalized =
    pathname.length > 1 && pathname.endsWith("/")
      ? pathname.slice(0, -1)
      : pathname;

  if (normalized === "/login") return { name: "login" };
  if (normalized === "/register") return { name: "register" };
  if (normalized === "/" || normalized === "/projects") {
    return { name: "projects" };
  }

  const endpointMatch = normalized.match(
    /^\/projects\/([^/]+)\/endpoints\/([^/]+)$/
  );
  if (endpointMatch) {
    return {
      name: "endpoint",
      projectId: decodeURIComponent(endpointMatch[1]),
      endpointId: decodeURIComponent(endpointMatch[2]),
    };
  }

  const projectMatch = normalized.match(/^\/projects\/([^/]+)$/);
  if (projectMatch) {
    return {
      name: "project",
      projectId: decodeURIComponent(projectMatch[1]),
    };
  }

  return { name: "not_found", path: normalized };
}

export function navigate(to: string, replace = false): void {
  if (window.location.pathname === to) return;
  if (replace) {
    window.history.replaceState(null, "", to);
  } else {
    window.history.pushState(null, "", to);
  }
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export function useAppRoute(): AppRoute {
  const [pathname, setPathname] = useState<string>(
    () => window.location.pathname
  );

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  return parseRoute(pathname);
}
