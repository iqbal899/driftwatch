import type { Request, RequestHandler } from "express";
import { NotFoundError } from "../../lib/errors.js";
import type { UpsertScheduleInput } from "./scheduler.schema.js";
import * as schedulerService from "./scheduler.service.js";

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getEndpointIdParam(req: Request): string {
    const rawValue = req.params.endpointId;
    const value = Array.isArray(rawValue) ? rawValue[0] : rawValue;

    if (!value || typeof value !== "string" || !UUID_REGEX.test(value)) {
        throw new NotFoundError("Endpoint not found");
    }

    return value;
}

export const upsertSchedule: RequestHandler = async (req, res, next) => {
    try {
        const endpointId = getEndpointIdParam(req);
        const result = await schedulerService.upsertEndpointSchedule(
            endpointId,
            req.user.id,
            req.body as UpsertScheduleInput
        );

        res.status(200).json({
            success: true,
            message: result.endpoint.isActive
                ? "Endpoint schedule updated and activated"
                : "Endpoint schedule saved (paused)",
            data: result,
        });
    } catch (error) {
        next(error);
    }
};

export const deleteSchedule: RequestHandler = async (req, res, next) => {
    try {
        const endpointId = getEndpointIdParam(req);
        const result = await schedulerService.removeEndpointSchedule(
            endpointId,
            req.user.id
        );

        res.status(200).json({
            success: true,
            message: "Endpoint schedule removed",
            data: result,
        });
    } catch (error) {
        next(error);
    }
};
