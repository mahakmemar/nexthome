import { z } from "zod";

// Client-safe rules for messages between a poster and the buyer who booked their ad.

export const MAX_MESSAGE_LENGTH = 1000;

export const messageSchema = z.object({
  body: z
    .string()
    .trim()
    .min(1, "Write a message first")
    .max(MAX_MESSAGE_LENGTH, `Keep it under ${MAX_MESSAGE_LENGTH} characters`),
});

export type ThreadMessage = {
  id: string;
  body: string;
  /** True when the person looking at the thread wrote it. */
  mine: boolean;
  senderName: string;
  /** Already formatted on the server, e.g. "Sat 5 Dec, 14:05". */
  sentAt: string;
};
