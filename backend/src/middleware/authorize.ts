import type { RequestHandler } from "express";
import { getProjectMembership } from "../modules/projects/projects.service.js";
import { ForbiddenError, NotFoundError } from "../lib/errors.js";

// Extend Express Request to carry membership info downstream
declare global {
    namespace Express {
        interface Request {
            projectRole?: "OWNER" | "MEMBER";
        }
    }
}

// requireProjectAccess() — call with no args to allow any member,
// or pass "OWNER" to restrict to owners only.
//
// Expects :projectId in route params.
// Must be used after authenticate middleware.
export const requireProjectAccess = (
    requiredRole?: "OWNER"
): RequestHandler =>
    async (req, res, next) => {
        const projectId = req.params.projectId;

        if (typeof projectId !== "string") {
            next(new NotFoundError("Project not found"));
            return;
        }

        try {
            const membership = await getProjectMembership(projectId, req.user.id);

            if (!membership) {
                // Return 404 not 403 — don't confirm the project exists to non-members
                next(new NotFoundError("Project not found"));
                return;
            }

            if (requiredRole === "OWNER" && membership.role !== "OWNER") {
                next(new ForbiddenError("Only the project owner can perform this action"));
                return;
            }

            req.projectRole = membership.role;
            next();
        } catch (error) {
            next(error);
        }
    };