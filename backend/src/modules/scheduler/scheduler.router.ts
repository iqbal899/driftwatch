import { Router } from "express";
import { authenticate } from "../../middleware/authenticate.js";
import { validate } from "../../middleware/validate.js";
import * as schedulerController from "./scheduler.controller.js";
import { upsertScheduleSchema } from "./scheduler.schema.js";

/**
 * Router mounted at /api/v1/endpoints/:endpointId/schedule
 */
export const endpointScheduleRouter = Router({ mergeParams: true });

endpointScheduleRouter.use(authenticate);

endpointScheduleRouter.put(
    "/",
    validate(upsertScheduleSchema),
    schedulerController.upsertSchedule
);

endpointScheduleRouter.delete("/", schedulerController.deleteSchedule);

export default endpointScheduleRouter;
