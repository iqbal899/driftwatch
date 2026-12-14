import type {
  Endpoint,
  EndpointPayload,
  HealthResponse,
  PaginationMeta,
  Project,
  ProjectMember,
  ProjectRole,
  TestRun,
  User,
  ValidationIssue,
} from "../types/api";

const rawApiUrl = (import.meta.env.VITE_API_URL ?? "")
  .trim()
  .replace(/\/+$/, "");
const apiOrigin =
  rawApiUrl && !/^https?:\/\//i.test(rawApiUrl) && !rawApiUrl.startsWith("/")
    ? `https://${rawApiUrl}`
    : rawApiUrl;
const API_BASE = `${apiOrigin}/api/v1`;
const TOKEN_KEY = "driftwatch_token";

export class ApiClientError extends Error {
  statusCode: number;
  errors?: ValidationIssue[];

  constructor(statusCode: number, message: string, errors?: ValidationIssue[]) {
    super(message);
    this.name = "ApiClientError";
    this.statusCode = statusCode;
    this.errors = errors;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

let onUnauthorizedHandler: (() => void) | null = null;

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorizedHandler = handler;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  requiresAuth = true
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const token = getStoredToken();
  if (requiresAuth && token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  let payload: Record<string, unknown> = {};
  try {
    payload = (await response.json()) as Record<string, unknown>;
  } catch {
    payload = {};
  }

  if (!response.ok) {
    if (response.status === 401 && requiresAuth && onUnauthorizedHandler) {
      onUnauthorizedHandler();
    }
    const message =
      typeof payload.message === "string"
        ? payload.message
        : `Request failed (${response.status})`;
    const errors = Array.isArray(payload.errors)
      ? (payload.errors as ValidationIssue[])
      : undefined;
    throw new ApiClientError(response.status, message, errors);
  }

  return payload as T;
}

export const healthApi = {
  check: async (): Promise<HealthResponse> => {
    const response = await fetch(`${API_BASE}/health`);
    const payload = (await response.json()) as HealthResponse;
    return payload;
  },
};

export const authApi = {
  register: async (input: {
    name: string;
    email: string;
    password: string;
  }): Promise<{ token: string; user: User }> => {
    const res = await request<{ data: { token: string; user: User } }>(
      "/auth/register",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      false
    );
    return res.data;
  },

  login: async (input: {
    email: string;
    password: string;
  }): Promise<{ token: string; user: User }> => {
    const res = await request<{ data: { token: string; user: User } }>(
      "/auth/login",
      {
        method: "POST",
        body: JSON.stringify(input),
      },
      false
    );
    return res.data;
  },

  me: async (): Promise<User> => {
    const res = await request<{ data: { user: User } }>("/auth/me");
    return res.data.user;
  },

  logout: async (): Promise<void> => {
    await request("/auth/logout", { method: "POST" });
  },
};

export const projectsApi = {
  list: async (): Promise<Project[]> => {
    const res = await request<{ data: { projects: Project[] } }>("/projects");
    return res.data.projects;
  },

  getById: async (projectId: string): Promise<Project> => {
    const res = await request<{ data: { project: Project } }>(
      `/projects/${projectId}`
    );
    return res.data.project;
  },

  create: async (input: {
    name: string;
    description?: string;
  }): Promise<Project> => {
    const res = await request<{ data: { project: Project } }>("/projects", {
      method: "POST",
      body: JSON.stringify(input),
    });
    return res.data.project;
  },

  update: async (
    projectId: string,
    input: { name?: string; description?: string }
  ): Promise<Project> => {
    const res = await request<{ data: { project: Project } }>(
      `/projects/${projectId}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
    return res.data.project;
  },

  delete: async (projectId: string): Promise<void> => {
    await request(`/projects/${projectId}`, { method: "DELETE" });
  },
};

export const membersApi = {
  list: async (projectId: string): Promise<ProjectMember[]> => {
    const res = await request<{ data: { members: ProjectMember[] } }>(
      `/projects/${projectId}/members`
    );
    return res.data.members;
  },

  add: async (projectId: string, email: string): Promise<ProjectMember> => {
    const res = await request<{ data: { member: ProjectMember } }>(
      `/projects/${projectId}/members`,
      {
        method: "POST",
        body: JSON.stringify({ email }),
      }
    );
    return res.data.member;
  },

  updateRole: async (
    projectId: string,
    userId: string,
    role: ProjectRole
  ): Promise<void> => {
    await request(`/projects/${projectId}/members/${userId}`, {
      method: "PATCH",
      body: JSON.stringify({ role }),
    });
  },

  remove: async (projectId: string, userId: string): Promise<void> => {
    await request(`/projects/${projectId}/members/${userId}`, {
      method: "DELETE",
    });
  },
};

export const endpointsApi = {
  listByProject: async (projectId: string): Promise<Endpoint[]> => {
    const res = await request<{ data: { endpoints: Endpoint[] } }>(
      `/projects/${projectId}/endpoints`
    );
    return res.data.endpoints;
  },

  getById: async (endpointId: string): Promise<Endpoint> => {
    const res = await request<{ data: { endpoint: Endpoint } }>(
      `/endpoints/${endpointId}`
    );
    return res.data.endpoint;
  },

  create: async (
    projectId: string,
    input: EndpointPayload
  ): Promise<Endpoint> => {
    const res = await request<{ data: { endpoint: Endpoint } }>(
      `/projects/${projectId}/endpoints`,
      {
        method: "POST",
        body: JSON.stringify(input),
      }
    );
    return res.data.endpoint;
  },

  update: async (
    endpointId: string,
    input: Partial<EndpointPayload>
  ): Promise<Endpoint> => {
    const res = await request<{ data: { endpoint: Endpoint } }>(
      `/endpoints/${endpointId}`,
      {
        method: "PATCH",
        body: JSON.stringify(input),
      }
    );
    return res.data.endpoint;
  },

  delete: async (endpointId: string): Promise<void> => {
    await request(`/endpoints/${endpointId}`, { method: "DELETE" });
  },
};

export const testRunsApi = {
  trigger: async (endpointId: string): Promise<TestRun> => {
    const res = await request<{ data: { testRun: TestRun } }>(
      `/endpoints/${endpointId}/test-runs`,
      { method: "POST" }
    );
    return res.data.testRun;
  },

  listByEndpoint: async (
    endpointId: string,
    page = 1,
    limit = 15
  ): Promise<{ testRuns: TestRun[]; pagination: PaginationMeta }> => {
    const res = await request<{
      data: { testRuns: TestRun[]; pagination: PaginationMeta };
    }>(`/endpoints/${endpointId}/test-runs?page=${page}&limit=${limit}`);
    return res.data;
  },

  getById: async (testRunId: string): Promise<TestRun> => {
    const res = await request<{ data: { testRun: TestRun } }>(
      `/test-runs/${testRunId}`
    );
    return res.data.testRun;
  },
};

export const scheduleApi = {
  upsert: async (
    endpointId: string,
    input: { scheduleCron: string; isActive: boolean }
  ): Promise<{ endpoint: Endpoint; nextRunAt: string | null }> => {
    const res = await request<{
      data: { endpoint: Endpoint; nextRunAt: string | null };
    }>(`/endpoints/${endpointId}/schedule`, {
      method: "PUT",
      body: JSON.stringify(input),
    });
    return res.data;
  },

  remove: async (
    endpointId: string
  ): Promise<{ endpoint: Endpoint; nextRunAt: null }> => {
    const res = await request<{
      data: { endpoint: Endpoint; nextRunAt: null };
    }>(`/endpoints/${endpointId}/schedule`, {
      method: "DELETE",
    });
    return res.data;
  },
};
