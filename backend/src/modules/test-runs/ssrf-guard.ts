
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import ipaddr from "ipaddr.js";
import { Agent, buildConnector } from "undici";

export interface ValidatedTarget {
    url: URL;
    addresses: Array<{
        address: string;
        family: 4 | 6;
    }>;
}

function normalizeHostname(hostname: string): string {
    return hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "");
}


function isPublicIp(address: string): boolean {
    try {
        let parsed = ipaddr.parse(address);

        if (parsed.kind() === "ipv6") {
            const ipv6 = parsed as ipaddr.IPv6;

            if (ipv6.isIPv4MappedAddress()) {
                parsed = ipv6.toIPv4Address();
            }
        }

        return parsed.range() === "unicast";
    } catch {
        return false;
    }
}


export async function validateTargetUrl(
    rawUrl: string
): Promise<ValidatedTarget> {
    let url: URL;

    try {
        url = new URL(rawUrl);
    } catch {
        throw new Error("Invalid target URL");
    }

    if (url.protocol !== "http:" && url.protocol !== "https:") {
        throw new Error("Only HTTP and HTTPS URLs are allowed");
    }

    if (url.username || url.password) {
        throw new Error("URLs containing credentials are not allowed");
    }

    const hostname = normalizeHostname(url.hostname);

    if (
        !hostname ||
        hostname === "localhost" ||
        hostname.endsWith(".localhost") ||
        hostname.endsWith(".local") ||
        hostname.endsWith(".internal") ||
        hostname.endsWith(".home.arpa") ||
        (!hostname.includes(".") && !isIP(hostname))
    ) {
        throw new Error("Local or internal hostnames are not allowed");
    }

    if (isIP(hostname)) {
        if (!isPublicIp(hostname)) {
            throw new Error("Private or reserved IP addresses are not allowed");
        }

        return {
            url,
            addresses: [{
                address: hostname,
                family: isIP(hostname) as 4 | 6,
            }],
        };
    }

    let addresses: Array<{ address: string; family: number }>;

    try {
        addresses = await lookup(hostname, {
            all: true,
            verbatim: true,
        });
    } catch {
        throw new Error("Could not resolve target hostname");
    }

    if (addresses.length === 0) {
        throw new Error("Target hostname has no IP addresses");
    }

    for (const result of addresses) {
        if (!isPublicIp(result.address)) {
            throw new Error(
                "Target hostname resolves to a private or reserved IP address"
            );
        }
    }

    return {
        url,
        addresses: addresses.map((result) => ({
            address: result.address,
            family: result.family as 4 | 6,
        })),
    };
}

export function createPinnedDispatcher(target: ValidatedTarget): Agent {
    const hostname = normalizeHostname(target.url.hostname);

    const address =
        target.addresses.find((item) => item.family === 4) ??
        target.addresses[0];

    if (!address) {
        throw new Error("No validated IP address available");
    }

    const connector = buildConnector({ allowH2: false });

    return new Agent({
        connect(options, callback) {
            const pinnedOptions = {
                ...options,
                hostname: address.address,
                servername: isIP(hostname) ? options.servername : hostname,
            };

            return connector(pinnedOptions, callback);
        },
    });
}
