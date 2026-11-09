import type { RequestHandler } from "express";
import type { ZodSchema } from "zod";

export const validate =
    (schema: ZodSchema): RequestHandler =>
        (req, res, next) => {
            const result = schema.safeParse(req.body);

            if (!result.success) {
                next(result.error);
                return;
            }

            req.body = result.data;
            next();
        };