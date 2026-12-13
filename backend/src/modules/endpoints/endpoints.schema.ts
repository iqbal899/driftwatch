import { z } from "zod";
import { cronExpressionSchema } from "../scheduler/scheduler.schema.js";

export const httpMethods = [
    "GET",
    "POST",
    "PUT",
    "PATCH",
    "DELETE",
    "HEAD",
    "OPTIONS",
] as const;

export const bodyTypes = ["json", "form", "text", "none"] as const;

export const authConfigSchema = z.discriminatedUnion("type", [
    z.object({
        type: z.literal("none"),
    }),
    z.object({
        type: z.literal("bearer"),
        token: z.string().min(1, "Bearer token cannot be empty"),
    }),
    z.object({
        type: z.literal("basic"),
        username: z.string().min(1, "Basic auth username cannot be empty"),
        password: z.string().min(1, "Basic auth password cannot be empty"),
    }),
    z.object({
        type: z.literal("api_key"),
        header: z.string().min(1, "API key header name cannot be empty"),
        value: z.string().min(1, "API key value cannot be empty"),
    }),
]);

export const assertionSchema = z.union([
    z.object({
        type: z.literal("status_code"),
        operator: z.enum(["equals", "not_equals", "in", "less_than", "greater_than"]),
        expected: z.union([z.number().int(), z.array(z.number().int())]),
    }),
    z.object({
        type: z.literal("latency"),
        operator: z.enum(["less_than", "greater_than", "equals"]),
        thresholdMs: z.number().int().positive(),
    }),
    z.object({
        type: z.literal("body_field"),
        field: z.string().min(1),
        operator: z.enum(["equals", "not_equals", "contains", "exists", "does_not_exist"]),
        expected: z.unknown().optional(),
    }),
    z.object({
        type: z.literal("header"),
        header: z.string().min(1),
        operator: z.enum(["equals", "not_equals", "contains", "exists", "does_not_exist"]),
        expected: z.string().optional(),
    }),
    z.record(z.string(), z.unknown()),
]);

const urlSchema = z
    .string()
    .trim()
    .url("Must be a valid URL")
    .refine(
        (val) => val.startsWith("http://") || val.startsWith("https://"),
        { message: "URL must start with http:// or https://" }
    );

export const createEndpointSchema = z.object({
    name: z.string().trim().min(1, "Name is required").max(255, "Name cannot exceed 255 characters"),
    url: urlSchema,
    method: z.enum(httpMethods).default("GET"),
    headers: z.record(z.string(), z.string()).optional().default({}),
    queryParams: z.record(z.string(), z.string()).optional().default({}),
    bodyType: z.enum(bodyTypes).optional().default("none"),
    body: z.unknown().optional().nullable(),
    authConfig: authConfigSchema.optional().nullable(),
    assertions: z.array(assertionSchema).optional().default([]),
    contract: z.record(z.string(), z.unknown()).optional().nullable(),
    scheduleCron: cronExpressionSchema.optional().nullable(),
    isActive: z.boolean().optional().default(false),
    timeoutMs: z
        .number()
        .int()
        .min(100, "Timeout must be at least 100ms")
        .max(60000, "Timeout cannot exceed 60000ms")
        .optional()
        .default(10000),
});

export const updateEndpointSchema = z
    .object({
        name: z.string().trim().min(1, "Name cannot be empty").max(255).optional(),
        url: urlSchema.optional(),
        method: z.enum(httpMethods).optional(),
        headers: z.record(z.string(), z.string()).optional(),
        queryParams: z.record(z.string(), z.string()).optional(),
        bodyType: z.enum(bodyTypes).optional(),
        body: z.unknown().optional().nullable(),
        authConfig: authConfigSchema.optional().nullable(),
        assertions: z.array(assertionSchema).optional(),
        contract: z.record(z.string(), z.unknown()).optional().nullable(),
        scheduleCron: cronExpressionSchema.optional().nullable(),
        isActive: z.boolean().optional(),
        timeoutMs: z
            .number()
            .int()
            .min(100, "Timeout must be at least 100ms")
            .max(60000, "Timeout cannot exceed 60000ms")
            .optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
        message: "At least one field must be provided",
    });

export type CreateEndpointInput = z.infer<typeof createEndpointSchema>;
export type UpdateEndpointInput = z.infer<typeof updateEndpointSchema>;
export type AuthConfigInput = z.infer<typeof authConfigSchema>;
export type AssertionInput = z.infer<typeof assertionSchema>;
