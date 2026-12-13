import { useCallback, useEffect, useState } from "react";
import { EndpointModal } from "../components/EndpointModal";
import { ScheduleModal } from "../components/ScheduleModal";
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  ClockIcon,
  EditIcon,
  PlayIcon,
  RefreshIcon,
  TrashIcon,
  XCircleIcon,
} from "../components/Icons";
import { Layout } from "../components/Layout";
import { TestRunInspector } from "../components/TestRunInspector";
import { useToast } from "../context/toast-context";
import {
  ApiClientError,
  endpointsApi,
  projectsApi,
  testRunsApi,
} from "../lib/api";
import { formatDateTime, formatRelativeTime, getMethodClass } from "../lib/format";
import { navigate } from "../lib/router";
import type {
  Endpoint,
  EndpointPayload,
  PaginationMeta,
  Project,
  TestRun,
} from "../types/api";

interface EndpointDetailPageProps {
  projectId: string;
  endpointId: string;
}

export function EndpointDetailPage({
  projectId,
  endpointId,
}: EndpointDetailPageProps) {
  const { notify } = useToast();

  const [project, setProject] = useState<Project | null>(null);
  const [endpoint, setEndpoint] = useState<Endpoint | null>(null);
  const [testRuns, setTestRuns] = useState<TestRun[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | null>(null);
  const [page, setPage] = useState(1);
  const [selectedRun, setSelectedRun] = useState<TestRun | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadingRuns, setLoadingRuns] = useState(false);
  const [runningTest, setRunningTest] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRuns = useCallback(
    async (targetPage: number, selectFirst = false) => {
      setLoadingRuns(true);
      try {
        const res = await testRunsApi.listByEndpoint(
          endpointId,
          targetPage,
          12
        );
        setTestRuns(res.testRuns);
        setPagination(res.pagination);
        if (selectFirst && res.testRuns.length > 0) {
          setSelectedRun(res.testRuns[0]);
        }
      } catch (err) {
        notify(
          "Could not load test history",
          "error",
          err instanceof ApiClientError ? err.message : "Request failed"
        );
      } finally {
        setLoadingRuns(false);
      }
    },
    [endpointId, notify]
  );

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      projectsApi.getById(projectId),
      endpointsApi.getById(endpointId),
      testRunsApi.listByEndpoint(endpointId, 1, 12),
    ])
      .then(([proj, ep, runsRes]) => {
        if (cancelled) return;
        setProject(proj);
        setEndpoint(ep);
        setTestRuns(runsRes.testRuns);
        setPagination(runsRes.pagination);
        setSelectedRun(runsRes.testRuns[0] ?? null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof ApiClientError
            ? err.message
            : "Failed to load endpoint."
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [projectId, endpointId]);

  const handleRunTest = async () => {
    if (!endpoint) return;
    setRunningTest(true);
    try {
      const run = await testRunsApi.trigger(endpoint.id);
      setSelectedRun(run);
      setEndpoint((prev) => (prev ? { ...prev, lastRunAt: run.runAt } : prev));
      setPage(1);
      await loadRuns(1, false);
      notify(
        run.passed ? "Test Passed" : "Test Failed",
        run.passed ? "success" : "error",
        `HTTP ${run.statusCode ?? "ERR"} • ${run.responseTimeMs ?? 0} ms`
      );
    } catch (err) {
      notify(
        "Test execution error",
        "error",
        err instanceof ApiClientError ? err.message : "Failed to trigger run."
      );
    } finally {
      setRunningTest(false);
    }
  };

  const handleUpdateEndpoint = async (payload: EndpointPayload) => {
    if (!endpoint) return;
    const updated = await endpointsApi.update(endpoint.id, payload);
    setEndpoint(updated);
    notify("Endpoint updated", "success");
  };

  const handleDeleteEndpoint = async () => {
    if (!endpoint) return;
    if (
      !window.confirm(
        `Delete endpoint "${endpoint.name}" and all its test run history?`
      )
    ) {
      return;
    }
    try {
      await endpointsApi.delete(endpoint.id);
      notify("Endpoint deleted", "info");
      navigate(`/projects/${projectId}`, true);
    } catch (err) {
      notify(
        "Failed to delete endpoint",
        "error",
        err instanceof ApiClientError ? err.message : "Request failed"
      );
    }
  };

  const handleScheduleUpdated = (
    updatedEndpoint: Endpoint,
    nextRunAt: string | null
  ) => {
    setEndpoint({ ...updatedEndpoint, nextRunAt });
    notify(
      updatedEndpoint.scheduleCron
        ? updatedEndpoint.isActive
          ? "Schedule activated"
          : "Schedule saved (paused)"
        : "Schedule removed",
      "success",
      updatedEndpoint.scheduleCron
        ? `Cron: ${updatedEndpoint.scheduleCron}`
        : undefined
    );
  };

  useEffect(() => {
    if (!endpoint?.isActive || !endpoint?.scheduleCron || page !== 1) {
      return;
    }

    const timer = window.setInterval(() => {
      Promise.all([
        endpointsApi.getById(endpointId),
        testRunsApi.listByEndpoint(endpointId, 1, 12),
      ])
        .then(([ep, runsRes]) => {
          setEndpoint(ep);
          setTestRuns(runsRes.testRuns);
          setPagination(runsRes.pagination);
        })
        .catch(() => {
          // Ignore background poll failures
        });
    }, 10000);

    return () => window.clearInterval(timer);
  }, [endpoint?.isActive, endpoint?.scheduleCron, endpointId, page]);

  const handlePageChange = (nextPage: number) => {
    setPage(nextPage);
    void loadRuns(nextPage, false);
  };

  if (loading) {
    return (
      <Layout
        breadcrumbs={[
          { label: "Projects", to: "/" },
          { label: "...", to: `/projects/${projectId}` },
          { label: "Endpoint" },
        ]}
      >
        <div className="loading-stack">
          <div className="skeleton-card" />
          <div className="skeleton-card" />
        </div>
      </Layout>
    );
  }

  if (error || !endpoint) {
    return (
      <Layout
        breadcrumbs={[
          { label: "Projects", to: "/" },
          { label: project?.name ?? "Project", to: `/projects/${projectId}` },
          { label: "Not Found" },
        ]}
      >
        <div className="empty-state">
          <h3>Unable to load endpoint</h3>
          <p className="muted">{error ?? "Endpoint not found."}</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate(`/projects/${projectId}`)}
          >
            <ArrowLeftIcon size={15} /> Back to Project
          </button>
        </div>
      </Layout>
    );
  }

  return (
    <Layout
      breadcrumbs={[
        { label: "Projects", to: "/" },
        { label: project?.name ?? "Project", to: `/projects/${projectId}` },
        { label: endpoint.name },
      ]}
    >
      <div className="page-header endpoint-header">
        <div className="endpoint-title-block">
          <div className="title-with-badge">
            <span className={`method-pill ${getMethodClass(endpoint.method)}`}>
              {endpoint.method}
            </span>
            <h1>{endpoint.name}</h1>
          </div>
          <div className="endpoint-url-line mono">{endpoint.url}</div>
          <div className="endpoint-meta-chips">
            <span className="badge badge-neutral">
              Auth: {endpoint.authConfig?.type ?? "none"}
            </span>
            <span className="badge badge-neutral">
              Timeout: {endpoint.timeoutMs} ms
            </span>
            <span className="badge badge-neutral">
              Assertions: {endpoint.assertions.length}
            </span>
            <span
              className={`badge ${
                endpoint.contract ? "badge-info" : "badge-neutral"
              }`}
            >
              {endpoint.contract ? "Contract Enabled" : "No Contract"}
            </span>
            <span
              className={`badge mono ${
                endpoint.scheduleCron
                  ? endpoint.isActive
                    ? "badge-success"
                    : "badge-neutral"
                  : "badge-neutral"
              }`}
            >
              <ClockIcon size={11} />
              {endpoint.scheduleCron
                ? `${endpoint.isActive ? "Scheduled" : "Paused"}: ${
                    endpoint.scheduleCron
                  }`
                : "Not Scheduled"}
            </span>
            {endpoint.isActive && endpoint.nextRunAt ? (
              <span className="muted small">
                Next run: {formatDateTime(endpoint.nextRunAt)}
              </span>
            ) : null}
            <span className="muted small">
              Last run: {formatRelativeTime(endpoint.lastRunAt)}
            </span>
          </div>
        </div>

        <div className="btn-row">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowScheduleModal(true)}
          >
            <ClockIcon size={15} /> Schedule
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setShowEditModal(true)}
          >
            <EditIcon size={15} /> Edit
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-danger-text"
            onClick={() => void handleDeleteEndpoint()}
            title="Delete endpoint"
          >
            <TrashIcon size={15} />
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleRunTest()}
            disabled={runningTest}
          >
            <PlayIcon size={15} />
            {runningTest ? "Running Test..." : "Run Test Now"}
          </button>
        </div>
      </div>

      <div className="workbench-grid">
        <aside className="history-panel card">
          <div className="history-header">
            <h3>Run History</h3>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => void loadRuns(page, false)}
              disabled={loadingRuns}
              title="Refresh run history"
            >
              <RefreshIcon size={14} />
            </button>
          </div>

          {testRuns.length === 0 ? (
            <div className="empty-box">
              No runs yet. Click <strong>Run Test Now</strong> to execute this
              endpoint.
            </div>
          ) : (
            <>
              <div className="history-list">
                {testRuns.map((run) => {
                  const isSelected = selectedRun?.id === run.id;
                  const hasDrift = run.contractDiff?.status === "drift_detected";
                  return (
                    <button
                      key={run.id}
                      type="button"
                      className={`history-item ${
                        isSelected ? "history-item-active" : ""
                      }`}
                      onClick={() => setSelectedRun(run)}
                    >
                      <div className="history-item-top">
                        <span
                          className={`status-inline ${
                            run.passed === true
                              ? "text-success"
                              : run.passed === false
                              ? "text-danger"
                              : "muted"
                          }`}
                        >
                          {run.passed === true ? (
                            <CheckCircleIcon size={14} />
                          ) : (
                            <XCircleIcon size={14} />
                          )}
                          {run.statusCode ?? "ERR"}
                        </span>
                        <span className="mono small muted">
                          {run.responseTimeMs !== null
                            ? `${run.responseTimeMs} ms`
                            : "—"}
                        </span>
                      </div>
                      <div className="history-item-bottom">
                        <span className="small muted">
                          {formatDateTime(run.runAt)}
                        </span>
                        <div className="btn-row">
                          {run.triggerType === "scheduled" ? (
                            <span className="badge badge-info badge-xs">
                              Auto
                            </span>
                          ) : null}
                          {hasDrift ? (
                            <span className="badge badge-danger badge-xs">
                              Drift
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {pagination && pagination.totalPages > 1 ? (
                <div className="pagination-bar">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={page <= 1 || loadingRuns}
                    onClick={() => handlePageChange(page - 1)}
                  >
                    Prev
                  </button>
                  <span className="small muted">
                    Page {pagination.page} / {pagination.totalPages}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={page >= pagination.totalPages || loadingRuns}
                    onClick={() => handlePageChange(page + 1)}
                  >
                    Next
                  </button>
                </div>
              ) : null}
            </>
          )}
        </aside>

        <section className="inspector-column">
          {selectedRun ? (
            <TestRunInspector testRun={selectedRun} />
          ) : (
            <div className="empty-state">
              <h3>Ready to test {endpoint.name}</h3>
              <p className="muted">
                Click <strong>Run Test Now</strong> to send a live request, evaluate
                your {endpoint.assertions.length} assertions, and validate the
                response contract.
              </p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleRunTest()}
                disabled={runningTest}
              >
                <PlayIcon size={15} />
                {runningTest ? "Running Test..." : "Run First Test"}
              </button>
            </div>
          )}
        </section>
      </div>

      {showEditModal ? (
        <EndpointModal
          mode="edit"
          initialEndpoint={endpoint}
          onClose={() => setShowEditModal(false)}
          onSubmit={handleUpdateEndpoint}
        />
      ) : null}

      {showScheduleModal ? (
        <ScheduleModal
          endpoint={endpoint}
          onClose={() => setShowScheduleModal(false)}
          onUpdated={handleScheduleUpdated}
        />
      ) : null}
    </Layout>
  );
}
