import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { gameIds } from "./circuitDuel";
import type { Reply } from "./circuitDuel";
const code = z.string().regex(/^C[A-F0-9]{8}$/);
const request = z.discriminatedUnion("op", [
  z.object({ op: z.literal("profile") }).strict(),
  z
    .object({
      op: z.literal("create"),
      game: z.enum(gameIds),
      pack: z.number().int().nonnegative().optional(),
    })
    .strict(),
  z.object({ op: z.literal("join"), code }).strict(),
  z.object({ op: z.literal("read"), code }).strict(),
  z.object({ op: z.literal("cancel"), code }).strict(),
  z
    .object({
      op: z.literal("answer"),
      code,
      turn: z.number().int().min(1).max(3),
      pick: z.union([
        z.string().max(200),
        z.array(z.number().int()).min(1).max(3),
        z
          .object({
            answer: z.string().min(1).max(100),
            darts: z.array(z.number().int()).min(1).max(3),
          })
          .strict(),
        z.null(),
      ]),
    })
    .strict(),
]);
export const circuitAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value: unknown) => request.parse(value))
  .handler(async ({ context, data }): Promise<Reply> => {
    const { supabaseAdmin } = await import(
      "@/integrations/supabase/client.server"
    );
    const { perform } = await import("./circuitStore.server");
    return perform(
      supabaseAdmin,
      z.string().uuid().parse(context.userId),
      data,
    );
  });
