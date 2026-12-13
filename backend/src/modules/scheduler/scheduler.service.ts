import cron, { type ScheduledTask } from "node-cron";
import { and, eq, isNotNull } from "drizzle-orm";
import { db } from "../../config/database.js";
import { endpoints, projectMembers } from "../../db/schema/index.js";
import { NotFoundError } from "../../lib/errors.js";
import { sanitizeEndpoint } from "../endpoints/endpoints.sanitizer.js";
import { executeTestRun } from "../test-runs/test-runs.service.js";
import type { UpsertScheduleInput } from "./scheduler.schema.js";

const scheduledJobs = new Map<string, ScheduledTask>();

async function runScheduledEndpointTest(endpointId: string): Promise<void> {
    try {
        const [endpoint] = await db
            .select({
                id: endpoints.id,
                isActive: endpoints.isActive,
                scheduleCron: endpoints.scheduleCron,
            })
            .from(endpoints)
            .where(eq(endpoints.id, endpointId))
            .limit(1);

        // Safety check: stop orphan job if endpoint was deleted or deactivated
        if (!endpoint || !endpoint.isActive || !endpoint.scheduleCron) {
            await unscheduleEndpoint(endpointId);
            return;
        }

        await executeTestRun(endpointId, { triggerType: "scheduled" });
    } catch (error) {
        if (error instanceof NotFoundError) {
            await unscheduleEndpoint(endpointId);
            return;
        }
        console.error(
            `[Scheduler] Error executing scheduled test for endpoint ${endpointId}:`,
            error
        );
    }
}

export async function unscheduleEndpoint(endpointId: string): Promise<void> {
    const existing = scheduledJobs.get(endpointId);
    if (!existing) return;

    scheduledJobs.delete(endpointId);
    try {
        await existing.stop();
        await existing.destroy();
    } catch (error) {
        console.error(
            `[Scheduler] Failed to stop job for endpoint ${endpointId}:`,
            error
        );
    }
}

export async function registerEndpointJob(
    endpointId: string,
    scheduleCron: string
): Promise<void> {
    // Always clear existing job first to prevent duplicate cron registrations
    await unscheduleEndpoint(endpointId);

    const trimmed = scheduleCron.trim();
    if (!trimmed || !cron.validate(trimmed)) {
        console.warn(
            `[Scheduler] Skipping invalid cron expression "${scheduleCron}" for endpoint ${endpointId}`
        );
        return;
    }

    const task = cron.schedule(
        trimmed,
        () => {
            void runScheduledEndpointTest(endpointId);
        },
        {
            name: endpointId,
            noOverlap: true,
        }
    );

    scheduledJobs.set(endpointId, task);
}

export async function syncEndpointSchedule(endpoint: {
    id: string;
    scheduleCron: string | null;
    isActive: boolean;
}): Promise<void> {
    if (endpoint.isActive && endpoint.scheduleCron) {
        await registerEndpointJob(endpoint.id, endpoint.scheduleCron);
    } else {
        await unscheduleEndpoint(endpoint.id);
    }
}

export function getNextRunAt(endpointId: string): string | null {
    const task = scheduledJobs.get(endpointId);
    if (!task) return null;
    const nextRun = task.getNextRun();
    return nextRun ? nextRun.toISOString() : null;
}

export function getActiveScheduledCount(): number {
    return scheduledJobs.size;
}

export async function initScheduler(): Promise<void> {
    const activeEndpoints = await db
        .select({
            id: endpoints.id,
            scheduleCron: endpoints.scheduleCron,
        })
        .from(endpoints)
        .where(
            and(eq(endpoints.isActive, true), isNotNull(endpoints.scheduleCron))
        );

    for (const ep of activeEndpoints) {
        if (ep.scheduleCron) {
            await registerEndpointJob(ep.id, ep.scheduleCron);
        }
    }

    console.log(
        `[Scheduler] Initialized ${scheduledJobs.size} active scheduled endpoint(s)`
    );
}

export async function stopAllScheduledJobs(): Promise<void> {
    const ids = Array.from(scheduledJobs.keys());
    await Promise.all(ids.map((id) => unscheduleEndpoint(id)));
    console.log("[Scheduler] All scheduled jobs stopped");
}

export async function upsertEndpointSchedule(
    endpointId: string,
    userId: string,
    input: UpsertScheduleInput
) {
    const [row] = await db
        .select({ id: endpoints.id })
        .from(endpoints)
        .innerJoin(
            projectMembers,
            eq(projectMembers.projectId, endpoints.projectId)
        )
        .where(
            and(eq(endpoints.id, endpointId), eq(projectMembers.userId, userId))
        )
        .limit(1);

    if (!row) {
        throw new NotFoundError("Endpoint not found");
    }

    const [updated] = await db
        .update(endpoints)
        .set({
            scheduleCron: input.scheduleCron.trim(),
            isActive: input.isActive,
        })
        .where(eq(endpoints.id, endpointId))
        .returning();

    await syncEndpointSchedule(updated);

    return {
        endpoint: sanitizeEndpoint(updated),
        nextRunAt: getNextRunAt(updated.id),
    };
}

export async function removeEndpointSchedule(
    endpointId: string,
    userId: string
) {
    const [row] = await db
        .select({ id: endpoints.id })
        .from(endpoints)
        .innerJoin(
            projectMembers,
            eq(projectMembers.projectId, endpoints.projectId)
        )
        .where(
            and(eq(endpoints.id, endpointId), eq(projectMembers.userId, userId))
        )
        .limit(1);

    if (!row) {
        throw new NotFoundError("Endpoint not found");
    }

    const [updated] = await db
        .update(endpoints)
        .set({
            scheduleCron: null,
            isActive: false,
        })
        .where(eq(endpoints.id, endpointId))
        .returning();

    await unscheduleEndpoint(endpointId);

    return {
        endpoint: sanitizeEndpoint(updated),
        nextRunAt: null,
    };
}
