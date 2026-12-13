import { eq, and } from "drizzle-orm";
import { db } from "../../config/database.js";
import { projects, projectMembers, endpoints } from "../../db/schema/index.js";
import { NotFoundError, ForbiddenError } from "../../lib/errors.js";
import { unscheduleEndpoint } from "../scheduler/scheduler.service.js";
import type { CreateProjectInput, UpdateProjectInput } from "./projects.schema.js";

export async function createProject(userId: string, input: CreateProjectInput) {
    // Use a transaction: create project + add creator as OWNER atomically.
    // If either insert fails, both are rolled back — no orphaned projects.
    return await db.transaction(async (tx) => {
        const [project] = await tx
            .insert(projects)
            .values({
                ownerId: userId,
                name: input.name,
                description: input.description ?? null,
            })
            .returning();

        await tx.insert(projectMembers).values({
            projectId: project.id,
            userId: userId,
            role: "OWNER",
        });

        return project;
    });
}

export async function getProjectsByUser(userId: string) {
    // Join through project_members so we only return projects
    // the user is actually a member of — not all projects in the DB.
    const rows = await db
        .select({
            id: projects.id,
            name: projects.name,
            description: projects.description,
            ownerId: projects.ownerId,
            createdAt: projects.createdAt,
            updatedAt: projects.updatedAt,
            role: projectMembers.role,
        })
        .from(projects)
        .innerJoin(
            projectMembers,
            and(
                eq(projectMembers.projectId, projects.id),
                eq(projectMembers.userId, userId)
            )
        );

    return rows;
}

export async function getProjectById(projectId: string, userId: string) {
    const [row] = await db
        .select({
            id: projects.id,
            name: projects.name,
            description: projects.description,
            ownerId: projects.ownerId,
            createdAt: projects.createdAt,
            updatedAt: projects.updatedAt,
            role: projectMembers.role,
        })
        .from(projects)
        .innerJoin(
            projectMembers,
            and(
                eq(projectMembers.projectId, projects.id),
                eq(projectMembers.userId, userId)
            )
        )
        .where(eq(projects.id, projectId))
        .limit(1);

    if (!row) {
        throw new NotFoundError("Project not found");
    }

    return row;
}

export async function updateProject(
    projectId: string,
    input: UpdateProjectInput
) {
    const [updated] = await db
        .update(projects)
        .set({
            ...(input.name !== undefined && { name: input.name }),
            ...(input.description !== undefined && { description: input.description }),
        })
        .where(eq(projects.id, projectId))
        .returning();

    if (!updated) {
        throw new NotFoundError("Project not found");
    }

    return updated;
}

export async function deleteProject(projectId: string) {
    const projectEndpoints = await db
        .select({ id: endpoints.id })
        .from(endpoints)
        .where(eq(endpoints.projectId, projectId));

    const [deleted] = await db
        .delete(projects)
        .where(eq(projects.id, projectId))
        .returning({ id: projects.id });

    if (!deleted) {
        throw new NotFoundError("Project not found");
    }

    await Promise.all(
        projectEndpoints.map((ep) => unscheduleEndpoint(ep.id))
    );
}

// Used by authorize middleware — checks membership and returns role
export async function getProjectMembership(projectId: string, userId: string) {
    const [membership] = await db
        .select({
            role: projectMembers.role,
        })
        .from(projectMembers)
        .where(
            and(
                eq(projectMembers.projectId, projectId),
                eq(projectMembers.userId, userId)
            )
        )
        .limit(1);

    return membership ?? null;
}