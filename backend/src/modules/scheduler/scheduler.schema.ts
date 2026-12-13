import cron from "node-cron";
import { z } from "zod";

export function isValidCronExpression(expression: string): boolean {
    const trimmed = expression.trim();
    if (!trimmed) return false;
    return cron.validate(trimmed);
}

export const cronExpressionSchema = z
    .string()
    .trim()
    .min(1, "Cron expression is required")
    .max(100, "Cron expression cannot exceed 100 characters")
    .superRefine((val, ctx) => {
        const result = cron.validateDetailed(val);
        if (!result.valid) {
            const firstErr = result.errors?.[0]?.message;
            ctx.addIssue({
                code: "custom",
                message: firstErr
                    ? `Invalid cron expression: ${firstErr}`
                    : "Invalid cron expression",
            });
        }
    });

export const upsertScheduleSchema = z.object({
    scheduleCron: cronExpressionSchema,
    isActive: z.boolean().optional().default(true),
});

export type UpsertScheduleInput = z.infer<typeof upsertScheduleSchema>;
