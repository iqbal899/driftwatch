import { eq, and, desc } from "drizzle-orm";
import { db } from "../../config/database.js";
import { endpoints, projectMembers } from "../../db/schema/index.js";
import type { AuthConfig } from "../../db/types.js";
import { NotFoundError } from "../../lib/errors.js";
import { getProjectMembership } from "../projects/projects.service.js";
import type {
    CreateEndpointInput,
    UpdateEndpointInput,
} from "./endpoints.schema.js";

const MASKED_SECRET = "••••••••";

/**
 * Sanitizes auth configuration so sensitive secrets (tokens, passwords, keys)
 * are never exposed in API responses or logs.
 */
export function sanitizeAuthConfig(
    authConfig: AuthConfig | null | undefined
): AuthConfig | null {
    if (!authConfig) return null;

    switch (authConfig.type) {
        case "none":
            return { type: "none" };
        case "bearer":
            return { type: "bearer", token: MASKED_SECRET };
        case "basic":
            return {
                type: "basic",
                username: authConfig.username,
                password: MASKED_SECRET,
            };
        case "api_key":
            return {
                type: "api_key",
                header: authConfig.header,
                value: MASKED_SECRET,
            };
        default:
            return authConfig;
    }
}

/**
 * Strips raw credentials from the endpoint record.
 */
export function sanitizeEndpoint<T extends { authConfig?: unknown }>(
    endpoint: T
): T {
    return {
        ...endpoint,
        authConfig: sanitizeAuthConfig(endpoint.authConfig as AuthConfig | null),
    };
}

/**
 * Resolves new authConfig on updates so that masked values (e.g. sent back by forms)
 * do not overwrite existing stored credentials.
 */
function resolveAuthConfigForUpdate(
    newConfig: AuthConfig | null | undefined,
    existingConfig: AuthConfig | null | undefined
): AuthConfig | null | undefined {
    if (newConfig === undefined) {
        return undefined; // no change
    }

    if (newConfig === null) {
        return null;
    }

    if (newConfig.type === "bearer") {
        const token =
            newConfig.token === MASKED_SECRET && existingConfig?.type === "bearer"
                ? existingConfig.token
                : newConfig.token;
        return { type: "bearer", token };
    }

    if (newConfig.type === "basic") {
        const password =
            newConfig.password === MASKED_SECRET && existingConfig?.type === "basic"
                ? existingConfig.password
                : newConfig.password;
        return {
            type: "basic",
            username: newConfig.username,
            password,
        };
    }

    if (newConfig.type === "api_key") {
        const value =
            newConfig.value === MASKED_SECRET && existingConfig?.type === "api_key"
                ? existingConfig.value
                : newConfig.value;
        return {
            type: "api_key",
            header: newConfig.header,
            value,
        };
    }

    return newConfig;
}

export async function createEndpoint(
    projectId: string,
    userId: string,
    input: CreateEndpointInput
) {
    // Verify user is a member of the project
    const membership = await getProjectMembership(projectId, userId);
    if (!membership) {
        throw new NotFoundError("Project not found");
    }

    const [created] = await db
        .insert(endpoints)
        .values({
            projectId,
            name: input.name,
            url: input.url,
            method: input.method ?? "GET",
            headers: input.headers ?? {},
            queryParams: input.queryParams ?? {},
            bodyType: input.bodyType ?? "none",
            body: input.body ?? null,
            authConfig: (input.authConfig as AuthConfig | null) ?? { type: "none" },
            assertions: input.assertions ?? [],
            contract: input.contract ?? null,
            contractUpdatedAt: input.contract ? new Date() : null,
            scheduleCron: input.scheduleCron ?? null,
            isActive: input.isActive ?? false,
            timeoutMs: input.timeoutMs ?? 10000,
        })
        .returning();

    return sanitizeEndpoint(created);
}

export async function getEndpointsByProject(projectId: string, userId: string) {
    const membership = await getProjectMembership(projectId, userId);
    if (!membership) {
        throw new NotFoundError("Project not found");
    }

    const rows = await db
        .select()
        .from(endpoints)
        .where(eq(endpoints.projectId, projectId))
        .orderBy(desc(endpoints.createdAt));

    return rows.map((row) => sanitizeEndpoint(row));
}

export async function getEndpointById(
    endpointId: string,
    userId: string,
    expectedProjectId?: string
) {
    const conditions = [
        eq(endpoints.id, endpointId),
        eq(projectMembers.userId, userId),
    ];

    if (expectedProjectId) {
        conditions.push(eq(endpoints.projectId, expectedProjectId));
    }

    const [row] = await db
        .select({
            endpoint: endpoints,
        })
        .from(endpoints)
        .innerJoin(
            projectMembers,
            eq(projectMembers.projectId, endpoints.projectId)
        )
        .where(and(...conditions))
        .limit(1);

    if (!row) {
        throw new NotFoundError("Endpoint not found");
    }

    return sanitizeEndpoint(row.endpoint);
}

export async function updateEndpoint(
    endpointId: string,
    userId: string,
    input: UpdateEndpointInput,
    expectedProjectId?: string
) {
    const conditions = [
        eq(endpoints.id, endpointId),
        eq(projectMembers.userId, userId),
    ];

    if (expectedProjectId) {
        conditions.push(eq(endpoints.projectId, expectedProjectId));
    }

    const [row] = await db
        .select({
            endpoint: endpoints,
        })
        .from(endpoints)
        .innerJoin(
            projectMembers,
            eq(projectMembers.projectId, endpoints.projectId)
        )
        .where(and(...conditions))
        .limit(1);

    if (!row) {
        throw new NotFoundError("Endpoint not found");
    }

    const resolvedAuthConfig = resolveAuthConfigForUpdate(
        input.authConfig as AuthConfig | null | undefined,
        row.endpoint.authConfig
    );

    const [updated] = await db
        .update(endpoints)
        .set({
            ...(input.name !== undefined && { name: input.name }),
            ...(input.url !== undefined && { url: input.url }),
            ...(input.method !== undefined && { method: input.method }),
            ...(input.headers !== undefined && { headers: input.headers }),
            ...(input.queryParams !== undefined && { queryParams: input.queryParams }),
            ...(input.bodyType !== undefined && { bodyType: input.bodyType }),
            ...(input.body !== undefined && { body: input.body }),
            ...(resolvedAuthConfig !== undefined && { authConfig: resolvedAuthConfig }),
            ...(input.assertions !== undefined && { assertions: input.assertions }),
            ...(input.contract !== undefined && {
                contract: input.contract,
                contractUpdatedAt: new Date(),
            }),
            ...(input.scheduleCron !== undefined && { scheduleCron: input.scheduleCron }),
            ...(input.isActive !== undefined && { isActive: input.isActive }),
            ...(input.timeoutMs !== undefined && { timeoutMs: input.timeoutMs }),
        })
        .where(eq(endpoints.id, endpointId))
        .returning();

    return sanitizeEndpoint(updated);
}

export async function deleteEndpoint(
    endpointId: string,
    userId: string,
    expectedProjectId?: string
) {
    const conditions = [
        eq(endpoints.id, endpointId),
        eq(projectMembers.userId, userId),
    ];

    if (expectedProjectId) {
        conditions.push(eq(endpoints.projectId, expectedProjectId));
    }

    const [row] = await db
        .select({ id: endpoints.id })
        .from(endpoints)
        .innerJoin(
            projectMembers,
            eq(projectMembers.projectId, endpoints.projectId)
        )
        .where(and(...conditions))
        .limit(1);

    if (!row) {
        throw new NotFoundError("Endpoint not found");
    }

    await db.delete(endpoints).where(eq(endpoints.id, endpointId));
}
