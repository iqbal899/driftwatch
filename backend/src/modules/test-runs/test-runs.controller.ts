import type { Request, RequestHandler } from "express";
import * as testRunsService from "./test-runs.service.js";
import { paginationQuerySchema } from "./test-runs.schema.js";
import { NotFoundError } from "../../lib/errors.js";

const UUID_REGEX =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function getRequiredRouteParam(
    req: Request,
    paramName: string,
    resourceLabel: string
): string {
    const rawValue = req.params[paramName];
    const value = Array.isArray(rawValue) ? rawValue[0] : rawValue;

    if (!value || typeof value !== "string" || !UUID_REGEX.test(value)) {
        throw new NotFoundError(`${resourceLabel} not found`);
    }

    return value;
}

export const triggerTestRun: RequestHandler = async (req, res, next) => {
    try {
        const endpointId = getRequiredRouteParam(req, "endpointId", "Endpoint");
        const testRun = await testRunsService.executeTestRun(endpointId, {
            userId: req.user.id,
            triggerType: "manual",
        });

        res.status(201).json({
            success: true,
            message: "Test run executed successfully",
            data: { testRun },
        });
    } catch (error) {
        next(error);
    }
};

export const getTestRuns: RequestHandler = async (req, res, next) => {
    try {
        const endpointId = getRequiredRouteParam(req, "endpointId", "Endpoint");
        const query = paginationQuerySchema.parse(req.query);

        const result = await testRunsService.getTestRunsByEndpoint(
            endpointId,
            req.user.id,
            query
        );

        res.status(200).json({
            success: true,
            data: result,
        });
    } catch (error) {
        next(error);
    }
};

export const getTestRun: RequestHandler = async (req, res, next) => {
    try {
        const testRunId = getRequiredRouteParam(req, "testRunId", "Test run");
        const testRun = await testRunsService.getTestRunById(
            testRunId,
            req.user.id
        );

        res.status(200).json({
            success: true,
            data: { testRun },
        });
    } catch (error) {
        next(error);
    }
};
