export interface TypeMismatch {
    field: string;
    expected: string;
    actual: string;
}

export interface ContractDiff {
    status: "matched" | "drift_detected";
    missingFields: string[];
    typeMismatches: TypeMismatch[];
    unexpectedFields: string[];
    message?: string;
}

function getType(value: unknown): string {
    if (value === null) return "null";
    if (Array.isArray(value)) return "array";
    return typeof value;
}

export function validateContract(
    contract: unknown,
    actualJson: unknown
): ContractDiff | null {
    if (!contract || typeof contract !== "object" || Object.keys(contract).length === 0) {
        return null;
    }

    const missingFields: string[] = [];
    const typeMismatches: TypeMismatch[] = [];
    const unexpectedFields: string[] = [];

    if (actualJson === null || actualJson === undefined || typeof actualJson !== "object") {
        return {
            status: "drift_detected",
            missingFields: ["<root>"],
            typeMismatches: [
                {
                    field: "<root>",
                    expected: "object",
                    actual: getType(actualJson),
                },
            ],
            unexpectedFields: [],
            message: "Response body is not a valid JSON object or array",
        };
    }

    const contractObj = contract as Record<string, any>;

    // Case 1: Standard JSON Schema format with "properties" and/or "required"
    if (contractObj.properties || contractObj.required || contractObj.type) {
        const expectedType = contractObj.type;
        const actualType = getType(actualJson);

        if (expectedType && expectedType !== actualType) {
            typeMismatches.push({
                field: "<root>",
                expected: expectedType,
                actual: actualType,
            });
        }

        // Check required fields
        if (Array.isArray(contractObj.required)) {
            for (const reqField of contractObj.required) {
                if ((actualJson as any)[reqField] === undefined) {
                    missingFields.push(reqField);
                }
            }
        }

        // Check properties and their types
        if (contractObj.properties && typeof contractObj.properties === "object") {
            for (const [propName, propDef] of Object.entries(contractObj.properties)) {
                const actualVal = (actualJson as any)[propName];
                if (actualVal !== undefined) {
                    const expectedPropType = (propDef as any)?.type;
                    if (expectedPropType) {
                        const actualPropType = getType(actualVal);
                        if (actualPropType !== expectedPropType) {
                            typeMismatches.push({
                                field: propName,
                                expected: expectedPropType,
                                actual: actualPropType,
                            });
                        }
                    }
                }
            }
        }
    } else {
        // Case 2: Example JSON Template format: { name: "string", amount: 100 }
        for (const [key, expectedVal] of Object.entries(contractObj)) {
            const actualVal = (actualJson as any)[key];
            if (actualVal === undefined) {
                missingFields.push(key);
            } else {
                const expectedType = getType(expectedVal);
                const actualType = getType(actualVal);
                if (expectedType !== "null" && expectedType !== actualType) {
                    typeMismatches.push({
                        field: key,
                        expected: expectedType,
                        actual: actualType,
                    });
                }
            }
        }
    }

    const hasDrift =
        missingFields.length > 0 ||
        typeMismatches.length > 0 ||
        unexpectedFields.length > 0;

    return {
        status: hasDrift ? "drift_detected" : "matched",
        missingFields,
        typeMismatches,
        unexpectedFields,
    };
}
