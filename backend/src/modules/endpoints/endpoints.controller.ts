import type { Request, RequestHandler } from "express";
import * as endpointsService from "./endpoints.service.js";
import type {
    CreateEndpointInput,
    UpdateEndpointInput,
} from "./endpoints.schema.js";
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

function getOptionalRouteParam(
    req: Request,
    paramName: string
): string | undefined {
    const rawValue = req.params[paramName];
    const value = Array.isArray(rawValue) ? rawValue[0] : rawValue;

    if (value && typeof value === "string" && UUID_REGEX.test(value)) {
        return value;
    }

    return undefined;
}

export const createEndpoint: RequestHandler = async (req, res, next) => {
    try {
        const projectId = getRequiredRouteParam(req, "projectId", "Project");
        const endpoint = await endpointsService.createEndpoint(
            projectId,
            req.user.id,
            req.body as CreateEndpointInput
        );

        res.status(201).json({
            success: true,
            message: "Endpoint created successfully",
            data: { endpoint },
        });
    } catch (error) {
        next(error);
    }
};

export const getEndpoints: RequestHandler = async (req, res, next) => {
    try {
        const projectId = getRequiredRouteParam(req, "projectId", "Project");
        const endpoints = await endpointsService.getEndpointsByProject(
            projectId,
            req.user.id
        );

        res.status(200).json({
            success: true,
            data: { endpoints },
        });
    } catch (error) {
        next(error);
    }
};

export const getEndpoint: RequestHandler = async (req, res, next) => {
    try {
        const endpointId = getRequiredRouteParam(req, "endpointId", "Endpoint");
        const projectId = getOptionalRouteParam(req, "projectId");

        const endpoint = await endpointsService.getEndpointById(
            endpointId,
            req.user.id,
            projectId
        );

        res.status(200).json({
            success: true,
            data: { endpoint },
        });
    } catch (error) {
        next(error);
    }
};

export const updateEndpoint: RequestHandler = async (req, res, next) => {
    try {
        const endpointId = getRequiredRouteParam(req, "endpointId", "Endpoint");
        const projectId = getOptionalRouteParam(req, "projectId");

        const endpoint = await endpointsService.updateEndpoint(
            endpointId,
            req.user.id,
            req.body as UpdateEndpointInput,
            projectId
        );

        res.status(200).json({
            success: true,
            message: "Endpoint updated successfully",
            data: { endpoint },
        });
    } catch (error) {
        next(error);
    }
};

export const deleteEndpoint: RequestHandler = async (req, res, next) => {
    try {
        const endpointId = getRequiredRouteParam(req, "endpointId", "Endpoint");
        const projectId = getOptionalRouteParam(req, "projectId");

        await endpointsService.deleteEndpoint(
            endpointId,
            req.user.id,
            projectId
        );

        res.status(200).json({
            success: true,
            message: "Endpoint deleted successfully",
        });
    } catch (error) {
        next(error);
    }
};
