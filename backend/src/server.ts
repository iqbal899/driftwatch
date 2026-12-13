import app from "./app.js";
import { env } from "./config/env.js";
import { pool } from "./config/database.js";
import {
    initScheduler,
    stopAllScheduledJobs,
} from "./modules/scheduler/scheduler.service.js";

const startServer = async () => {
    try {
        await pool.query("SELECT 1");
        await initScheduler();

        const server = app.listen(env.PORT, () => {
            console.log(`DriftWatch API running on port ${env.PORT}`);
            console.log(`Environment: ${env.NODE_ENV}`);
        });

        const shutdown = () => {
            console.log("Shutting down server...");

            server.close(async () => {
                await stopAllScheduledJobs();
                await pool.end();
                console.log("Server and database connections closed");
                process.exit(0);
            });
        };

        process.on("SIGINT", shutdown);
        process.on("SIGTERM", shutdown);
    } catch (error) {
        console.error("Failed to start DriftWatch API:", error);
        await pool.end();
        process.exit(1);
    }
};

startServer();