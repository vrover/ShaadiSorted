import { z } from "zod";

export const emailSchema = z.string().trim().min(1, "Enter your email address.").max(254)
  .pipe(z.email("Enter a valid email address."));
const email = emailSchema;
const password = z.string().min(12, "Use at least 12 characters.").max(128, "Use no more than 128 characters.");

export const registerSchema = z.strictObject({
  displayName: z.string().trim().min(1, "Enter your name.").max(120, "Use no more than 120 characters."),
  email,
  password,
});
export const loginSchema = z.strictObject({ email, password });
export const forgotPasswordSchema = z.strictObject({ email });
// Malformed/expired/revoked tokens share RESET_LINK_INVALID in the service.
export const resetPasswordSchema = z.strictObject({ token: z.string().max(128), newPassword: password });
export const resetPasswordFormSchema = resetPasswordSchema.extend({ confirmPassword: password })
  .refine((value) => value.newPassword === value.confirmPassword, {
    path: ["confirmPassword"], message: "Your passwords don’t match.",
  });
export const emptyBodySchema = z.strictObject({});
export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type UserDTO = { id: string; displayName: string; email: string };
export type SessionDTO = { authenticated: boolean; user: UserDTO | null; expiresAt: string | null };
