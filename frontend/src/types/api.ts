export type HttpMethod =
  | "GET"
  | "POST"
  | "PUT"
  | "PATCH"
  | "DELETE"
  | "HEAD"
  | "OPTIONS";

export type BodyType = "json" | "form" | "text" | "none";

export type ProjectRole = "OWNER" | "MEMBER";

export type AuthConfig =
  | { type: "none" }
  | { type: "bearer"; token: string }
  | { type: "basic"; username: string; password: string }
  | { type: "api_key"; header: string; value: string };

export type StatusCodeAssertion = {
  type: "status_code";
  operator: "equals" | "not_equals" | "in" | "less_than" | "greater_than";
  expected: number | number[];
};

export type LatencyAssertion = {
  type: "latency";
  operator: "less_than" | "greater_than" | "equals";
  thresholdMs: number;
};

export type BodyFieldAssertion = {
  type: "body_field";
  field: string;
  operator: "equals" | "not_equals" | "contains" | "exists" | "does_not_exist";
  expected?: unknown;
};

export type HeaderAssertion = {
  type: "header";
  header: string;
  operator: "equals" | "not_equals" | "contains" | "exists" | "does_not_exist";
  expected?: string;
};

export type AssertionRule =
  | StatusCodeAssertion
  | LatencyAssertion
  | BodyFieldAssertion
  | HeaderAssertion;

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Project {
  id: string;
  ownerId: string;
  name: string;
  description: string | null;
  role?: ProjectRole;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectMember {
  userId: string;
  role: ProjectRole;
  joinedAt: string;
  name: string;
  email: string;
}

export interface Endpoint {
  id: string;
  projectId: string;
  name: string;
  url: string;
  method: HttpMethod;
  headers: Record<string, string>;
  queryParams: Record<string, string>;
  bodyType: BodyType;
  body: unknown;
  authConfig: AuthConfig | null;
  assertions: AssertionRule[];
  contract: Record<string, unknown> | null;
  contractUpdatedAt: string | null;
  scheduleCron: string | null;
  isActive: boolean;
  nextRunAt?: string | null;
  timeoutMs: number;
  lastRunAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EndpointPayload {
  name: string;
  url: string;
  method: HttpMethod;
  headers?: Record<string, string>;
  queryParams?: Record<string, string>;
  bodyType?: BodyType;
  body?: unknown;
  authConfig?: AuthConfig | null;
  assertions?: AssertionRule[];
  contract?: Record<string, unknown> | null;
  isActive?: boolean;
  timeoutMs?: number;
}

export interface AssertionResult {
  type: string;
  operator: string;
  expected?: unknown;
  actual?: unknown;
  passed: boolean;
  message?: string;
}

export interface TypeMismatch {
  field: string;
  expected: string;
  actual: string;
}

export interface ContractDiff {
  status: "matched" | "drift_detected";
  missingFields: string[];
  typeMismatches: TypeMismatch[];
  unexpectedFields: string[];
  message?: string;
}

export interface TestRun {
  id: string;
  endpointId: string;
  triggeredBy: string | null;
  triggerType: "manual" | "scheduled";
  statusCode: number | null;
  responseTimeMs: number | null;
  passed: boolean | null;
  assertionResults: AssertionResult[] | null;
  contractDiff: ContractDiff | null;
  responseBody: string | null;
  errorMessage: string | null;
  runAt: string;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface HealthResponse {
  success: boolean;
  status: "healthy" | "unhealthy";
  database: "connected" | "disconnected";
}

export interface ValidationIssue {
  field: string;
  message: string;
}
