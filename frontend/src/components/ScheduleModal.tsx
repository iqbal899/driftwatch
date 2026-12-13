import { useState, type FormEvent } from "react";
import { ApiClientError, scheduleApi } from "../lib/api";
import { formatDateTime } from "../lib/format";
import type { Endpoint } from "../types/api";
import { ClockIcon, TrashIcon } from "./Icons";

interface ScheduleModalProps {
  endpoint: Endpoint;
  onClose: () => void;
  onUpdated: (endpoint: Endpoint, nextRunAt: string | null) => void;
}

const CRON_PRESETS = [
  { label: "Every 10s (Demo)", expr: "*/10 * * * * *" },
  { label: "Every 1 min", expr: "* * * * *" },
  { label: "Every 5 min", expr: "*/5 * * * *" },
  { label: "Every 15 min", expr: "*/15 * * * *" },
  { label: "Hourly", expr: "0 * * * *" },
  { label: "Daily (00:00)", expr: "0 0 * * *" },
];

export function ScheduleModal({
  endpoint,
  onClose,
  onUpdated,
}: ScheduleModalProps) {
  const [scheduleCron, setScheduleCron] = useState(
    endpoint.scheduleCron ?? "*/5 * * * *"
  );
  const [isActive, setIsActive] = useState(
    endpoint.scheduleCron ? endpoint.isActive : true
  );
  const [submitting, setSubmitting] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!scheduleCron.trim()) {
      setError("Cron expression cannot be empty.");
      return;
    }

    setSubmitting(true);
    try {
      const result = await scheduleApi.upsert(endpoint.id, {
        scheduleCron: scheduleCron.trim(),
        isActive,
      });
      onUpdated(result.endpoint, result.nextRunAt);
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        const detail = err.errors
          ?.map((issue) => `${issue.field}: ${issue.message}`)
          .join("; ");
        setError(detail ? `${err.message} (${detail})` : err.message);
      } else {
        setError("Failed to save schedule.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async () => {
    setError(null);
    setRemoving(true);
    try {
      const result = await scheduleApi.remove(endpoint.id);
      onUpdated(result.endpoint, null);
      onClose();
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : "Failed to remove schedule."
      );
    } finally {
      setRemoving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card modal-sm">
        <div className="modal-header">
          <div>
            <h2>Scheduled Testing</h2>
            <p className="muted small">
              Automatically execute tests for <strong>{endpoint.name}</strong>
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={onClose}
            aria-label="Close modal"
          >
            ×
          </button>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="modal-body-form">
          {error ? <div className="alert alert-error">{error}</div> : null}

          <div className="form-stack">
            <div className="field">
              <span>Quick Presets</span>
              <div className="preset-grid">
                {CRON_PRESETS.map((preset) => (
                  <button
                    key={preset.expr}
                    type="button"
                    className={`btn btn-sm ${
                      scheduleCron.trim() === preset.expr
                        ? "btn-primary"
                        : "btn-secondary"
                    }`}
                    onClick={() => setScheduleCron(preset.expr)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="field">
              <span>Cron Expression *</span>
              <input
                type="text"
                className="mono-input"
                value={scheduleCron}
                onChange={(e) => setScheduleCron(e.target.value)}
                placeholder="*/5 * * * *"
                required
              />
              <span className="muted small">
                Supports 5-field (<code>min hour day month dow</code>) or 6-field
                with seconds (<code>sec min hour day month dow</code>).
              </span>
            </label>

            <label className="toggle-row">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <div>
                <div className="toggle-title">Enable automatic schedule</div>
                <div className="muted small">
                  {isActive
                    ? "Runs automatically on the configured cron interval."
                    : "Schedule is saved but paused."}
                </div>
              </div>
            </label>

            {endpoint.isActive && endpoint.nextRunAt ? (
              <div className="alert alert-info">
                <ClockIcon size={15} />
                <span>
                  Next scheduled run: <strong>{formatDateTime(endpoint.nextRunAt)}</strong>
                </span>
              </div>
            ) : null}
          </div>

          <div className="modal-footer modal-footer-split">
            <div>
              {endpoint.scheduleCron ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-danger-text"
                  onClick={() => void handleRemove()}
                  disabled={submitting || removing}
                >
                  <TrashIcon size={14} />
                  {removing ? "Removing..." : "Remove Schedule"}
                </button>
              ) : null}
            </div>
            <div className="btn-row">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={onClose}
                disabled={submitting || removing}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submitting || removing}
              >
                {submitting ? "Saving..." : "Save Schedule"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
