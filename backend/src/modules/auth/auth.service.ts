import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { eq } from "drizzle-orm";
import { db } from "../../config/database.js";
import { users } from "../../db/schema/index.js";
import { env } from "../../config/env.js";
import { ConflictError, UnauthorizedError } from "../../lib/errors.js";
import type { RegisterInput, LoginInput } from "./auth.schema.js";

// Shape of data we embed in the JWT
export interface JwtPayload {
    sub: string;  // user id
    email: string;
}

// What we return to callers — never includes passwordHash
interface AuthResult {
    token: string;
    user: {
        id: string;
        name: string;
        email: string;
        createdAt: Date;
    };
}

export async function registerUser(input: RegisterInput): Promise<AuthResult> {
    // Check for existing email
    const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, input.email))
        .limit(1);

    if (existing.length > 0) {
        throw new ConflictError("An account with this email already exists");
    }

    const passwordHash = await bcrypt.hash(input.password, 12);

    const [user] = await db
        .insert(users)
        .values({
            name: input.name,
            email: input.email,
            passwordHash,
        })
        .returning({
            id: users.id,
            name: users.name,
            email: users.email,
            createdAt: users.createdAt,
        });

    const token = signToken({ sub: user.id, email: user.email });

    return { token, user };
}

export async function loginUser(input: LoginInput): Promise<AuthResult> {
    const [user] = await db
        .select()
        .from(users)
        .where(eq(users.email, input.email))
        .limit(1);

    // Timing-safe: always run bcrypt even if user not found
    const dummyHash =
        "$2b$12$invalidhashfortimingnnnnnnnnnnnnnnnnnnnnnnnnnnn";
    const passwordMatch = await bcrypt.compare(
        input.password,
        user?.passwordHash ?? dummyHash,
    );

    if (!user || !passwordMatch) {
        throw new UnauthorizedError("Invalid email or password");
    }

    const token = signToken({ sub: user.id, email: user.email });

    return {
        token,
        user: {
            id: user.id,
            name: user.name,
            email: user.email,
            createdAt: user.createdAt,
        },
    };
}

export async function getCurrentUser(userId: string) {
    const [user] = await db
        .select({
            id: users.id,
            name: users.name,
            email: users.email,
            createdAt: users.createdAt,
            updatedAt: users.updatedAt,
        })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);

    return user ?? null;
}

function signToken(payload: JwtPayload): string {
    return jwt.sign(payload, env.JWT_SECRET, {
        expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions["expiresIn"],
    });
}