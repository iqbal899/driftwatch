import * as projectsService from "./projects.service.js";
import type { CreateProjectInput, UpdateProjectInput } from "./projects.schema.js";
import type { Request, RequestHandler } from "express";
import { NotFoundError } from "../../lib/errors.js";

function getProjectId(req: Request): string {
    const projectId = req.params.projectId;

    if (typeof projectId !== "string") {
        throw new NotFoundError("Project not found");
    }

    return projectId;
}

export const createProject: RequestHandler = async (req, res, next) => {
    try {
        const project = await projectsService.createProject(
            req.user.id,
            req.body as CreateProjectInput
        );

        res.status(201).json({
            success: true,
            message: "Project created successfully",
            data: { project },
        });
    } catch (error) {
        next(error);
    }
};

export const getProjects: RequestHandler = async (req, res, next) => {
    try {
        const projects = await projectsService.getProjectsByUser(req.user.id);

        res.status(200).json({
            success: true,
            data: { projects },
        });
    } catch (error) {
        next(error);
    }
};

export const getProject: RequestHandler = async (req, res, next) => {
    try {
        const project = await projectsService.getProjectById(
            getProjectId(req),
            req.user.id
        );

        res.status(200).json({
            success: true,
            data: { project },
        });
    } catch (error) {
        next(error);
    }
};

export const updateProject: RequestHandler = async (req, res, next) => {
    try {
        const project = await projectsService.updateProject(
            getProjectId(req),
            req.body as UpdateProjectInput
        );

        res.status(200).json({
            success: true,
            message: "Project updated successfully",
            data: { project },
        });
    } catch (error) {
        next(error);
    }
};

export const deleteProject: RequestHandler = async (req, res, next) => {
    try {
        await projectsService.deleteProject(getProjectId(req));

        res.status(200).json({
            success: true,
            message: "Project deleted successfully",
        });
    } catch (error) {
        next(error);
    }
};