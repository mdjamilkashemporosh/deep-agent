import { RedisSaver } from "@langchain/langgraph-checkpoint-redis";
import { env } from "../config/env.js";

/**
 * Durable checkpointer backed by Redis.
 * Requires Redis 8+ (or Redis Stack) for RedisJSON and RediSearch.
 */
export function createRedisCheckpointer(): Promise<RedisSaver> {
  return RedisSaver.fromUrl(env.REDIS_URL, {
    defaultTTL: env.CHECKPOINT_TTL_MINUTES,
    refreshOnRead: true,
  });
}
