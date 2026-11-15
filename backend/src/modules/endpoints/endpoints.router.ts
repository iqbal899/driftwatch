import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { requireProjectAccess } from "../../middleware/authorize.js";
import { validate } from "../../middleware/validate.js";
import {
    createEndpointSchema,
    updateEndpointSchema,
} from "./endpoints.schema.js";
import * as endpointsController from "./endpoints.controller.js";

/**
 * Router mounted at /api/v1/projects/:projectId/endpoints
 */
export const projectEndpointsRouter = Router({ mergeParams: true });

projectEndpointsRouter.use(authenticate, requireProjectAccess());

projectEndpointsRouter.post(
    "/",
    validate(createEndpointSchema),
    endpointsController.createEndpoint
);

projectEndpointsRouter.get("/", endpointsController.getEndpoints);

projectEndpointsRouter.get(
    "/:endpointId",
    endpointsController.getEndpoint
);

projectEndpointsRouter.patch(
    "/:endpointId",
    validate(updateEndpointSchema),
    endpointsController.updateEndpoint
);

projectEndpointsRouter.delete(
    "/:endpointId",
    endpointsController.deleteEndpoint
);

/**
 * Router mounted directly at /api/v1/endpoints
 */
export const endpointsRouter = Router();

endpointsRouter.use(authenticate);

endpointsRouter.get("/:endpointId", endpointsController.getEndpoint);

endpointsRouter.patch(
    "/:endpointId",
    validate(updateEndpointSchema),
    endpointsController.updateEndpoint
);

endpointsRouter.delete("/:endpointId", endpointsController.deleteEndpoint);

export default endpointsRouter;
