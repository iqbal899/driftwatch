import type { AuthConfig } from "../../db/types.js";

export interface ExecutionInput {
    url: string;
    method: string;
    headers?: Record<string, string> | null;
    queryParams?: Record<string, string> | null;
    bodyType?: "json" | "form" | "text" | "none" | null;
    body?: unknown;
    authConfig?: AuthConfig | null;
    timeoutMs?: number | null;
}

export interface ExecutionResult {
    statusCode: number | null;
    responseTimeMs: number;
    responseBody: string | null;
    parsedJson: unknown | null;
    responseHeaders: Record<string, string>;
    errorMessage: string | null;
}

const MAX_BODY_LENGTH = 1_000_000; // 1 MB safety cap

export async function executeHttpRequest(
    input: ExecutionInput
): Promise<ExecutionResult> {
    const timeoutMs = input.timeoutMs ?? 10000;
    const method = input.method.toUpperCase();

    // 1. Build target URL with query parameters
    let targetUrl: URL;
    try {
        targetUrl = new URL(input.url);
        if (input.queryParams && typeof input.queryParams === "object") {
            for (const [key, value] of Object.entries(input.queryParams)) {
                if (value !== undefined && value !== null) {
                    targetUrl.searchParams.append(key, String(value));
                }
            }
        }
    } catch (err) {
        return {
            statusCode: null,
            responseTimeMs: 0,
            responseBody: null,
            parsedJson: null,
            responseHeaders: {},
            errorMessage: `Invalid URL: ${err instanceof Error ? err.message : String(err)}`,
        };
    }

    // 2. Prepare headers (shallow copy)
    const requestHeaders: Record<string, string> = {};
    if (input.headers && typeof input.headers === "object") {
        for (const [key, value] of Object.entries(input.headers)) {
            if (value !== undefined && value !== null) {
                requestHeaders[key] = String(value);
            }
        }
    }

    // 3. Apply authentication configuration
    if (input.authConfig) {
        switch (input.authConfig.type) {
            case "bearer":
                requestHeaders["Authorization"] = `Bearer ${input.authConfig.token}`;
                break;
            case "basic": {
                const credentials = Buffer.from(
                    `${input.authConfig.username}:${input.authConfig.password}`
                ).toString("base64");
                requestHeaders["Authorization"] = `Basic ${credentials}`;
                break;
            }
            case "api_key":
                requestHeaders[input.authConfig.header] = input.authConfig.value;
                break;
            case "none":
            default:
                break;
        }
    }

    // 4. Format and serialize the request body
    let requestBody: string | undefined = undefined;
    const isBodyAllowed = method !== "GET" && method !== "HEAD";

    if (isBodyAllowed && input.bodyType && input.bodyType !== "none") {
        const hasContentType = Object.keys(requestHeaders).some(
            (h) => h.toLowerCase() === "content-type"
        );

        if (input.bodyType === "json") {
            if (!hasContentType) {
                requestHeaders["Content-Type"] = "application/json";
            }
            requestBody =
                typeof input.body === "string"
                    ? input.body
                    : JSON.stringify(input.body ?? null);
        } else if (input.bodyType === "form") {
            if (!hasContentType) {
                requestHeaders["Content-Type"] = "application/x-www-form-urlencoded";
            }
            if (typeof input.body === "object" && input.body !== null) {
                const params = new URLSearchParams();
                for (const [k, v] of Object.entries(input.body as Record<string, unknown>)) {
                    if (v !== undefined && v !== null) {
                        params.append(k, String(v));
                    }
                }
                requestBody = params.toString();
            } else if (typeof input.body === "string") {
                requestBody = input.body;
            }
        } else if (input.bodyType === "text") {
            if (!hasContentType) {
                requestHeaders["Content-Type"] = "text/plain";
            }
            requestBody =
                typeof input.body === "string"
                    ? input.body
                    : String(input.body ?? "");
        }
    }

    // 5. Execute HTTP request with performance timing and timeout
    const startTime = performance.now();

    try {
        const response = await fetch(targetUrl.toString(), {
            method,
            headers: requestHeaders,
            body: requestBody,
            signal: AbortSignal.timeout(timeoutMs),
            redirect: "follow",
        });

        const responseTimeMs = Math.round(performance.now() - startTime);

        // Collect response headers
        const responseHeaders: Record<string, string> = {};
        response.headers.forEach((value, key) => {
            responseHeaders[key.toLowerCase()] = value;
        });

        // Read response body text safely
        let rawBody = await response.text();
        if (rawBody.length > MAX_BODY_LENGTH) {
            rawBody = rawBody.slice(0, MAX_BODY_LENGTH) + "\n... [truncated]";
        }

        let parsedJson: unknown = null;
        try {
            parsedJson = JSON.parse(rawBody);
        } catch {
            parsedJson = null;
        }

        return {
            statusCode: response.status,
            responseTimeMs,
            responseBody: rawBody,
            parsedJson,
            responseHeaders,
            errorMessage: null,
        };
    } catch (error) {
        const responseTimeMs = Math.round(performance.now() - startTime);
        let errorMessage = "Request failed";

        if (error instanceof Error) {
            if (error.name === "TimeoutError" || error.name === "AbortError") {
                errorMessage = `Request timed out after ${timeoutMs}ms`;
            } else {
                errorMessage = error.message;
            }
        }

        return {
            statusCode: null,
            responseTimeMs,
            responseBody: null,
            parsedJson: null,
            responseHeaders: {},
            errorMessage,
        };
    }
}
