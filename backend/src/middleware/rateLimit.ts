import type { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/errors.js";

/**
 * In-memory fixed-window authentication rate-limiter baseline.
 *
 * Deployment caveat (Vercel Serverless Functions):
 *   Each warm serverless instance maintains its own bounded Map, so limits are
 *   best-effort per instance rather than globally synchronized across concurrent
 *   lambdas or across cold starts. No Redis/KV service is provisioned in the
 *   current environment. For commercial multi-tenant production, swap this store
 *   for a shared distributed backend (e.g. Upstash Redis / Vercel KV).
 */

interface BucketEntry {
  count: number;
  resetAt: number;
}

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_BUCKETS = 10_000;

const LOGIN_IP_MAX_REQUESTS = 80; // Shared-NAT-friendly ceiling (coaching center Wi-Fi)
const LOGIN_IP_EMAIL_MAX_FAILURES = 5; // Tight single-source credential brute-force limit
const LOGIN_EMAIL_MAX_FAILURES = 15; // Distributed credential-stuffing dampening per instance

const CHANGE_PW_USER_MAX_REQUESTS = 10;
const CHANGE_PW_USER_MAX_FAILURES = 5;
const CHANGE_PW_IP_MAX_REQUESTS = 40;

const RATE_LIMITED_MESSAGE =
  "Too many authentication attempts. Please try again later.";

const stores = {
  loginIp: new Map<string, BucketEntry>(),
  loginIpEmailFailures: new Map<string, BucketEntry>(),
  loginEmailFailures: new Map<string, BucketEntry>(),
  changePwIp: new Map<string, BucketEntry>(),
  changePwUser: new Map<string, BucketEntry>(),
  changePwUserFailures: new Map<string, BucketEntry>(),
};

export function clearRateLimitBuckets() {
  for (const store of Object.values(stores)) {
    store.clear();
  }
}

function normalizeIp(raw: string): string {
  const trimmed = raw.trim();
  return trimmed.startsWith("::ffff:") ? trimmed.slice(7) : trimmed;
}

/**
 * Extracts client IP safely under Vercel's reverse proxy (or local/supertest).
 * On Vercel, `x-vercel-forwarded-for` is injected/overwritten at the edge;
 * otherwise Express `req.ip` (with `trust proxy` = 1) resolves the client IP.
 */
export function extractClientIp(req: Request): string {
  const vercelHeader = req.headers["x-vercel-forwarded-for"];
  if (typeof vercelHeader === "string" && vercelHeader.trim()) {
    const first = vercelHeader.split(",")[0];
    if (first && first.trim()) {
      return normalizeIp(first);
    }
  } else if (Array.isArray(vercelHeader) && vercelHeader[0]?.trim()) {
    return normalizeIp(vercelHeader[0].split(",")[0] ?? "unknown");
  }

  if (req.ip) {
    return normalizeIp(req.ip);
  }

  return normalizeIp(req.socket?.remoteAddress || "unknown");
}

function pruneStore(store: Map<string, BucketEntry>, now: number) {
  for (const [key, entry] of store.entries()) {
    if (entry.resetAt <= now) {
      store.delete(key);
    }
  }
  while (store.size >= MAX_BUCKETS) {
    const oldestKey = store.keys().next().value;
    if (oldestKey === undefined) break;
    store.delete(oldestKey);
  }
}

function getActiveEntry(
  store: Map<string, BucketEntry>,
  key: string,
  now: number
): BucketEntry | null {
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.resetAt <= now) {
    store.delete(key);
    return null;
  }
  return entry;
}

function incrementEntry(
  store: Map<string, BucketEntry>,
  key: string,
  windowMs: number,
  now: number
): BucketEntry {
  const current = getActiveEntry(store, key, now);
  if (current) {
    current.count += 1;
    return current;
  }
  if (store.size >= MAX_BUCKETS) {
    pruneStore(store, now);
  }
  const created: BucketEntry = { count: 1, resetAt: now + windowMs };
  store.set(key, created);
  return created;
}

function setRateLimitHeaders(
  res: Response,
  limit: number,
  remaining: number,
  resetAt: number,
  now: number
) {
  const resetSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
  res.setHeader("RateLimit-Limit", String(limit));
  res.setHeader("RateLimit-Remaining", String(Math.max(0, remaining)));
  res.setHeader("RateLimit-Reset", String(resetSeconds));
}

function rejectRateLimited(
  res: Response,
  next: NextFunction,
  limit: number,
  resetAt: number,
  now: number
) {
  const retryAfter = Math.max(1, Math.ceil((resetAt - now) / 1000));
  setRateLimitHeaders(res, limit, 0, resetAt, now);
  res.setHeader("Retry-After", String(retryAfter));
  return next(new AppError(429, "RATE_LIMITED", RATE_LIMITED_MESSAGE));
}

/**
 * Dual IP + normalized-account rate limiter for `POST /api/v1/auth/login`.
 * Never discloses whether the target email exists.
 */
export function loginRateLimiter(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const now = Date.now();
  const ip = extractClientIp(req);
  const rawEmail =
    req.body && typeof req.body === "object" && typeof req.body.email === "string"
      ? req.body.email.trim().toLowerCase()
      : "";
  const ipEmailKey = rawEmail ? `${ip}::${rawEmail}` : null;

  // Check active failure lockouts before allowing DB/bcrypt work
  if (ipEmailKey) {
    const pairEntry = getActiveEntry(stores.loginIpEmailFailures, ipEmailKey, now);
    if (pairEntry && pairEntry.count >= LOGIN_IP_EMAIL_MAX_FAILURES) {
      return rejectRateLimited(
        res,
        next,
        LOGIN_IP_EMAIL_MAX_FAILURES,
        pairEntry.resetAt,
        now
      );
    }
  }

  if (rawEmail) {
    const emailEntry = getActiveEntry(stores.loginEmailFailures, rawEmail, now);
    if (emailEntry && emailEntry.count >= LOGIN_EMAIL_MAX_FAILURES) {
      return rejectRateLimited(
        res,
        next,
        LOGIN_EMAIL_MAX_FAILURES,
        emailEntry.resetAt,
        now
      );
    }
  }

  // Broad IP request ceiling (shared-NAT safe for institutional logins)
  const ipEntry = incrementEntry(stores.loginIp, ip, WINDOW_MS, now);
  if (ipEntry.count > LOGIN_IP_MAX_REQUESTS) {
    return rejectRateLimited(
      res,
      next,
      LOGIN_IP_MAX_REQUESTS,
      ipEntry.resetAt,
      now
    );
  }

  const pairFailuresNow = ipEmailKey
    ? (getActiveEntry(stores.loginIpEmailFailures, ipEmailKey, now)?.count ?? 0)
    : 0;
  if (ipEmailKey) {
    setRateLimitHeaders(
      res,
      LOGIN_IP_EMAIL_MAX_FAILURES,
      LOGIN_IP_EMAIL_MAX_FAILURES - pairFailuresNow,
      getActiveEntry(stores.loginIpEmailFailures, ipEmailKey, now)?.resetAt ??
        now + WINDOW_MS,
      now
    );
  } else {
    setRateLimitHeaders(
      res,
      LOGIN_IP_MAX_REQUESTS,
      LOGIN_IP_MAX_REQUESTS - ipEntry.count,
      ipEntry.resetAt,
      now
    );
  }

  res.on("finish", () => {
    const finishNow = Date.now();
    if (res.statusCode >= 200 && res.statusCode < 300) {
      if (ipEmailKey) {
        stores.loginIpEmailFailures.delete(ipEmailKey);
      }
      return;
    }

    if (res.statusCode === 401 || res.statusCode === 403) {
      if (ipEmailKey) {
        incrementEntry(stores.loginIpEmailFailures, ipEmailKey, WINDOW_MS, finishNow);
      }
      if (rawEmail) {
        incrementEntry(stores.loginEmailFailures, rawEmail, WINDOW_MS, finishNow);
      }
    }
  });

  return next();
}

/**
 * Authenticated user + IP rate limiter for `POST /api/v1/auth/change-password`.
 */
export function changePasswordRateLimiter(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const now = Date.now();
  const ip = extractClientIp(req);
  const userKey = req.auth?.userId || ip;

  const userFailEntry = getActiveEntry(stores.changePwUserFailures, userKey, now);
  if (userFailEntry && userFailEntry.count >= CHANGE_PW_USER_MAX_FAILURES) {
    return rejectRateLimited(
      res,
      next,
      CHANGE_PW_USER_MAX_FAILURES,
      userFailEntry.resetAt,
      now
    );
  }

  const ipEntry = incrementEntry(stores.changePwIp, ip, WINDOW_MS, now);
  if (ipEntry.count > CHANGE_PW_IP_MAX_REQUESTS) {
    return rejectRateLimited(
      res,
      next,
      CHANGE_PW_IP_MAX_REQUESTS,
      ipEntry.resetAt,
      now
    );
  }

  const userReqEntry = incrementEntry(stores.changePwUser, userKey, WINDOW_MS, now);
  if (userReqEntry.count > CHANGE_PW_USER_MAX_REQUESTS) {
    return rejectRateLimited(
      res,
      next,
      CHANGE_PW_USER_MAX_REQUESTS,
      userReqEntry.resetAt,
      now
    );
  }

  setRateLimitHeaders(
    res,
    CHANGE_PW_USER_MAX_REQUESTS,
    CHANGE_PW_USER_MAX_REQUESTS - userReqEntry.count,
    userReqEntry.resetAt,
    now
  );

  res.on("finish", () => {
    const finishNow = Date.now();
    if (res.statusCode >= 200 && res.statusCode < 300) {
      stores.changePwUserFailures.delete(userKey);
      return;
    }
    if (res.statusCode === 400 || res.statusCode === 401 || res.statusCode === 403) {
      incrementEntry(stores.changePwUserFailures, userKey, WINDOW_MS, finishNow);
    }
  });

  return next();
}
