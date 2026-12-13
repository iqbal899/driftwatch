import type { AuthConfig } from "../../db/types.js";

export const MASKED_SECRET = "••••••••";

/**
 * Sanitizes auth configuration so sensitive secrets (tokens, passwords, keys)
 * are never exposed in API responses or logs.
 */
export function sanitizeAuthConfig(
    authConfig: AuthConfig | null | undefined
): AuthConfig | null {
    if (!authConfig) return null;

    switch (authConfig.type) {
        case "none":
            return { type: "none" };
        case "bearer":
            return { type: "bearer", token: MASKED_SECRET };
        case "basic":
            return {
                type: "basic",
                username: authConfig.username,
                password: MASKED_SECRET,
            };
        case "api_key":
            return {
                type: "api_key",
                header: authConfig.header,
                value: MASKED_SECRET,
            };
        default:
            return authConfig;
    }
}

/**
 * Strips raw credentials from the endpoint record.
 */
export function sanitizeEndpoint<T extends { authConfig?: unknown }>(
    endpoint: T
): T {
    return {
        ...endpoint,
        authConfig: sanitizeAuthConfig(endpoint.authConfig as AuthConfig | null),
    };
}
