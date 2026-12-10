import { useState, type FormEvent } from "react";
import { ApiClientError } from "../lib/api";
import type {
  AssertionRule,
  AuthConfig,
  BodyType,
  BodyFieldAssertion,
  Endpoint,
  EndpointPayload,
  HeaderAssertion,
  HttpMethod,
  LatencyAssertion,
  StatusCodeAssertion,
} from "../types/api";
import { PlusIcon, TrashIcon } from "./Icons";

interface KeyValuePair {
  key: string;
  value: string;
}

type AssertionDraft =
  | {
      type: "status_code";
      operator: StatusCodeAssertion["operator"];
      expectedText: string;
    }
  | {
      type: "latency";
      operator: LatencyAssertion["operator"];
      thresholdText: string;
    }
  | {
      type: "body_field";
      field: string;
      operator: BodyFieldAssertion["operator"];
      expectedText: string;
    }
  | {
      type: "header";
      header: string;
      operator: HeaderAssertion["operator"];
      expectedText: string;
    };

interface EndpointModalProps {
  mode: "create" | "edit";
  initialEndpoint?: Endpoint;
  onClose: () => void;
  onSubmit: (payload: EndpointPayload) => Promise<void>;
}

type ModalTab = "request" | "auth" | "assertions" | "contract";

const HTTP_METHODS: HttpMethod[] = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
];

const BODY_TYPES: BodyType[] = ["none", "json", "form", "text"];

const MASKED_SECRET = "••••••••";

const SAMPLE_CONTRACT = {
  type: "object",
  required: ["id"],
  properties: {
    id: { type: "number" },
  },
};

function recordToPairs(record?: Record<string, string> | null): KeyValuePair[] {
  if (!record) return [];
  return Object.entries(record).map(([key, value]) => ({ key, value }));
}

function pairsToRecord(pairs: KeyValuePair[]): Record<string, string> {
  const result: Record<string, string> = {};
  for (const pair of pairs) {
    const trimmedKey = pair.key.trim();
    if (trimmedKey) {
      result[trimmedKey] = pair.value;
    }
  }
  return result;
}

function serializeInitialBody(body: unknown): string {
  if (body === null || body === undefined) return "";
  if (typeof body === "string") return body;
  try {
    return JSON.stringify(body, null, 2);
  } catch {
    return String(body);
  }
}

function assertionsToDrafts(rules?: AssertionRule[]): AssertionDraft[] {
  if (!rules) {
    return [
      { type: "status_code", operator: "equals", expectedText: "200" },
    ];
  }
  return rules.map((rule) => {
    switch (rule.type) {
      case "status_code":
        return {
          type: "status_code",
          operator: rule.operator,
          expectedText: Array.isArray(rule.expected)
            ? rule.expected.join(", ")
            : String(rule.expected ?? "200"),
        };
      case "latency":
        return {
          type: "latency",
          operator: rule.operator,
          thresholdText: String(rule.thresholdMs ?? 2000),
        };
      case "body_field":
        return {
          type: "body_field",
          field: rule.field ?? "",
          operator: rule.operator,
          expectedText:
            rule.expected === undefined ? "" : String(rule.expected),
        };
      case "header":
        return {
          type: "header",
          header: rule.header ?? "",
          operator: rule.operator,
          expectedText: rule.expected ?? "",
        };
    }
  });
}

function parseBodyFieldExpected(raw: string): unknown {
  const trimmed = raw.trim();
  if (trimmed === "true") return true;
  if (trimmed === "false") return false;
  if (trimmed === "null") return null;
  if (trimmed !== "" && !Number.isNaN(Number(trimmed))) {
    return Number(trimmed);
  }
  return raw;
}

export function EndpointModal({
  mode,
  initialEndpoint,
  onClose,
  onSubmit,
}: EndpointModalProps) {
  const [activeTab, setActiveTab] = useState<ModalTab>("request");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Request fields
  const [name, setName] = useState(initialEndpoint?.name ?? "");
  const [url, setUrl] = useState(initialEndpoint?.url ?? "");
  const [method, setMethod] = useState<HttpMethod>(
    initialEndpoint?.method ?? "GET"
  );
  const [timeoutMs, setTimeoutMs] = useState(
    String(initialEndpoint?.timeoutMs ?? 10000)
  );
  const [queryPairs, setQueryPairs] = useState<KeyValuePair[]>(() =>
    recordToPairs(initialEndpoint?.queryParams)
  );
  const [headerPairs, setHeaderPairs] = useState<KeyValuePair[]>(() =>
    recordToPairs(initialEndpoint?.headers)
  );
  const [bodyType, setBodyType] = useState<BodyType>(
    initialEndpoint?.bodyType ?? "none"
  );
  const [bodyText, setBodyText] = useState(() =>
    serializeInitialBody(initialEndpoint?.body)
  );

  // Auth fields
  const initialAuth = initialEndpoint?.authConfig ?? { type: "none" };
  const [authType, setAuthType] = useState<AuthConfig["type"]>(
    initialAuth.type
  );
  const [bearerToken, setBearerToken] = useState(
    initialAuth.type === "bearer" ? initialAuth.token : ""
  );
  const [basicUsername, setBasicUsername] = useState(
    initialAuth.type === "basic" ? initialAuth.username : ""
  );
  const [basicPassword, setBasicPassword] = useState(
    initialAuth.type === "basic" ? initialAuth.password : ""
  );
  const [apiKeyHeader, setApiKeyHeader] = useState(
    initialAuth.type === "api_key" ? initialAuth.header : "X-API-Key"
  );
  const [apiKeyValue, setApiKeyValue] = useState(
    initialAuth.type === "api_key" ? initialAuth.value : ""
  );

  // Assertions (draft state for smooth editing without cursor/value snapping)
  const [assertions, setAssertions] = useState<AssertionDraft[]>(() =>
    assertionsToDrafts(initialEndpoint?.assertions as AssertionRule[] | undefined)
  );

  // Contract
  const [contractText, setContractText] = useState(() =>
    initialEndpoint?.contract
      ? JSON.stringify(initialEndpoint.contract, null, 2)
      : ""
  );

  const addPair = (
    setter: React.Dispatch<React.SetStateAction<KeyValuePair[]>>
  ) => {
    setter((prev) => [...prev, { key: "", value: "" }]);
  };

  const updatePair = (
    setter: React.Dispatch<React.SetStateAction<KeyValuePair[]>>,
    index: number,
    field: "key" | "value",
    val: string
  ) => {
    setter((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [field]: val } : item))
    );
  };

  const removePair = (
    setter: React.Dispatch<React.SetStateAction<KeyValuePair[]>>,
    index: number
  ) => {
    setter((prev) => prev.filter((_, idx) => idx !== index));
  };

  const addAssertion = (type: AssertionDraft["type"]) => {
    if (type === "status_code") {
      setAssertions((prev) => [
        ...prev,
        { type: "status_code", operator: "equals", expectedText: "200" },
      ]);
    } else if (type === "latency") {
      setAssertions((prev) => [
        ...prev,
        { type: "latency", operator: "less_than", thresholdText: "2000" },
      ]);
    } else if (type === "body_field") {
      setAssertions((prev) => [
        ...prev,
        {
          type: "body_field",
          field: "id",
          operator: "exists",
          expectedText: "",
        },
      ]);
    } else {
      setAssertions((prev) => [
        ...prev,
        {
          type: "header",
          header: "content-type",
          operator: "contains",
          expectedText: "application/json",
        },
      ]);
    }
  };

  const updateAssertion = (index: number, updated: AssertionDraft) => {
    setAssertions((prev) =>
      prev.map((item, idx) => (idx === index ? updated : item))
    );
  };

  const removeAssertion = (index: number) => {
    setAssertions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const buildAuthConfig = (): AuthConfig => {
    switch (authType) {
      case "bearer":
        return { type: "bearer", token: bearerToken.trim() };
      case "basic":
        return {
          type: "basic",
          username: basicUsername.trim(),
          password: basicPassword,
        };
      case "api_key":
        return {
          type: "api_key",
          header: apiKeyHeader.trim(),
          value: apiKeyValue.trim(),
        };
      case "none":
      default:
        return { type: "none" };
    }
  };

  const parseAssertions = (): AssertionRule[] | string => {
    const parsed: AssertionRule[] = [];

    for (let i = 0; i < assertions.length; i++) {
      const draft = assertions[i];
      const label = `Assertion #${i + 1}`;

      if (draft.type === "status_code") {
        if (draft.operator === "in") {
          const parts = draft.expectedText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
          const nums = parts.map(Number);
          if (
            parts.length === 0 ||
            nums.some((n) => !Number.isInteger(n) || n < 100 || n > 599)
          ) {
            return `${label}: Enter comma-separated HTTP status codes (e.g. 200, 201).`;
          }
          parsed.push({
            type: "status_code",
            operator: "in",
            expected: nums,
          });
        } else {
          const code = Number(draft.expectedText.trim());
          if (
            !draft.expectedText.trim() ||
            !Number.isInteger(code) ||
            code < 100 ||
            code > 599
          ) {
            return `${label}: Status code must be an integer between 100 and 599.`;
          }
          parsed.push({
            type: "status_code",
            operator: draft.operator,
            expected: code,
          });
        }
      } else if (draft.type === "latency") {
        const ms = Number(draft.thresholdText.trim());
        if (!draft.thresholdText.trim() || !Number.isInteger(ms) || ms <= 0) {
          return `${label}: Latency threshold must be a positive integer in ms.`;
        }
        parsed.push({
          type: "latency",
          operator: draft.operator,
          thresholdMs: ms,
        });
      } else if (draft.type === "body_field") {
        const field = draft.field.trim();
        if (!field) {
          return `${label}: Body field path cannot be empty.`;
        }
        const needsExpected =
          draft.operator !== "exists" && draft.operator !== "does_not_exist";
        parsed.push({
          type: "body_field",
          field,
          operator: draft.operator,
          ...(needsExpected
            ? { expected: parseBodyFieldExpected(draft.expectedText) }
            : {}),
        });
      } else {
        const header = draft.header.trim();
        if (!header) {
          return `${label}: Header name cannot be empty.`;
        }
        const needsExpected =
          draft.operator !== "exists" && draft.operator !== "does_not_exist";
        parsed.push({
          type: "header",
          header,
          operator: draft.operator,
          ...(needsExpected ? { expected: draft.expectedText } : {}),
        });
      }
    }

    return parsed;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const parsedTimeout = Number(timeoutMs);
    if (
      !Number.isInteger(parsedTimeout) ||
      parsedTimeout < 100 ||
      parsedTimeout > 60000
    ) {
      setError("Timeout must be an integer between 100 and 60000 ms.");
      setActiveTab("request");
      return;
    }

    let parsedBody: unknown = null;
    if (bodyType === "json" || bodyType === "form") {
      const trimmed = bodyText.trim();
      if (trimmed) {
        try {
          parsedBody = JSON.parse(trimmed);
        } catch {
          setError(
            `Request body must be valid JSON for '${bodyType}' body type.`
          );
          setActiveTab("request");
          return;
        }
      }
    } else if (bodyType === "text") {
      parsedBody = bodyText;
    }

    const authConfig = buildAuthConfig();
    if (authConfig.type === "bearer" && !authConfig.token) {
      setError("Bearer token cannot be empty.");
      setActiveTab("auth");
      return;
    }
    if (
      authConfig.type === "basic" &&
      (!authConfig.username || !authConfig.password)
    ) {
      setError("Basic auth username and password cannot be empty.");
      setActiveTab("auth");
      return;
    }
    if (
      authConfig.type === "api_key" &&
      (!authConfig.header || !authConfig.value)
    ) {
      setError("API Key header name and value cannot be empty.");
      setActiveTab("auth");
      return;
    }

    const parsedAssertions = parseAssertions();
    if (typeof parsedAssertions === "string") {
      setError(parsedAssertions);
      setActiveTab("assertions");
      return;
    }

    let parsedContract: Record<string, unknown> | null = null;
    const trimmedContract = contractText.trim();
    if (trimmedContract) {
      try {
        const parsed = JSON.parse(trimmedContract);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
          setError("Contract must be a JSON object.");
          setActiveTab("contract");
          return;
        }
        parsedContract = parsed as Record<string, unknown>;
      } catch {
        setError("Contract must be valid JSON.");
        setActiveTab("contract");
        return;
      }
    }

    const payload: EndpointPayload = {
      name: name.trim(),
      url: url.trim(),
      method,
      timeoutMs: parsedTimeout,
      queryParams: pairsToRecord(queryPairs),
      headers: pairsToRecord(headerPairs),
      bodyType,
      body: parsedBody,
      authConfig,
      assertions: parsedAssertions,
      contract: parsedContract,
    };

    setSubmitting(true);
    try {
      await onSubmit(payload);
      onClose();
    } catch (err) {
      if (err instanceof ApiClientError) {
        const detail = err.errors
          ?.map((issue) => `${issue.field}: ${issue.message}`)
          .join("; ");
        setError(detail ? `${err.message} (${detail})` : err.message);
      } else {
        setError("Failed to save endpoint.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-card modal-lg">
        <div className="modal-header">
          <div>
            <h2>
              {mode === "create" ? "Create Monitored Endpoint" : "Edit Endpoint"}
            </h2>
            <p className="muted">
              Configure HTTP request, credentials, assertions, and baseline
              contract.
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

        <div className="tabs-bar">
          {(
            [
              { id: "request", label: "Request" },
              { id: "auth", label: "Auth" },
              { id: "assertions", label: `Assertions (${assertions.length})` },
              { id: "contract", label: "Contract Schema" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`tab-btn ${activeTab === tab.id ? "tab-active" : ""}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="modal-body-form">
          {error ? <div className="alert alert-error">{error}</div> : null}

          {activeTab === "request" ? (
            <div className="form-stack">
              <div className="grid-2">
                <label className="field">
                  <span>Endpoint Name *</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Get User Profile"
                    required
                  />
                </label>

                <label className="field">
                  <span>Timeout (ms)</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="mono-input"
                    value={timeoutMs}
                    onChange={(e) =>
                      setTimeoutMs(e.target.value.replace(/[^\d]/g, ""))
                    }
                    placeholder="10000"
                  />
                </label>
              </div>

              <div className="url-row">
                <label className="field method-select">
                  <span>Method</span>
                  <select
                    value={method}
                    onChange={(e) => setMethod(e.target.value as HttpMethod)}
                  >
                    {HTTP_METHODS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field url-input">
                  <span>Target URL *</span>
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://api.example.com/v1/resource"
                    required
                  />
                </label>
              </div>

              <div className="kv-section">
                <div className="kv-header">
                  <span>Query Parameters</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => addPair(setQueryPairs)}
                  >
                    <PlusIcon size={14} /> Add Param
                  </button>
                </div>
                {queryPairs.length === 0 ? (
                  <p className="muted small">No query parameters configured.</p>
                ) : (
                  queryPairs.map((pair, idx) => (
                    <div key={idx} className="kv-row">
                      <input
                        type="text"
                        placeholder="Key"
                        value={pair.key}
                        onChange={(e) =>
                          updatePair(setQueryPairs, idx, "key", e.target.value)
                        }
                      />
                      <input
                        type="text"
                        placeholder="Value"
                        value={pair.value}
                        onChange={(e) =>
                          updatePair(setQueryPairs, idx, "value", e.target.value)
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm btn-danger-text"
                        onClick={() => removePair(setQueryPairs, idx)}
                        aria-label="Remove parameter"
                      >
                        <TrashIcon size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="kv-section">
                <div className="kv-header">
                  <span>Request Headers</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => addPair(setHeaderPairs)}
                  >
                    <PlusIcon size={14} /> Add Header
                  </button>
                </div>
                {headerPairs.length === 0 ? (
                  <p className="muted small">No custom headers configured.</p>
                ) : (
                  headerPairs.map((pair, idx) => (
                    <div key={idx} className="kv-row">
                      <input
                        type="text"
                        placeholder="Header name"
                        value={pair.key}
                        onChange={(e) =>
                          updatePair(setHeaderPairs, idx, "key", e.target.value)
                        }
                      />
                      <input
                        type="text"
                        placeholder="Value"
                        value={pair.value}
                        onChange={(e) =>
                          updatePair(setHeaderPairs, idx, "value", e.target.value)
                        }
                      />
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm btn-danger-text"
                        onClick={() => removePair(setHeaderPairs, idx)}
                        aria-label="Remove header"
                      >
                        <TrashIcon size={14} />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="form-stack">
                <label className="field">
                  <span>Body Type</span>
                  <select
                    value={bodyType}
                    onChange={(e) => setBodyType(e.target.value as BodyType)}
                  >
                    {BODY_TYPES.map((bt) => (
                      <option key={bt} value={bt}>
                        {bt}
                      </option>
                    ))}
                  </select>
                </label>

                {bodyType !== "none" ? (
                  <label className="field">
                    <span>
                      Request Body{" "}
                      {bodyType === "json" || bodyType === "form"
                        ? "(JSON object)"
                        : "(Plain text)"}
                    </span>
                    <textarea
                      rows={5}
                      className="mono-textarea"
                      value={bodyText}
                      onChange={(e) => setBodyText(e.target.value)}
                      placeholder={
                        bodyType === "text"
                          ? "Raw text payload..."
                          : '{\n  "key": "value"\n}'
                      }
                    />
                  </label>
                ) : null}
              </div>
            </div>
          ) : null}

          {activeTab === "auth" ? (
            <div className="form-stack">
              <label className="field">
                <span>Authentication Type</span>
                <select
                  value={authType}
                  onChange={(e) =>
                    setAuthType(e.target.value as AuthConfig["type"])
                  }
                >
                  <option value="none">None</option>
                  <option value="bearer">Bearer Token</option>
                  <option value="basic">Basic Auth</option>
                  <option value="api_key">API Key Header</option>
                </select>
              </label>

              {mode === "edit" && authType !== "none" ? (
                <div className="alert alert-info">
                  Existing secrets are masked as <code>{MASKED_SECRET}</code>.
                  Leave masked to keep your stored credential unchanged.
                </div>
              ) : null}

              {authType === "bearer" ? (
                <label className="field">
                  <span>Bearer Token</span>
                  <input
                    type="text"
                    className="mono-input"
                    value={bearerToken}
                    onChange={(e) => setBearerToken(e.target.value)}
                    placeholder="sk_live_..."
                  />
                </label>
              ) : null}

              {authType === "basic" ? (
                <div className="grid-2">
                  <label className="field">
                    <span>Username</span>
                    <input
                      type="text"
                      value={basicUsername}
                      onChange={(e) => setBasicUsername(e.target.value)}
                    />
                  </label>
                  <label className="field">
                    <span>Password</span>
                    <input
                      type="password"
                      value={basicPassword}
                      onChange={(e) => setBasicPassword(e.target.value)}
                    />
                  </label>
                </div>
              ) : null}

              {authType === "api_key" ? (
                <div className="grid-2">
                  <label className="field">
                    <span>Header Name</span>
                    <input
                      type="text"
                      className="mono-input"
                      value={apiKeyHeader}
                      onChange={(e) => setApiKeyHeader(e.target.value)}
                      placeholder="X-API-Key"
                    />
                  </label>
                  <label className="field">
                    <span>API Key Value</span>
                    <input
                      type="text"
                      className="mono-input"
                      value={apiKeyValue}
                      onChange={(e) => setApiKeyValue(e.target.value)}
                    />
                  </label>
                </div>
              ) : null}
            </div>
          ) : null}

          {activeTab === "assertions" ? (
            <div className="form-stack">
              <div className="assertion-toolbar">
                <span className="muted small">Add check:</span>
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => addAssertion("status_code")}
                  >
                    + Status Code
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => addAssertion("latency")}
                  >
                    + Latency
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => addAssertion("body_field")}
                  >
                    + Body Field
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => addAssertion("header")}
                  >
                    + Header
                  </button>
                </div>
              </div>

              {assertions.length === 0 ? (
                <div className="empty-box">
                  No assertions configured. Add assertions to validate status
                  codes, response latency, JSON fields, or headers.
                </div>
              ) : (
                <div className="assertions-list">
                  {assertions.map((rule, idx) => (
                    <div key={idx} className="assertion-editor-card">
                      <span className="badge badge-neutral mono assertion-type-badge">
                        {rule.type}
                      </span>

                      {rule.type === "status_code" ? (
                        <>
                          <select
                            value={rule.operator}
                            onChange={(e) =>
                              updateAssertion(idx, {
                                ...rule,
                                operator: e.target
                                  .value as StatusCodeAssertion["operator"],
                              })
                            }
                          >
                            <option value="equals">equals</option>
                            <option value="not_equals">not_equals</option>
                            <option value="in">in (comma list)</option>
                            <option value="less_than">less_than</option>
                            <option value="greater_than">greater_than</option>
                          </select>

                          <input
                            type="text"
                            inputMode="numeric"
                            className="mono-input"
                            value={rule.expectedText}
                            onChange={(e) =>
                              updateAssertion(idx, {
                                ...rule,
                                expectedText: e.target.value,
                              })
                            }
                            placeholder={
                              rule.operator === "in" ? "200, 201" : "200"
                            }
                          />
                        </>
                      ) : null}

                      {rule.type === "latency" ? (
                        <>
                          <select
                            value={rule.operator}
                            onChange={(e) =>
                              updateAssertion(idx, {
                                ...rule,
                                operator: e.target
                                  .value as LatencyAssertion["operator"],
                              })
                            }
                          >
                            <option value="less_than">less_than</option>
                            <option value="greater_than">greater_than</option>
                            <option value="equals">equals</option>
                          </select>
                          <div className="input-with-unit">
                            <input
                              type="text"
                              inputMode="numeric"
                              className="mono-input"
                              placeholder="2000"
                              value={rule.thresholdText}
                              onChange={(e) =>
                                updateAssertion(idx, {
                                  ...rule,
                                  thresholdText: e.target.value.replace(
                                    /[^\d]/g,
                                    ""
                                  ),
                                })
                              }
                            />
                            <span className="unit-suffix">ms</span>
                          </div>
                        </>
                      ) : null}

                      {rule.type === "body_field" ? (
                        <>
                          <input
                            type="text"
                            className="mono-input"
                            placeholder="data.user.id"
                            value={rule.field}
                            onChange={(e) =>
                              updateAssertion(idx, {
                                ...rule,
                                field: e.target.value,
                              })
                            }
                          />
                          <select
                            value={rule.operator}
                            onChange={(e) =>
                              updateAssertion(idx, {
                                ...rule,
                                operator: e.target
                                  .value as BodyFieldAssertion["operator"],
                              })
                            }
                          >
                            <option value="exists">exists</option>
                            <option value="does_not_exist">does_not_exist</option>
                            <option value="equals">equals</option>
                            <option value="not_equals">not_equals</option>
                            <option value="contains">contains</option>
                          </select>
                          {rule.operator !== "exists" &&
                          rule.operator !== "does_not_exist" ? (
                            <input
                              type="text"
                              className="mono-input"
                              placeholder="Expected value"
                              value={rule.expectedText}
                              onChange={(e) =>
                                updateAssertion(idx, {
                                  ...rule,
                                  expectedText: e.target.value,
                                })
                              }
                            />
                          ) : null}
                        </>
                      ) : null}

                      {rule.type === "header" ? (
                        <>
                          <input
                            type="text"
                            className="mono-input"
                            placeholder="content-type"
                            value={rule.header}
                            onChange={(e) =>
                              updateAssertion(idx, {
                                ...rule,
                                header: e.target.value,
                              })
                            }
                          />
                          <select
                            value={rule.operator}
                            onChange={(e) =>
                              updateAssertion(idx, {
                                ...rule,
                                operator: e.target
                                  .value as HeaderAssertion["operator"],
                              })
                            }
                          >
                            <option value="exists">exists</option>
                            <option value="does_not_exist">does_not_exist</option>
                            <option value="equals">equals</option>
                            <option value="not_equals">not_equals</option>
                            <option value="contains">contains</option>
                          </select>
                          {rule.operator !== "exists" &&
                          rule.operator !== "does_not_exist" ? (
                            <input
                              type="text"
                              className="mono-input"
                              placeholder="Expected value"
                              value={rule.expectedText}
                              onChange={(e) =>
                                updateAssertion(idx, {
                                  ...rule,
                                  expectedText: e.target.value,
                                })
                              }
                            />
                          ) : null}
                        </>
                      ) : null}

                      <button
                        type="button"
                        className="btn btn-ghost btn-sm btn-danger-text assertion-remove-btn"
                        onClick={() => removeAssertion(idx)}
                        aria-label="Remove assertion"
                      >
                        <TrashIcon size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          {activeTab === "contract" ? (
            <div className="form-stack">
              <div className="kv-header">
                <span className="muted small">
                  Optional JSON Schema or expected structure to detect response
                  drift.
                </span>
                <div className="btn-row">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      setContractText(JSON.stringify(SAMPLE_CONTRACT, null, 2))
                    }
                  >
                    Insert Starter Schema
                  </button>
                  {contractText ? (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => setContractText("")}
                    >
                      Clear
                    </button>
                  ) : null}
                </div>
              </div>

              <textarea
                rows={12}
                className="mono-textarea"
                value={contractText}
                onChange={(e) => setContractText(e.target.value)}
                placeholder={`{\n  "type": "object",\n  "required": ["id", "name"],\n  "properties": {\n    "id": { "type": "number" },\n    "name": { "type": "string" }\n  }\n}`}
              />
            </div>
          ) : null}

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={submitting}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting
                ? "Saving..."
                : mode === "create"
                ? "Create Endpoint"
                : "Save Changes"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
