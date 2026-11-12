import { z } from "zod";

export const addMemberSchema = z.object({
    email: z.string().email(),
});

export const updateMemberRoleSchema = z.object({
    role: z.enum(["MEMBER", "OWNER"]),
});

export type AddMemberInput = z.infer<typeof addMemberSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;