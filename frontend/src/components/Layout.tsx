import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useAuth } from "../context/auth-context";
import { healthApi } from "../lib/api";
import { navigate } from "../lib/router";
import type { HealthResponse } from "../types/api";
import { ActivityIcon, ChevronRightIcon, LogOutIcon } from "./Icons";

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

interface LayoutProps {
  breadcrumbs?: BreadcrumbItem[];
  children: ReactNode;
}

export function Layout({ breadcrumbs = [], children }: LayoutProps) {
  const { user, logout } = useAuth();
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthChecking, setHealthChecking] = useState(false);

  const checkHealth = useCallback(async () => {
    setHealthChecking(true);
    try {
      const res = await healthApi.check();
      setHealth(res);
    } catch {
      setHealth({
        success: false,
        status: "unhealthy",
        database: "disconnected",
      });
    } finally {
      setHealthChecking(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    healthApi
      .check()
      .then((res) => {
        if (!cancelled) setHealth(res);
      })
      .catch(() => {
        if (!cancelled) {
          setHealth({
            success: false,
            status: "unhealthy",
            database: "disconnected",
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = async () => {
    await logout();
    navigate("/login", true);
  };

  const isHealthy = health?.status === "healthy" && health?.database === "connected";

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="topbar-left">
            <button
              type="button"
              className="brand-btn"
              onClick={() => navigate("/")}
            >
              <span className="brand-mark">
                <ActivityIcon size={17} />
              </span>
              <span className="brand-name">DriftWatch</span>
            </button>

            {breadcrumbs.length > 0 ? (
              <nav className="breadcrumbs" aria-label="Breadcrumb">
                {breadcrumbs.map((crumb, idx) => (
                  <span key={`${crumb.label}-${idx}`} className="crumb-item">
                    <ChevronRightIcon size={14} className="crumb-sep" />
                    {crumb.to ? (
                      <button
                        type="button"
                        className="crumb-link"
                        onClick={() => navigate(crumb.to!)}
                      >
                        {crumb.label}
                      </button>
                    ) : (
                      <span className="crumb-current">{crumb.label}</span>
                    )}
                  </span>
                ))}
              </nav>
            ) : null}
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className={`health-pill ${
                health === null
                  ? "health-pending"
                  : isHealthy
                  ? "health-ok"
                  : "health-bad"
              }`}
              onClick={() => void checkHealth()}
              title="Click to re-check API & PostgreSQL health"
            >
              <span className="health-dot" />
              <span>
                {healthChecking
                  ? "Checking..."
                  : health === null
                  ? "Checking API"
                  : isHealthy
                  ? "API & DB Healthy"
                  : "API / DB Offline"}
              </span>
            </button>

            {user ? (
              <div className="user-menu">
                <div className="user-avatar" title={user.email}>
                  {user.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="user-meta">
                  <span className="user-name">{user.name}</span>
                  <span className="user-email">{user.email}</span>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void handleLogout()}
                  title="Sign out"
                >
                  <LogOutIcon size={15} />
                  <span>Logout</span>
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <main className="main-content">{children}</main>
    </div>
  );
}
