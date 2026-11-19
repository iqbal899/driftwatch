import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import * as testRunsController from "./test-runs.controller.js";

/**
 * Router mounted at /api/v1/endpoints/:endpointId/test-runs
 */
export const endpointTestRunsRouter = Router({ mergeParams: true });

endpointTestRunsRouter.use(authenticate);

endpointTestRunsRouter.post("/", testRunsController.triggerTestRun);
endpointTestRunsRouter.get("/", testRunsController.getTestRuns);

/**
 * Router mounted directly at /api/v1/test-runs
 */
export const testRunsRouter = Router();

testRunsRouter.use(authenticate);

testRunsRouter.get("/:testRunId", testRunsController.getTestRun);

export default testRunsRouter;
