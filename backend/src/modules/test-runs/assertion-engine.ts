import type { ExecutionResult } from "./http-executor.js";

export interface AssertionRule {
    type?: string;
    operator?: string;
    expected?: unknown;
    thresholdMs?: number;
    field?: string;
    header?: string;
    [key: string]: unknown;
}

export interface AssertionResult {
    type: string;
    operator: string;
    expected?: unknown;
    actual?: unknown;
    passed: boolean;
    message?: string;
}

export interface AssertionEvaluation {
    allPassed: boolean;
    results: AssertionResult[];
}

/**
 * Safely extracts a nested property using dot-notation or array indexing.
 * e.g. "data.user.email" or "items[0].id" or "users.0.name"
 */
export function getNestedValue(obj: unknown, path: string): unknown {
    if (obj === null || obj === undefined || typeof obj !== "object") {
        return undefined;
    }

    // Normalize array brackets: "items[0].name" -> "items.0.name"
    const normalizedPath = path.replace(/\[(\w+)\]/g, ".$1");
    const parts = normalizedPath.split(".").filter(Boolean);

    let current: any = obj;
    for (const part of parts) {
        if (current === null || current === undefined) {
            return undefined;
        }
        current = current[part];
    }

    return current;
}

export function evaluateAssertions(
    assertions: unknown[],
    execution: ExecutionResult
): AssertionEvaluation {
    // If request failed entirely (network error/timeout), fail all assertions
    if (execution.statusCode === null) {
        const results: AssertionResult[] = assertions.map((rawRule) => {
            const rule = (rawRule ?? {}) as AssertionRule;
            return {
                type: String(rule.type ?? "unknown"),
                operator: String(rule.operator ?? "equals"),
                expected: rule.expected ?? rule.thresholdMs,
                actual: null,
                passed: false,
                message: execution.errorMessage ?? "Request failed before response",
            };
        });

        return {
            allPassed: false,
            results,
        };
    }

    const results: AssertionResult[] = [];
    let allPassed = true;

    for (const rawRule of assertions) {
        if (!rawRule || typeof rawRule !== "object") continue;
        const rule = rawRule as AssertionRule;
        const type = String(rule.type ?? "unknown");
        const operator = String(rule.operator ?? "equals");

        let passed = false;
        let actual: unknown = undefined;
        let expected: unknown = rule.expected ?? rule.thresholdMs;
        let message: string | undefined = undefined;

        switch (type) {
            case "status_code": {
                actual = execution.statusCode;
                const exp = Number(expected);

                if (operator === "equals") {
                    passed = actual === exp;
                } else if (operator === "not_equals") {
                    passed = actual !== exp;
                } else if (operator === "in") {
                    const list = Array.isArray(expected)
                        ? expected.map(Number)
                        : [exp];
                    passed = list.includes(Number(actual));
                } else if (operator === "less_than") {
                    passed = Number(actual) < exp;
                } else if (operator === "greater_than") {
                    passed = Number(actual) > exp;
                } else {
                    message = `Unsupported operator '${operator}' for status_code`;
                }
                break;
            }

            case "latency": {
                actual = execution.responseTimeMs;
                const threshold = Number(rule.thresholdMs ?? expected ?? 0);
                expected = threshold;

                if (operator === "less_than") {
                    passed = Number(actual) < threshold;
                } else if (operator === "greater_than") {
                    passed = Number(actual) > threshold;
                } else if (operator === "equals") {
                    passed = actual === threshold;
                } else {
                    message = `Unsupported operator '${operator}' for latency`;
                }
                break;
            }

            case "body_field": {
                const fieldPath = String(rule.field ?? "");
                actual = getNestedValue(execution.parsedJson, fieldPath);

                if (operator === "exists") {
                    passed = actual !== undefined && actual !== null;
                } else if (operator === "does_not_exist") {
                    passed = actual === undefined || actual === null;
                } else if (operator === "equals") {
                    passed =
                        typeof actual === "object" || typeof expected === "object"
                            ? JSON.stringify(actual) === JSON.stringify(expected)
                            : actual == expected;
                } else if (operator === "not_equals") {
                    passed =
                        typeof actual === "object" || typeof expected === "object"
                            ? JSON.stringify(actual) !== JSON.stringify(expected)
                            : actual != expected;
                } else if (operator === "contains") {
                    if (Array.isArray(actual)) {
                        passed = actual.some(
                            (item) =>
                                JSON.stringify(item) === JSON.stringify(expected) ||
                                item == expected
                        );
                    } else if (typeof actual === "string") {
                        passed = actual.includes(String(expected ?? ""));
                    } else {
                        passed = false;
                    }
                } else {
                    message = `Unsupported operator '${operator}' for body_field`;
                }
                break;
            }

            case "header": {
                const headerName = String(rule.header ?? "").toLowerCase();
                actual = execution.responseHeaders[headerName];

                if (operator === "exists") {
                    passed = actual !== undefined;
                } else if (operator === "does_not_exist") {
                    passed = actual === undefined;
                } else if (operator === "equals") {
                    passed =
                        String(actual ?? "").toLowerCase() ===
                        String(expected ?? "").toLowerCase();
                } else if (operator === "contains") {
                    passed = String(actual ?? "")
                        .toLowerCase()
                        .includes(String(expected ?? "").toLowerCase());
                } else {
                    message = `Unsupported operator '${operator}' for header`;
                }
                break;
            }

            default:
                message = `Unknown assertion type '${type}'`;
                passed = false;
        }

        if (!passed) {
            allPassed = false;
        }

        results.push({
            type,
            operator,
            expected,
            actual,
            passed,
            ...(message ? { message } : {}),
        });
    }

    return {
        allPassed: results.length === 0 ? true : allPassed,
        results,
    };
}
