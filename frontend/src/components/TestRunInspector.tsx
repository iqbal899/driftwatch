import { useState } from "react";
import { useToast } from "../context/toast-context";
import { formatDateTime, formatJsonSafe } from "../lib/format";
import type { TestRun } from "../types/api";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  ClockIcon,
  CopyIcon,
  XCircleIcon,
} from "./Icons";

interface TestRunInspectorProps {
  testRun: TestRun;
}

export function TestRunInspector({ testRun }: TestRunInspectorProps) {
  const { notify } = useToast();
  const [activeTab, setActiveTab] = useState<
    "assertions" | "contract" | "response"
  >("assertions");

  const assertionResults = testRun.assertionResults ?? [];
  const passedAssertions = assertionResults.filter((a) => a.passed).length;
  const { formatted: formattedBody, isJson } = formatJsonSafe(
    testRun.responseBody
  );

  const handleCopyBody = async () => {
    if (!formattedBody) return;
    try {
      await navigator.clipboard.writeText(formattedBody);
      notify("Response body copied to clipboard", "success");
    } catch {
      notify("Failed to copy response body", "error");
    }
  };

  return (
    <div className="inspector-card">
      <div
        className={`run-banner ${
          testRun.passed === true
            ? "banner-pass"
            : testRun.passed === false
            ? "banner-fail"
            : "banner-neutral"
        }`}
      >
        <div className="run-banner-left">
          {testRun.passed === true ? (
            <CheckCircleIcon size={20} />
          ) : (
            <XCircleIcon size={20} />
          )}
          <div>
            <div className="run-verdict">
              {testRun.passed === true
                ? "Test Passed"
                : testRun.passed === false
                ? "Test Failed"
                : "Inconclusive"}
            </div>
            <div className="run-meta-line">
              <span>{formatDateTime(testRun.runAt)}</span>
              <span>•</span>
              <span className="capitalize">{testRun.triggerType} trigger</span>
            </div>
          </div>
        </div>

        <div className="run-metrics">
          <div className="metric-pill">
            <span className="metric-label">Status</span>
            <span
              className={`metric-val mono ${
                testRun.statusCode === null
                  ? "text-danger"
                  : testRun.statusCode >= 200 && testRun.statusCode < 300
                  ? "text-success"
                  : testRun.statusCode >= 400
                  ? "text-danger"
                  : "text-warn"
              }`}
            >
              {testRun.statusCode ?? "ERR"}
            </span>
          </div>
          <div className="metric-pill">
            <span className="metric-label">Latency</span>
            <span className="metric-val mono">
              <ClockIcon size={13} />{" "}
              {testRun.responseTimeMs !== null
                ? `${testRun.responseTimeMs} ms`
                : "—"}
            </span>
          </div>
          <div className="metric-pill">
            <span className="metric-label">Assertions</span>
            <span className="metric-val mono">
              {passedAssertions}/{assertionResults.length}
            </span>
          </div>
          <div className="metric-pill">
            <span className="metric-label">Contract</span>
            <span
              className={`metric-val ${
                testRun.contractDiff === null
                  ? "muted"
                  : testRun.contractDiff.status === "matched"
                  ? "text-success"
                  : "text-danger"
              }`}
            >
              {testRun.contractDiff === null
                ? "None"
                : testRun.contractDiff.status === "matched"
                ? "Matched"
                : "Drift"}
            </span>
          </div>
        </div>
      </div>

      {testRun.errorMessage ? (
        <div className="alert alert-error run-error-box">
          <AlertTriangleIcon size={16} />
          <div>
            <strong>Execution Error:</strong> {testRun.errorMessage}
          </div>
        </div>
      ) : null}

      <div className="tabs-bar">
        <button
          type="button"
          className={`tab-btn ${activeTab === "assertions" ? "tab-active" : ""}`}
          onClick={() => setActiveTab("assertions")}
        >
          Assertions ({passedAssertions}/{assertionResults.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "contract" ? "tab-active" : ""}`}
          onClick={() => setActiveTab("contract")}
        >
          Contract Drift{" "}
          {testRun.contractDiff?.status === "drift_detected" ? (
            <span className="dot-alert" />
          ) : null}
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "response" ? "tab-active" : ""}`}
          onClick={() => setActiveTab("response")}
        >
          Response Body {isJson ? "(JSON)" : ""}
        </button>
      </div>

      <div className="inspector-body">
        {activeTab === "assertions" ? (
          assertionResults.length === 0 ? (
            <div className="empty-box">
              No assertions were evaluated for this test run.
            </div>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Result</th>
                    <th>Type</th>
                    <th>Operator</th>
                    <th>Expected</th>
                    <th>Actual</th>
                  </tr>
                </thead>
                <tbody>
                  {assertionResults.map((item, idx) => (
                    <tr key={idx}>
                      <td>
                        {item.passed ? (
                          <span className="badge badge-success">Pass</span>
                        ) : (
                          <span className="badge badge-danger">Fail</span>
                        )}
                      </td>
                      <td className="mono">{item.type}</td>
                      <td className="mono muted">{item.operator}</td>
                      <td className="mono">
                        {item.expected !== undefined
                          ? JSON.stringify(item.expected)
                          : "—"}
                      </td>
                      <td className="mono">
                        {item.actual !== undefined
                          ? JSON.stringify(item.actual)
                          : "undefined"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : null}

        {activeTab === "contract" ? (
          testRun.contractDiff === null ? (
            <div className="empty-box">
              No baseline contract schema is configured for this endpoint.
            </div>
          ) : testRun.contractDiff.status === "matched" ? (
            <div className="alert alert-success">
              <CheckCircleIcon size={16} />
              <span>
                Response matches the expected baseline contract with zero drift.
              </span>
            </div>
          ) : (
            <div className="drift-details">
              <div className="alert alert-error">
                <AlertTriangleIcon size={16} />
                <div>
                  <strong>Contract Drift Detected</strong>
                  {testRun.contractDiff.message
                    ? ` — ${testRun.contractDiff.message}`
                    : ""}
                </div>
              </div>

              {testRun.contractDiff.missingFields.length > 0 ? (
                <div className="drift-section">
                  <h4>Missing Required Fields</h4>
                  <div className="chip-list">
                    {testRun.contractDiff.missingFields.map((field) => (
                      <span key={field} className="badge badge-danger mono">
                        - {field}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {testRun.contractDiff.typeMismatches.length > 0 ? (
                <div className="drift-section">
                  <h4>Type Mismatches</h4>
                  <div className="table-wrap">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Field</th>
                          <th>Expected Type</th>
                          <th>Actual Type</th>
                        </tr>
                      </thead>
                      <tbody>
                        {testRun.contractDiff.typeMismatches.map((m, i) => (
                          <tr key={i}>
                            <td className="mono">{m.field}</td>
                            <td className="mono text-success">{m.expected}</td>
                            <td className="mono text-danger">{m.actual}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : null}

              {testRun.contractDiff.unexpectedFields.length > 0 ? (
                <div className="drift-section">
                  <h4>Unexpected Fields</h4>
                  <div className="chip-list">
                    {testRun.contractDiff.unexpectedFields.map((field) => (
                      <span key={field} className="badge badge-warn mono">
                        + {field}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          )
        ) : null}

        {activeTab === "response" ? (
          <div className="response-viewer">
            {formattedBody ? (
              <>
                <div className="response-toolbar">
                  <span className="muted small">
                    {formattedBody.length.toLocaleString()} characters
                  </span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => void handleCopyBody()}
                  >
                    <CopyIcon size={14} /> Copy
                  </button>
                </div>
                <pre className="code-block">{formattedBody}</pre>
              </>
            ) : (
              <div className="empty-box">Empty response body.</div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
