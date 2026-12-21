import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  DEEPSEEK_API_KEY: z.string().min(1),
  TAVILY_API_KEY: z.string().min(1),
  REDIS_URL: z.string().default("redis://localhost:6379"),
  CHECKPOINT_TTL_MINUTES: z.coerce.number().int().positive().default(1440),
  ORCHESTRATOR_MODEL: z.string().default("deepseek-v4-pro"),
  RESEARCHER_MODEL: z.string().default("deepseek-flash"),

  // HTTP API
  PORT: z.coerce.number().int().positive().default(3000),
  /** If set, every /api request must send it in the `x-api-key` header. */
  API_KEY: z.string().min(16).optional(),
  /** Comma-separated allowed browser origins. Empty = no CORS headers. */
  CORS_ORIGINS: z.string().default(""),
  /** Each analysis fans out many paid LLM + search calls, so cap parallel runs. */
  MAX_CONCURRENT_ANALYSES: z.coerce.number().int().positive().default(3),
});

export type Env = z.infer<typeof envSchema>;

function loadEnv(): Env {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(
      `Invalid environment configuration:\n${problems}\nSee .env.example`,
    );
  }
  return parsed.data;
}

export const env = loadEnv();
