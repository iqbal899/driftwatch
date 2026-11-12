import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requireProjectAccess } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { addMemberSchema, updateMemberRoleSchema } from "./members.schema.js";
import * as membersController from "./members.controller.js";

const router = Router({ mergeParams: true });

// All routes require authentication + at minimum project membership
router.use(authenticate);

// GET /projects/:projectId/members — any member can list
router.get(
    "/",
    requireProjectAccess(),
    membersController.getMembers
);

// POST /projects/:projectId/members — OWNER only
router.post(
    "/",
    requireProjectAccess("OWNER"),
    validate(addMemberSchema),
    membersController.addMember
);

// PATCH /projects/:projectId/members/:userId — OWNER only
router.patch(
    "/:userId",
    requireProjectAccess("OWNER"),
    validate(updateMemberRoleSchema),
    membersController.updateMemberRole
);

// DELETE /projects/:projectId/members/:userId — OWNER only
router.delete(
    "/:userId",
    requireProjectAccess("OWNER"),
    membersController.removeMember
);

export default router;