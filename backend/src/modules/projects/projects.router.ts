import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requireProjectAccess } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import { createProjectSchema, updateProjectSchema } from "./projects.schema.js";
import * as projectsController from "./projects.controller.js";

const router = Router();

// All project routes require authentication
router.use(authenticate);

// POST /projects — create a new project
router.post(
    "/",
    validate(createProjectSchema),
    projectsController.createProject
);

// GET /projects — list all projects the user is a member of
router.get("/", projectsController.getProjects);

// GET /projects/:projectId — get a specific project (any member)
router.get(
    "/:projectId",
    requireProjectAccess(),
    projectsController.getProject
);

// PATCH /projects/:projectId — update project (OWNER only)
router.patch(
    "/:projectId",
    requireProjectAccess("OWNER"),
    validate(updateProjectSchema),
    projectsController.updateProject
);

// DELETE /projects/:projectId — delete project (OWNER only)
router.delete(
    "/:projectId",
    requireProjectAccess("OWNER"),
    projectsController.deleteProject
);

export default router;