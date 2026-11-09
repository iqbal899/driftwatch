import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { UnauthorizedError } from "../lib/errors.js";
import type { JwtPayload } from "../modules/auth/auth.service.js";

// Extend Express Request so req.user is available in controllers
declare global {
    namespace Express {
        interface Request {
            user: {
                id: string;
                email: string;
            };
        }
    }
}

export const authenticate: RequestHandler = (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader?.startsWith("Bearer ")) {
        next(new UnauthorizedError("Missing or invalid authorization header"));
        return;
    }

    const token = authHeader.slice(7);

    try {
        const payload = jwt.verify(token, env.JWT_SECRET) as JwtPayload;
        req.user = { id: payload.sub, email: payload.email };
        next();
    } catch {
        next(new UnauthorizedError("Invalid or expired token"));
    }
};