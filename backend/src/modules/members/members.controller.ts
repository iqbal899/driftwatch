import type { RequestHandler } from "express";
import * as membersService from "./members.service.js";
import type { AddMemberInput, UpdateMemberRoleInput } from "./members.schema.js";
import { NotFoundError } from "../../lib/errors.js";

const getRouteParam = (value: string | string[] | undefined): string => {
    if (typeof value === "string" && value.length > 0) {
        return value;
    }

    if (Array.isArray(value) && typeof value[0] === "string" && value[0].length > 0) {
        return value[0];
    }

    throw new NotFoundError("Resource not found");
};

export const getMembers: RequestHandler = async (req, res, next) => {
    try {
        const projectId = getRouteParam(req.params.projectId);
        const members = await membersService.getProjectMembers(projectId);

        res.status(200).json({
            success: true,
            data: { members },
        });
    } catch (error) {
        next(error);
    }
};

export const addMember: RequestHandler = async (req, res, next) => {
    try {
        const projectId = getRouteParam(req.params.projectId);
        const member = await membersService.addProjectMember(
            projectId,
            req.body as AddMemberInput
        );

        res.status(201).json({
            success: true,
            message: "Member added successfully",
            data: { member },
        });
    } catch (error) {
        next(error);
    }
};

export const updateMemberRole: RequestHandler = async (req, res, next) => {
    try {
        const projectId = getRouteParam(req.params.projectId);
        const userId = getRouteParam(req.params.userId);
        const member = await membersService.updateMemberRole(
            projectId,
            userId,
            req.body as UpdateMemberRoleInput
        );

        res.status(200).json({
            success: true,
            message: "Member role updated successfully",
            data: { member },
        });
    } catch (error) {
        next(error);
    }
};

export const removeMember: RequestHandler = async (req, res, next) => {
    try {
        const projectId = getRouteParam(req.params.projectId);
        const userId = getRouteParam(req.params.userId);

        await membersService.removeProjectMember(
            projectId,
            userId,
            req.user.id
        );

        res.status(200).json({
            success: true,
            message: "Member removed successfully",
        });
    } catch (error) {
        next(error);
    }
};