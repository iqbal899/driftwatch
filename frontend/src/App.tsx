import { useEffect } from "react";
import { ToastProvider } from "./components/ToastProvider";
import { AuthProvider } from "./context/AuthContext";
import { useAuth } from "./context/auth-context";
import { navigate, useAppRoute } from "./lib/router";
import { AuthPage } from "./pages/AuthPage";
import { EndpointDetailPage } from "./pages/EndpointDetailPage";
import { ProjectDetailPage } from "./pages/ProjectDetailPage";
import { ProjectsPage } from "./pages/ProjectsPage";

function AppRoutes() {
  const { user, loading } = useAuth();
  const route = useAppRoute();

  useEffect(() => {
    if (loading) return;
    if (!user && route.name !== "login" && route.name !== "register") {
      navigate("/login", true);
    } else if (user && (route.name === "login" || route.name === "register")) {
      navigate("/", true);
    }
  }, [loading, user, route.name]);

  if (loading) {
    return (
      <div className="splash-screen">
        <div className="spinner" />
        <span className="muted">Restoring session...</span>
      </div>
    );
  }

  if (!user) {
    return <AuthPage mode={route.name === "register" ? "register" : "login"} />;
  }

  switch (route.name) {
    case "projects":
      return <ProjectsPage />;
    case "project":
      return <ProjectDetailPage key={route.projectId} projectId={route.projectId} />;
    case "endpoint":
      return (
        <EndpointDetailPage
          key={route.endpointId}
          projectId={route.projectId}
          endpointId={route.endpointId}
        />
      );
    case "login":
    case "register":
      return <ProjectsPage />;
    case "not_found":
      return (
        <div className="splash-screen">
          <h2>Page not found</h2>
          <p className="muted">No route matches {route.path}</p>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate("/", true)}
          >
            Go to Projects
          </button>
        </div>
      );
  }
}

export function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </AuthProvider>
  );
}

export default App;
