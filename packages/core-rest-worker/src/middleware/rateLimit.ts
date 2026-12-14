import type { Context, Next } from "hono";
import type { ApiErrorResponse, RateLimitConfig } from "rest-worker-types";

function defaultKey(c: Context): string {
  // Key on the client IP set by Cloudflare's edge. Never key on the
  // Authorization header: it is attacker-controlled and unauthenticated at this
  // point, so rotating tokens would mint a fresh bucket per request.
  return c.req.header("CF-Connecting-IP") ?? "anonymous";
}

export function rateLimitMiddleware(config: RateLimitConfig) {
  return async (c: Context, next: Next) => {
    const key = config.key ? config.key(c.req.raw) : defaultKey(c);
    const { success } = await config.binding.limit({ key });
    if (!success) {
      const body: ApiErrorResponse = {
        error: { code: "RATE_LIMITED", message: "Rate limit exceeded" },
      };
      return c.json(body, 429);
    }
    await next();
  };
}
