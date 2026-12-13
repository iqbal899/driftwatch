import { useEffect, useState, type FormEvent } from "react";
import { EndpointModal } from "../components/EndpointModal";
import {
  ArrowLeftIcon,
  ChevronRightIcon,
  PlayIcon,
  PlusIcon,
  SettingsIcon,
  ShieldIcon,
  TrashIcon,
  UsersIcon,
} from "../components/Icons";
import { Layout } from "../components/Layout";
import { useAuth } from "../context/auth-context";
import { useToast } from "../context/toast-context";
import {
  ApiClientError,
  endpointsApi,
  membersApi,
  projectsApi,
  testRunsApi,
} from "../lib/api";
import { formatRelativeTime, getMethodClass } from "../lib/format";
import { navigate } from "../lib/router";
import type {
  Endpoint,
  EndpointPayload,
  Project,
  ProjectMember,
  ProjectRole,
} from "../types/api";

interface ProjectDetailPageProps {
  projectId: string;
}

type ProjectTab = "endpoints" | "members" | "settings";

export function ProjectDetailPage({ projectId }: ProjectDetailPageProps) {
  const { user } = useAuth();
  const { notify } = useToast();

  const [project, setProject] = useState<Project | null>(null);
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProjectTab>("endpoints");

  // Endpoint create modal & quick-run state
  const [showCreateEndpoint, setShowCreateEndpoint] = useState(false);
  const [runningEndpointId, setRunningEndpointId] = useState<string | null>(null);

  // Member invite form
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviting, setInviting] = useState(false);

  // Settings form
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      projectsApi.getById(projectId),
      endpointsApi.listByProject(projectId),
      membersApi.list(projectId),
    ])
      .then(([proj, eps, mems]) => {
        if (cancelled) return;
        setProject(proj);
        setEndpoints(eps);
        setMembers(mems);
        setEditName(proj.name);
        setEditDescription(proj.description ?? "");
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof ApiClientError ? err.message : "Failed to load project."
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [projectId]);

  const isOwner = project?.role === "OWNER";

  const handleCreateEndpoint = async (payload: EndpointPayload) => {
    const created = await endpointsApi.create(projectId, payload);
    setEndpoints((prev) => [created, ...prev]);
    notify("Endpoint created", "success", created.name);
  };

  const handleQuickRun = async (endpoint: Endpoint) => {
    setRunningEndpointId(endpoint.id);
    try {
      const run = await testRunsApi.trigger(endpoint.id);
      setEndpoints((prev) =>
        prev.map((ep) =>
          ep.id === endpoint.id ? { ...ep, lastRunAt: run.runAt } : ep
        )
      );
      notify(
        run.passed ? "Test Passed" : "Test Failed",
        run.passed ? "success" : "error",
        `${endpoint.name} — HTTP ${run.statusCode ?? "ERR"} (${run.responseTimeMs ?? 0} ms)`
      );
      navigate(`/projects/${projectId}/endpoints/${endpoint.id}`);
    } catch (err) {
      notify(
        "Execution failed",
        "error",
        err instanceof ApiClientError ? err.message : "Could not run test."
      );
    } finally {
      setRunningEndpointId(null);
    }
  };

  const handleInviteMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setInviting(true);
    try {
      const added = await membersApi.add(projectId, inviteEmail.trim());
      setMembers((prev) => [
        ...prev,
        {
          ...added,
          joinedAt: new Date().toISOString(),
        },
      ]);
      setInviteEmail("");
      notify("Member added", "success", `${added.email} joined as MEMBER`);
    } catch (err) {
      notify(
        "Could not add member",
        "error",
        err instanceof ApiClientError ? err.message : "Request failed"
      );
    } finally {
      setInviting(false);
    }
  };

  const handleRoleChange = async (userId: string, role: ProjectRole) => {
    try {
      await membersApi.updateRole(projectId, userId, role);
      setMembers((prev) =>
        prev.map((m) => (m.userId === userId ? { ...m, role } : m))
      );
      notify("Role updated", "success");
    } catch (err) {
      notify(
        "Failed to update role",
        "error",
        err instanceof ApiClientError ? err.message : "Request failed"
      );
    }
  };

  const handleRemoveMember = async (member: ProjectMember) => {
    if (
      !window.confirm(
        `Remove ${member.name} (${member.email}) from this project?`
      )
    ) {
      return;
    }
    try {
      await membersApi.remove(projectId, member.userId);
      setMembers((prev) => prev.filter((m) => m.userId !== member.userId));
      notify("Member removed", "info");
    } catch (err) {
      notify(
        "Failed to remove member",
        "error",
        err instanceof ApiClientError ? err.message : "Request failed"
      );
    }
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const updated = await projectsApi.update(projectId, {
        name: editName.trim(),
        description: editDescription.trim(),
      });
      setProject((prev) => (prev ? { ...prev, ...updated } : updated));
      notify("Project settings updated", "success");
    } catch (err) {
      notify(
        "Failed to update project",
        "error",
        err instanceof ApiClientError ? err.message : "Request failed"
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDeleteProject = async () => {
    if (
      !window.confirm(
        `Permanently delete project "${project?.name}" and all its endpoints and test history?`
      )
    ) {
      return;
    }
    setDeletingProject(true);
    try {
      await projectsApi.delete(projectId);
      notify("Project deleted", "info");
      navigate("/", true);
    } catch (err) {
      notify(
        "Failed to delete project",
        "error",
        err instanceof ApiClientError ? err.message : "Request failed"
      );
      setDeletingProject(false);
    }
  };

  if (loading) {
    return (
      <Layout breadcrumbs={[{ label: "Projects", to: "/" }, { label: "..." }]}>
        <div className="loading-stack">
          <div className="skeleton-card" />
          <div className="skeleton-card" />
        </div>
      </Layout>
    );
  }

  if (error || !project) {
    return (
      <Layout breadcrumbs={[{ label: "Projects", to: "/" }, { label: "Error" }]}>
        <div className="empty-state">
          <h3>Unable to open project</h3>
          <p className="muted">{error ?? "Project not found."}</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate("/")}
          >
            <ArrowLeftIcon size={15} /> Back to Projects
          </button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout
      breadcrumbs={[
        { label: "Projects", to: "/" },
        { label: project.name },
      ]}
    >
      <div className="page-header">
        <div>
          <div className="title-with-badge">
            <h1>{project.name}</h1>
            <span
              className={`badge ${
                isOwner ? "badge-accent" : "badge-neutral"
              }`}
            >
              <ShieldIcon size={11} /> {project.role ?? "MEMBER"}
            </span>
          </div>
          <p className="muted">
            {project.description || "No project description."}
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={() => setShowCreateEndpoint(true)}
        >
          <PlusIcon size={16} /> New Endpoint
        </button>
      </div>

      <div className="tabs-bar page-tabs">
        <button
          type="button"
          className={`tab-btn ${activeTab === "endpoints" ? "tab-active" : ""}`}
          onClick={() => setActiveTab("endpoints")}
        >
          Endpoints ({endpoints.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "members" ? "tab-active" : ""}`}
          onClick={() => setActiveTab("members")}
        >
          <UsersIcon size={14} /> Team Members ({members.length})
        </button>
        {isOwner ? (
          <button
            type="button"
            className={`tab-btn ${activeTab === "settings" ? "tab-active" : ""}`}
            onClick={() => setActiveTab("settings")}
          >
            <SettingsIcon size={14} /> Settings
          </button>
        ) : null}
      </div>

      {activeTab === "endpoints" ? (
        endpoints.length === 0 ? (
          <div className="empty-state">
            <h3>No endpoints configured yet</h3>
            <p className="muted">
              Add an API endpoint with assertions and an optional baseline contract
              schema to run your first test.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setShowCreateEndpoint(true)}
            >
              <PlusIcon size={16} /> Create Endpoint
            </button>
          </div>
        ) : (
          <div className="endpoints-list">
            {endpoints.map((ep) => (
              <div key={ep.id} className="endpoint-row-card">
                <div
                  className="endpoint-row-main"
                  onClick={() =>
                    navigate(`/projects/${projectId}/endpoints/${ep.id}`)
                  }
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      navigate(`/projects/${projectId}/endpoints/${ep.id}`);
                    }
                  }}
                >
                  <div className="endpoint-row-top">
                    <span className={`method-pill ${getMethodClass(ep.method)}`}>
                      {ep.method}
                    </span>
                    <span className="endpoint-row-name">{ep.name}</span>
                    {ep.contract ? (
                      <span className="badge badge-info">Contract</span>
                    ) : null}
                    {ep.scheduleCron ? (
                      <span
                        className={`badge mono ${
                          ep.isActive ? "badge-success" : "badge-neutral"
                        }`}
                      >
                        {ep.isActive ? "Scheduled" : "Paused"}: {ep.scheduleCron}
                      </span>
                    ) : null}
                    <span className="badge badge-neutral">
                      {ep.assertions.length}{" "}
                      {ep.assertions.length === 1 ? "assertion" : "assertions"}
                    </span>
                  </div>
                  <div className="endpoint-row-url mono">{ep.url}</div>
                  <div className="endpoint-row-meta muted small">
                    <span>Last run: {formatRelativeTime(ep.lastRunAt)}</span>
                    <span>•</span>
                    <span>Timeout: {ep.timeoutMs} ms</span>
                  </div>
                </div>

                <div className="endpoint-row-actions">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={runningEndpointId === ep.id}
                    onClick={() => void handleQuickRun(ep)}
                  >
                    <PlayIcon size={13} />
                    {runningEndpointId === ep.id ? "Running..." : "Run Test"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() =>
                      navigate(`/projects/${projectId}/endpoints/${ep.id}`)
                    }
                    title="Inspect endpoint"
                  >
                    <ChevronRightIcon size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )
      ) : null}

      {activeTab === "members" ? (
        <div className="panel-stack">
          {isOwner ? (
            <div className="card">
              <h3>Add Project Member</h3>
              <p className="muted small">
                Invite an existing registered DriftWatch user by their email address.
              </p>
              <form
                onSubmit={(e) => void handleInviteMember(e)}
                className="inline-form"
              >
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@example.com"
                  required
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={inviting}
                >
                  {inviting ? "Adding..." : "Add Member"}
                </button>
              </form>
            </div>
          ) : null}

          <div className="card">
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th>Joined</th>
                    {isOwner ? <th>Actions</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {members.map((member) => {
                    const isSelf = member.userId === user?.id;
                    return (
                      <tr key={member.userId}>
                        <td>
                          <strong>{member.name}</strong>{" "}
                          {isSelf ? (
                            <span className="muted small">(you)</span>
                          ) : null}
                        </td>
                        <td className="mono">{member.email}</td>
                        <td>
                          {isOwner ? (
                            <select
                              value={member.role}
                              onChange={(e) =>
                                void handleRoleChange(
                                  member.userId,
                                  e.target.value as ProjectRole
                                )
                              }
                            >
                              <option value="OWNER">OWNER</option>
                              <option value="MEMBER">MEMBER</option>
                            </select>
                          ) : (
                            <span className="badge badge-neutral">
                              {member.role}
                            </span>
                          )}
                        </td>
                        <td className="muted small">
                          {formatRelativeTime(member.joinedAt)}
                        </td>
                        {isOwner ? (
                          <td>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm btn-danger-text"
                              onClick={() => void handleRemoveMember(member)}
                            >
                              <TrashIcon size={14} /> Remove
                            </button>
                          </td>
                        ) : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {activeTab === "settings" && isOwner ? (
        <div className="panel-stack">
          <div className="card">
            <h3>General Settings</h3>
            <form
              onSubmit={(e) => void handleSaveSettings(e)}
              className="form-stack"
            >
              <label className="field">
                <span>Project Name</span>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                  maxLength={150}
                />
              </label>
              <label className="field">
                <span>Description</span>
                <textarea
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  maxLength={500}
                />
              </label>
              <div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={savingSettings}
                >
                  {savingSettings ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>

          <div className="card danger-zone">
            <h3>Danger Zone</h3>
            <p className="muted small">
              Deleting this project permanently removes all endpoints, baseline
              contracts, and historical test runs.
            </p>
            <div>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void handleDeleteProject()}
                disabled={deletingProject}
              >
                <TrashIcon size={15} />
                {deletingProject ? "Deleting..." : "Delete Project"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showCreateEndpoint ? (
        <EndpointModal
          mode="create"
          onClose={() => setShowCreateEndpoint(false)}
          onSubmit={handleCreateEndpoint}
        />
      ) : null}
    </Layout>
  );
}
