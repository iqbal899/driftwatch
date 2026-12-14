import express from "express";
import { pool } from "./config/database.js";
import { errorHandler } from "./middleware/error-handler.js";
import authRouter from "./modules/auth/auth.router.js";
import projectsRouter from "./modules/projects/projects.router.js";
import membersRouter from "./modules/members/members.router.js";
import {
    projectEndpointsRouter,
    endpointsRouter,
} from "./modules/endpoints/endpoints.router.js";
import {
    endpointTestRunsRouter,
    testRunsRouter,
} from "./modules/test-runs/test-runs.router.js";
import endpointScheduleRouter from "./modules/scheduler/scheduler.router.js";

const app = express();

const allowedOrigins = (process.env.CORS_ORIGIN ?? "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean)
    .map((origin) =>
        /^https?:\/\//i.test(origin) ? origin : `https://${origin}`
    );

app.use((req, res, next) => {
    const requestOrigin = req.headers.origin;
    if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
        res.setHeader("Access-Control-Allow-Origin", requestOrigin);
        res.setHeader("Vary", "Origin");
    } else if (!requestOrigin && allowedOrigins.length === 1) {
        res.setHeader("Access-Control-Allow-Origin", allowedOrigins[0]);
    }
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type,Authorization");
    if (req.method === "OPTIONS") {
        res.status(204).end();
        return;
    }
    next();
});

app.use(express.json({ limit: "1mb" }));

// Routes
app.use("/api/v1/auth", authRouter);
app.use("/api/v1/projects", projectsRouter);
app.use("/api/v1/projects/:projectId/members", membersRouter);
app.use("/api/v1/projects/:projectId/endpoints", projectEndpointsRouter);
app.use("/api/v1/endpoints", endpointsRouter);
app.use("/api/v1/endpoints/:endpointId/test-runs", endpointTestRunsRouter);
app.use("/api/v1/endpoints/:endpointId/schedule", endpointScheduleRouter);
app.use("/api/v1/test-runs", testRunsRouter);

app.get("/api/v1", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Welcome to DriftWatch API",
        version: "1.0.0",
    });
});

app.get("/api/v1/health", async (req, res) => {
    try {
        await pool.query("SELECT 1");

        res.status(200).json({
            success: true,
            status: "healthy",
            database: "connected",
        });
    } catch {
        res.status(503).json({
            success: false,
            status: "unhealthy",
            database: "disconnected",
        });
    }
});

app.use(errorHandler);

export default app;