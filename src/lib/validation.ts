import { z } from "zod";
import { isValidPriceAmount } from "@/lib/money";

export const adPriceSchema = z.object({
  price: z.number({ error: "Enter a valid amount" }).refine(isValidPriceAmount, "Enter an amount of 0 or more, with up to 2 decimal places"),
  priceMode: z.enum(["charge", "pay"], { error: "Choose My price or I pay for pick-up" }).default("charge"),
}).refine(data => data.priceMode !== "pay" || data.price > 0, {
  message: "Enter an amount greater than 0 to pay for pick-up",
  path: ["price"],
});

export const signupSchema = z
  .object({
    email: z.string().trim().toLowerCase().email("Enter a valid email address"),
    password: z.string().min(8, "Password must be at least 8 characters"),
    repeatPassword: z.string(),
  })
  .refine((data) => data.password === data.repeatPassword, {
    message: "Passwords do not match",
    path: ["repeatPassword"],
  });

export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
});

export const pickupSignupSchema = forgotPasswordSchema.extend({
  email: forgotPasswordSchema.shape.email.max(254),
  adId: z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/),
  slot: z.string().min(1).max(64),
});

const newPassword = z.string().min(8, "Password must be at least 8 characters");

export const resetPasswordSchema = z
  .object({ token: z.string().min(1), password: newPassword, repeatPassword: z.string() })
  .refine((d) => d.password === d.repeatPassword, { message: "Passwords do not match", path: ["repeatPassword"] });

export const changePasswordSchema = z
  .object({ currentPassword: z.string().optional(), password: newPassword, repeatPassword: z.string() })
  .refine((d) => d.password === d.repeatPassword, { message: "Passwords do not match", path: ["repeatPassword"] });

export type LoginInput = z.infer<typeof loginSchema>;
