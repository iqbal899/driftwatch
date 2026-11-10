import { z } from "zod";

export const createProjectSchema = z.object({
    name: z.string().min(1).max(150),
    description: z.string().max(500).optional(),
});

export const updateProjectSchema = z.object({
    name: z.string().min(1).max(150).optional(),
    description: z.string().max(500).optional(),
}).refine(
    (data) => Object.keys(data).length > 0,
    { message: "At least one field must be provided" }
);

export type CreateProjectInput = z.infer<typeof createProjectSchema>;
export type UpdateProjectInput = z.infer<typeof updateProjectSchema>;