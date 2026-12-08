// Rate limiting utility for authentication endpoints
// Supports different contexts (signup, login) with independent budgets

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

interface RateLimitConfig {
  maxAttempts: number;
  durationMs: number;
}

const RATE_LIMIT_CONFIGS: Record<string, RateLimitConfig> = {
  signup: {
    maxAttempts: 10, // failed signups per IP before a 15-minute pause
    durationMs: 15 * 60 * 1000, // 15 minutes
  },
  login: {
    maxAttempts: 8, // failed logins per IP+email
    durationMs: 15 * 60 * 1000, // 15 minutes
  },
  feedback: {
    maxAttempts: 10, // feedback submissions per IP per window
    durationMs: 15 * 60 * 1000,
  },
  admin: {
    maxAttempts: 5,
    durationMs: 15 * 60 * 1000, // 15 minutes
  },
};

// In-memory storage: Map<context:ip[:email], RateLimitEntry>
const attempts = new Map<string, RateLimitEntry>();

function getRateLimitKey(context: string, ip: string, email?: string): string {
  return email ? `${context}:${ip}:${email}` : `${context}:${ip}`;
}

export function checkRateLimit(
  context: 'signup' | 'login' | 'admin' | 'feedback',
  ip: string,
  email?: string
): { allowed: boolean; remainingAttempts?: number; retryAfterMs?: number } {
  const config = RATE_LIMIT_CONFIGS[context];
  const key = getRateLimitKey(context, ip, email);
  const now = Date.now();
  const entry = attempts.get(key);

  // Clean up expired entries
  if (entry && now > entry.resetAt) {
    attempts.delete(key);
    return { allowed: true, remainingAttempts: config.maxAttempts };
  }

  if (!entry) {
    return { allowed: true, remainingAttempts: config.maxAttempts };
  }

  if (entry.count >= config.maxAttempts) {
    return {
      allowed: false,
      retryAfterMs: entry.resetAt - now,
    };
  }

  return {
    allowed: true,
    remainingAttempts: config.maxAttempts - entry.count,
  };
}

export function recordFailedAttempt(
  context: 'signup' | 'login' | 'admin' | 'feedback',
  ip: string,
  email?: string
): void {
  const config = RATE_LIMIT_CONFIGS[context];
  const key = getRateLimitKey(context, ip, email);
  const now = Date.now();
  const entry = attempts.get(key);

  if (!entry || now > entry.resetAt) {
    attempts.set(key, {
      count: 1,
      resetAt: now + config.durationMs,
    });
  } else {
    entry.count++;
  }
}

export function clearAttempts(
  context: 'signup' | 'login' | 'admin' | 'feedback',
  ip: string,
  email?: string
): void {
  const key = getRateLimitKey(context, ip, email);
  attempts.delete(key);
}

