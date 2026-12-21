import { createClient } from "redis";
import { env } from "../config/env.js";

export type RedisClient = ReturnType<typeof createClient>;

export async function createRedisClient(): Promise<RedisClient> {
  const client = createClient({ url: env.REDIS_URL });
  client.on("error", (err) => console.error("[redis]", err.message));
  await client.connect();
  return client;
}
