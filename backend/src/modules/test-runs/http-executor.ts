
import type { AuthConfig } from "../../db/types.js";
import { Agent, buildConnector, fetch } from "undici";
import {
    validateTargetUrl,
    createPinnedDispatcher,
} from "./ssrf-guard.js";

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

const MAX_BODY_LENGTH = 1_000_000;
const MAX_REDIRECTS = 5;

function setHeader(
    headers: Record<string, string>,
    name: string,
    value: string
) {
    const existing = Object.keys(headers).find(
        (key) => key.toLowerCase() === name.toLowerCase()
    );

    if (existing) {
        headers[existing] = value;
    } else {
        headers[name] = value;
    }
}

function deleteHeader(
    headers: Record<string, string>,
    name: string
) {
    for (const key of Object.keys(headers)) {
        if (key.toLowerCase() === name.toLowerCase()) {
            delete headers[key];
        }
    }
}

async function readLimitedBody(
    response: Awaited<ReturnType<typeof fetch>>
): Promise<string> {
    const reader = response.body?.getReader();

    if (!reader) {
        return "";
    }

    const chunks: Buffer[] = [];
    let totalLength = 0;
    let truncated = false;

    try {
        while (true) {
            const { done, value } = await reader.read();

            if (done) {
                break;
            }

            const remaining = MAX_BODY_LENGTH - totalLength;

            if (value.byteLength > remaining) {
                if (remaining > 0) {
                    chunks.push(Buffer.from(value.subarray(0, remaining)));
                    totalLength += remaining;
                }

                truncated = true;
                await reader.cancel();
                break;
            }

            chunks.push(Buffer.from(value));
            totalLength += value.byteLength;
        }
    } finally {
        reader.releaseLock();
    }

    let result = Buffer.concat(chunks).toString("utf8");

    if (truncated) {
        result += "\n... [truncated]";
    }

    return result;
}

export async function executeHttpRequest(
    input: ExecutionInput
): Promise<ExecutionResult> {
    const timeoutMs = Math.max(1, input.timeoutMs ?? 10000);
    const startTime = performance.now();
    const method = input.method.toUpperCase();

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
    } catch {
        return {
            statusCode: null,
            responseTimeMs: 0,
            responseBody: null,
            parsedJson: null,
            responseHeaders: {},
            errorMessage: "Invalid URL",
        };
    }

    const requestHeaders: Record<string, string> = {};

    if (input.headers && typeof input.headers === "object") {
        for (const [key, value] of Object.entries(input.headers)) {
            if (value !== undefined && value !== null) {
                requestHeaders[key] = String(value);
            }
        }
    }

    if (input.authConfig) {
        switch (input.authConfig.type) {
            case "bearer":
                setHeader(
                    requestHeaders,
                    "Authorization",
                    `Bearer ${input.authConfig.token}`
                );
                break;

            case "basic": {
                const credentials = Buffer.from(
                    `${input.authConfig.username}:${input.authConfig.password}`
                ).toString("base64");

                setHeader(
                    requestHeaders,
                    "Authorization",
                    `Basic ${credentials}`
                );
                break;
            }

            case "api_key":
                setHeader(
                    requestHeaders,
                    input.authConfig.header,
                    input.authConfig.value
                );
                break;
        }
    }

    let requestBody: string | undefined;

    const isBodyAllowed = method !== "GET" && method !== "HEAD";

    if (isBodyAllowed && input.bodyType && input.bodyType !== "none") {
        const hasContentType = Object.keys(requestHeaders).some(
            (key) => key.toLowerCase() === "content-type"
        );

        if (input.bodyType === "json") {
            if (!hasContentType) {
                setHeader(requestHeaders, "Content-Type", "application/json");
            }

            requestBody =
                typeof input.body === "string"
                    ? input.body
                    : JSON.stringify(input.body ?? null);
        } else if (input.bodyType === "form") {
            if (!hasContentType) {
                setHeader(
                    requestHeaders,
                    "Content-Type",
                    "application/x-www-form-urlencoded"
                );
            }

            if (typeof input.body === "object" && input.body !== null) {
                const params = new URLSearchParams();

                for (const [key, value] of Object.entries(
                    input.body as Record<string, unknown>
                )) {
                    if (value !== undefined && value !== null) {
                        params.append(key, String(value));
                    }
                }

                requestBody = params.toString();
            } else if (typeof input.body === "string") {
                requestBody = input.body;
            }
        } else if (input.bodyType === "text") {
            if (!hasContentType) {
                setHeader(requestHeaders, "Content-Type", "text/plain");
            }

            requestBody =
                typeof input.body === "string"
                    ? input.body
                    : String(input.body ?? "");
        }
    }

    let currentUrl = targetUrl;
    let currentMethod = method;
    let currentBody = requestBody;

    try {
        for (let redirectCount = 0; ; redirectCount++) {
            const elapsed = performance.now() - startTime;
            const remainingTimeout = Math.max(
                1,
                Math.floor(timeoutMs - elapsed)
            );

            if (remainingTimeout <= 0) {
                throw new Error("Request timed out");
            }

            // Validate the destination and resolve its public IP addresses.
            const validatedTarget = await validateTargetUrl(
                currentUrl.toString()
            );

            // Connect using the validated IP, not a fresh DNS lookup.
            const dispatcher = createPinnedDispatcher(validatedTarget);

            try {
                const response = await fetch(currentUrl.toString(), {
                    method: currentMethod,
                    headers: requestHeaders,
                    body: currentBody,
                    signal: AbortSignal.timeout(remainingTimeout),
                    redirect: "manual",
                    dispatcher,
                });

                const location = response.headers.get("location");

                const isRedirect =
                    [301, 302, 303, 307, 308].includes(response.status) &&
                    location !== null;

                if (isRedirect) {
                    if (redirectCount >= MAX_REDIRECTS) {
                        await response.body?.cancel();
                        throw new Error("Maximum redirect limit exceeded");
                    }

                    const nextUrl = new URL(location, currentUrl);

                    // Do not send credentials to another origin.
                    if (nextUrl.origin !== currentUrl.origin) {
                        deleteHeader(requestHeaders, "authorization");
                        deleteHeader(requestHeaders, "proxy-authorization");
                        deleteHeader(requestHeaders, "cookie");
                        deleteHeader(requestHeaders, "cookie2");

                        if (input.authConfig?.type === "api_key") {
                            deleteHeader(
                                requestHeaders,
                                input.authConfig.header
                            );
                        }
                    }

                    // Follow standard redirect method rules.
                    if (
                        response.status === 303 && currentMethod !== "HEAD" ||
                        (response.status === 301 || response.status === 302) &&
                        currentMethod === "POST"
                    ) {
                        currentMethod = "GET";
                        currentBody = undefined;

                        deleteHeader(requestHeaders, "content-type");
                        deleteHeader(requestHeaders, "content-length");
                    }

                    await response.body?.cancel();

                    currentUrl = nextUrl;
                    continue;
                }

                const responseTimeMs = Math.round(
                    performance.now() - startTime
                );

                const responseHeaders: Record<string, string> = {};

                response.headers.forEach((value, key) => {
                    responseHeaders[key.toLowerCase()] = value;
                });

                const responseBody = await readLimitedBody(response);

                let parsedJson: unknown = null;

                try {
                    parsedJson = JSON.parse(responseBody);
                } catch {
                    parsedJson = null;
                }

                return {
                    statusCode: response.status,
                    responseTimeMs,
                    responseBody,
                    parsedJson,
                    responseHeaders,
                    errorMessage: null,
                };
            } finally {
                await dispatcher.close();
            }
        }
    } catch (error) {
        const responseTimeMs = Math.round(performance.now() - startTime);

        let errorMessage = "Request failed";

        if (error instanceof Error) {
            if (
                error.name === "TimeoutError" ||
                error.name === "AbortError" ||
                error.message === "Request timed out"
            ) {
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
