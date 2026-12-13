import { eq, and, desc, sql } from "drizzle-orm";
import { db } from "../../config/database.js";
import {
    endpoints,
    projectMembers,
    testRuns,
} from "../../db/schema/index.js";
import { NotFoundError } from "../../lib/errors.js";
import { getProjectMembership } from "../projects/projects.service.js";
import { executeHttpRequest } from "./http-executor.js";
import { evaluateAssertions } from "./assertion-engine.js";
import { validateContract } from "./contract-validator.js";
import type { PaginationQueryInput } from "./test-runs.schema.js";

export interface ExecuteTestOptions {
    userId?: string;
    triggerType?: "manual" | "scheduled";
}

export async function executeTestRun(
    endpointId: string,
    options: ExecuteTestOptions = {}
) {
    const triggerType = options.triggerType ?? "manual";

    // 1. Fetch the endpoint from the database
    const [endpoint] = await db
        .select()
        .from(endpoints)
        .where(eq(endpoints.id, endpointId))
        .limit(1);

    if (!endpoint) {
        throw new NotFoundError("Endpoint not found");
    }

    // 2. If triggered manually by a user, verify project membership
    if (triggerType === "manual" && options.userId) {
        const membership = await getProjectMembership(
            endpoint.projectId,
            options.userId
        );
        if (!membership) {
            throw new NotFoundError("Endpoint not found");
        }
    }

    // 3. Execute HTTP request (uses real, unmasked credentials)
    const execution = await executeHttpRequest({
        url: endpoint.url,
        method: endpoint.method,
        headers: endpoint.headers as Record<string, string>,
        queryParams: endpoint.queryParams as Record<string, string>,
        bodyType: endpoint.bodyType as "json" | "form" | "text" | "none",
        body: endpoint.body,
        authConfig: endpoint.authConfig,
        timeoutMs: endpoint.timeoutMs,
    });

    // 4. Evaluate assertions
    const assertionEvaluation = evaluateAssertions(
        endpoint.assertions as unknown[],
        execution
    );


    // 5. Check whether HTTP execution succeeded
    const isExecutionSuccessful =
        execution.statusCode !== null && execution.errorMessage === null;

    // 6. Detect contract drift only if HTTP execution succeeded
    const contractDiff = isExecutionSuccessful
        ? validateContract(endpoint.contract, execution.parsedJson)
        : null;

    // 7. Compute overall verdict
    const isContractSatisfied = contractDiff
        ? contractDiff.status === "matched"
        : true;

    const passed =
        isExecutionSuccessful &&
        assertionEvaluation.allPassed &&
        isContractSatisfied;


    // 8. Persist test run results
    const [testRun] = await db
        .insert(testRuns)
        .values({
            endpointId: endpoint.id,
            triggeredBy: options.userId ?? null,
            triggerType,
            statusCode: execution.statusCode,
            responseTimeMs: execution.responseTimeMs,
            passed,
            assertionResults: assertionEvaluation.results,
            contractDiff: contractDiff,
            responseBody: execution.responseBody,
            errorMessage: execution.errorMessage,
        })
        .returning();

    // 9. Update endpoint lastRunAt timestamp
    await db
        .update(endpoints)
        .set({ lastRunAt: new Date() })
        .where(eq(endpoints.id, endpoint.id));

    return testRun;
}

export async function getTestRunsByEndpoint(
    endpointId: string,
    userId: string,
    query: PaginationQueryInput
) {
    // Verify user is a member of the project owning this endpoint
    const [endpointWithMembership] = await db
        .select({ id: endpoints.id, projectId: endpoints.projectId })
        .from(endpoints)
        .innerJoin(
            projectMembers,
            and(
                eq(projectMembers.projectId, endpoints.projectId),
                eq(projectMembers.userId, userId)
            )
        )
        .where(eq(endpoints.id, endpointId))
        .limit(1);

    if (!endpointWithMembership) {
        throw new NotFoundError("Endpoint not found");
    }

    const page = Math.max(1, query.page);
    const limit = Math.max(1, Math.min(100, query.limit));
    const offset = (page - 1) * limit;

    const [countResult] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(testRuns)
        .where(eq(testRuns.endpointId, endpointId));

    const total = countResult?.count ?? 0;

    const rows = await db
        .select()
        .from(testRuns)
        .where(eq(testRuns.endpointId, endpointId))
        .orderBy(desc(testRuns.runAt))
        .limit(limit)
        .offset(offset);

    return {
        testRuns: rows,
        pagination: {
            total,
            page,
            limit,
            totalPages: Math.ceil(total / limit),
        },
    };
}

export async function getTestRunById(testRunId: string, userId: string) {
    const [row] = await db
        .select({
            testRun: testRuns,
        })
        .from(testRuns)
        .innerJoin(endpoints, eq(endpoints.id, testRuns.endpointId))
        .innerJoin(
            projectMembers,
            and(
                eq(projectMembers.projectId, endpoints.projectId),
                eq(projectMembers.userId, userId)
            )
        )
        .where(eq(testRuns.id, testRunId))
        .limit(1);

    if (!row) {
        throw new NotFoundError("Test run not found");
    }

    return row.testRun;
}
