import { eq, and } from "drizzle-orm";
import { db } from "../../config/database.js";
import { users, projectMembers } from "../../db/schema/index.js";
import {
    NotFoundError,
    ConflictError,
    ForbiddenError,
} from "../../lib/errors.js";
import type {
    AddMemberInput,
    UpdateMemberRoleInput,
} from "./members.schema.js";

export async function getProjectMembers(projectId: string) {
    const members = await db
        .select({
            userId: projectMembers.userId,
            role: projectMembers.role,
            joinedAt: projectMembers.joinedAt,
            name: users.name,
            email: users.email,
        })
        .from(projectMembers)
        .innerJoin(users, eq(projectMembers.userId, users.id))
        .where(eq(projectMembers.projectId, projectId));

    return members;
}

export async function addProjectMember(
    projectId: string,
    input: AddMemberInput
) {
    // Look up the user by email — they must already have an account
    const [user] = await db
        .select({ id: users.id, name: users.name, email: users.email })
        .from(users)
        .where(eq(users.email, input.email))
        .limit(1);

    if (!user) {
        throw new NotFoundError("No account found with that email address");
    }

    // Check they are not already a member
    const [existing] = await db
        .select({ role: projectMembers.role })
        .from(projectMembers)
        .where(
            and(
                eq(projectMembers.projectId, projectId),
                eq(projectMembers.userId, user.id)
            )
        )
        .limit(1);

    if (existing) {
        throw new ConflictError("User is already a member of this project");
    }

    // Add as MEMBER — only service logic can make someone OWNER
    await db.insert(projectMembers).values({
        projectId,
        userId: user.id,
        role: "MEMBER",
    });

    return { userId: user.id, name: user.name, email: user.email, role: "MEMBER" as const };
}

export async function updateMemberRole(
    projectId: string,
    targetUserId: string,
    input: UpdateMemberRoleInput
) {
    // Ensure the target user is actually a member
    const [membership] = await db
        .select({ role: projectMembers.role })
        .from(projectMembers)
        .where(
            and(
                eq(projectMembers.projectId, projectId),
                eq(projectMembers.userId, targetUserId)
            )
        )
        .limit(1);

    if (!membership) {
        throw new NotFoundError("User is not a member of this project");
    }

    // Prevent demoting the last OWNER
    if (membership.role === "OWNER" && input.role === "MEMBER") {
        const ownerCount = await db
            .select({ role: projectMembers.role })
            .from(projectMembers)
            .where(
                and(
                    eq(projectMembers.projectId, projectId),
                    eq(projectMembers.role, "OWNER")
                )
            );

        if (ownerCount.length <= 1) {
            throw new ForbiddenError(
                "Cannot demote the only owner — transfer ownership first"
            );
        }
    }

    const [updated] = await db
        .update(projectMembers)
        .set({ role: input.role })
        .where(
            and(
                eq(projectMembers.projectId, projectId),
                eq(projectMembers.userId, targetUserId)
            )
        )
        .returning();

    return updated;
}

export async function removeProjectMember(
    projectId: string,
    targetUserId: string,
    requestingUserId: string
) {
    const [membership] = await db
        .select({ role: projectMembers.role })
        .from(projectMembers)
        .where(
            and(
                eq(projectMembers.projectId, projectId),
                eq(projectMembers.userId, targetUserId)
            )
        )
        .limit(1);

    if (!membership) {
        throw new NotFoundError("User is not a member of this project");
    }

    // Cannot remove the last OWNER
    if (membership.role === "OWNER") {
        const ownerCount = await db
            .select({ role: projectMembers.role })
            .from(projectMembers)
            .where(
                and(
                    eq(projectMembers.projectId, projectId),
                    eq(projectMembers.role, "OWNER")
                )
            );

        if (ownerCount.length <= 1) {
            throw new ForbiddenError(
                "Cannot remove the only owner — transfer ownership first"
            );
        }
    }

    await db
        .delete(projectMembers)
        .where(
            and(
                eq(projectMembers.projectId, projectId),
                eq(projectMembers.userId, targetUserId)
            )
        );
}