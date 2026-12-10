import { useEffect, useState, type FormEvent } from "react";
import { ChevronRightIcon, PlusIcon, ShieldIcon } from "../components/Icons";
import { Layout } from "../components/Layout";
import { useToast } from "../context/toast-context";
import { ApiClientError, projectsApi } from "../lib/api";
import { formatRelativeTime } from "../lib/format";
import { navigate } from "../lib/router";
import type { Project } from "../types/api";

export function ProjectsPage() {
  const { notify } = useToast();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");

  // Create project modal state
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    projectsApi
      .list()
      .then((list) => {
        if (!cancelled) setProjects(list);
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof ApiClientError
              ? err.message
              : "Failed to load projects."
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const project = await projectsApi.create({
        name: newName.trim(),
        description: newDescription.trim() || undefined,
      });
      setShowCreate(false);
      setNewName("");
      setNewDescription("");
      notify("Project created", "success");
      navigate(`/projects/${project.id}`);
    } catch (err) {
      setCreateError(
        err instanceof ApiClientError ? err.message : "Failed to create project."
      );
    } finally {
      setCreating(false);
    }
  };

  const filtered = projects.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      (p.description ?? "").toLowerCase().includes(q)
    );
  });

  return (
    <Layout breadcrumbs={[{ label: "Projects" }]}>
      <div className="page-header">
        <div>
          <h1>Projects</h1>
          <p className="muted">
            Organize monitored APIs, assertions, baseline contracts, and team access.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowCreate(true)}
        >
          <PlusIcon size={16} /> New Project
        </button>
      </div>

      <div className="toolbar-row">
        <input
          type="search"
          className="search-input"
          placeholder="Filter projects by name or description..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span className="muted small">
          {filtered.length} {filtered.length === 1 ? "project" : "projects"}
        </span>
      </div>

      {error ? <div className="alert alert-error">{error}</div> : null}

      {loading ? (
        <div className="loading-grid">
          <div className="skeleton-card" />
          <div className="skeleton-card" />
          <div className="skeleton-card" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <h3>{projects.length === 0 ? "No projects yet" : "No matching projects"}</h3>
          <p className="muted">
            {projects.length === 0
              ? "Create your first project to start monitoring API endpoints and detecting contract drift."
              : "Try clearing your search filter."}
          </p>
          {projects.length === 0 ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowCreate(true)}
            >
              <PlusIcon size={16} /> Create First Project
            </button>
          ) : null}
        </div>
      ) : (
        <div className="projects-grid">
          {filtered.map((project) => (
            <button
              key={project.id}
              type="button"
              className="project-card"
              onClick={() => navigate(`/projects/${project.id}`)}
            >
              <div className="project-card-top">
                <span className="project-card-title">{project.name}</span>
                <span
                  className={`badge ${
                    project.role === "OWNER" ? "badge-accent" : "badge-neutral"
                  }`}
                >
                  <ShieldIcon size={11} /> {project.role ?? "MEMBER"}
                </span>
              </div>
              <p className="project-card-desc">
                {project.description || "No description provided."}
              </p>
              <div className="project-card-footer">
                <span className="muted small">
                  Updated {formatRelativeTime(project.updatedAt)}
                </span>
                <span className="open-link">
                  Open <ChevronRightIcon size={14} />
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {showCreate ? (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card modal-sm">
            <div className="modal-header">
              <h2>Create Project</h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowCreate(false)}
              >
                ×
              </button>
            </div>
            <form onSubmit={(e) => void handleCreate(e)} className="modal-body-form">
              {createError ? (
                <div className="alert alert-error">{createError}</div>
              ) : null}
              <label className="field">
                <span>Project Name *</span>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Payment Gateway APIs"
                  required
                  maxLength={150}
                />
              </label>
              <label className="field">
                <span>Description</span>
                <textarea
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="Optional description of what APIs this project monitors..."
                  maxLength={500}
                />
              </label>
              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowCreate(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={creating}
                >
                  {creating ? "Creating..." : "Create Project"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </Layout>
  );
}
