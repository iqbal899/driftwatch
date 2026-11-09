import type { RequestHandler } from "express";
import * as authService from "./auth.service.js";
import type { RegisterInput, LoginInput } from "./auth.schema.js";

export const register: RequestHandler = async (req, res, next) => {
    try {
        const result = await authService.registerUser(req.body as RegisterInput);

        res.status(201).json({
            success: true,
            message: "Account created successfully",
            data: result,
        });
    } catch (error) {
        next(error);
    }
};

export const login: RequestHandler = async (req, res, next) => {
    try {
        const result = await authService.loginUser(req.body as LoginInput);

        res.status(200).json({
            success: true,
            message: "Login successful",
            data: result,
        });
    } catch (error) {
        next(error);
    }
};

export const logout: RequestHandler = (req, res) => {
    // JWT is stateless — logout is handled client-side by discarding the token.
    // This endpoint exists so the frontend has a consistent auth API surface.
    res.status(200).json({
        success: true,
        message: "Logged out successfully",
    });
};

export const me: RequestHandler = async (req, res, next) => {
    try {
        const user = await authService.getCurrentUser(req.user.id);

        if (!user) {
            // Token was valid but user no longer exists in DB
            res.status(404).json({ success: false, message: "User not found" });
            return;
        }

        res.status(200).json({
            success: true,
            data: { user },
        });
    } catch (error) {
        next(error);
    }
};