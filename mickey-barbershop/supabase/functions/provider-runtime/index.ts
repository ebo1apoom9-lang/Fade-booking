import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

type ProviderCredentials = Record<string, string>;
type AdapterResult = { ok: boolean; errorCode?: string; requestId?: string };
type ProviderAdapter = {
  key: string;
  version: string;
  testConnection(input: {
    credentials: ProviderCredentials;
    merchantId: string | null;
    environment: string;
    signal: AbortSignal;
  }): Promise<AdapterResult>;
};

function safeProviderError(status: number): string {
  if (status === 401) return "INVALID_API_CREDENTIALS";
  if (status === 403) return "ACCOUNT_OR_PERMISSION_NOT_ENABLED";
  if (status === 404) return "API_ENDPOINT_NOT_AVAILABLE";
  if (status === 429) return "PROVIDER_RATE_LIMITED";
  if (status >= 500) return "PROVIDER_TEMPORARILY_UNAVAILABLE";
  return "PROVIDER_REQUEST_REJECTED";
}

const opnAdapter: ProviderAdapter = {
  key: "opn",
  version: "1.0.0",
  async testConnection({ credentials, environment, signal }) {
    if (environment !== "sandbox") {
      return { ok: false, errorCode: "LIVE_MODE_NOT_AVAILABLE" };
    }

    const publicKey = credentials.public_key?.trim() ?? "";
    const secretKey = credentials.secret_key?.trim() ?? "";

    // This adapter is intentionally sandbox-only. Live credentials are
    // rejected before any request can reach Opn.
    if (!/^pkey_test_[A-Za-z0-9]+$/.test(publicKey) ||
        !/^skey_test_[A-Za-z0-9]+$/.test(secretKey)) {
      return { ok: false, errorCode: "SANDBOX_KEYS_REQUIRED" };
    }

    const authorization = "Basic " + btoa(secretKey + ":");
    const response = await fetch("https://api.omise.co/account", {
      method: "GET",
      headers: {
        Authorization: authorization,
        Accept: "application/json",
        "User-Agent": "FADE-Booking-ProviderAdapter/1.0",
      },
      signal,
    });

    if (!response.ok) {
      return { ok: false, errorCode: safeProviderError(response.status) };
    }

    const account = await response.json().catch(() => null);
    if (!account || account.object !== "account" || account.livemode !== false) {
      return { ok: false, errorCode: "SANDBOX_ACCOUNT_VALIDATION_FAILED" };
    }

    return { ok: true, requestId: typeof account.id === "string" ? account.id : undefined };
  },
};

// Only adapters with implemented authentication and mode guards are registered.
// Opn currently supports Sandbox connection testing only, not charges or webhooks.
const adapters: Record<string, ProviderAdapter> = {
  opn: opnAdapter,
};

const allowedOrigins = new Set([
  "https://midn1ce-barber.vercel.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  ...(Deno.env.get("FADE_ALLOWED_ORIGINS") ?? "").split(",").map((value) => value.trim()).filter(Boolean),
]);

function defaultKey(primaryName: string, legacyName: string): string | null {
  const raw = Deno.env.get(primaryName);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.default === "string" && parsed.default.length > 0) return parsed.default;
    } catch {
      // Fall back to the legacy environment variable during key migration.
    }
  }
  return Deno.env.get(legacyName) ?? null;
}

function response(status: number, body: Record<string, unknown>, origin: string | null) {
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  });
  if (origin && allowedOrigins.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Headers", "authorization, x-client-info, apikey, content-type");
    headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("Origin");
  if (origin && !allowedOrigins.has(origin)) {
    return response(403, { error: "ORIGIN_NOT_ALLOWED" }, null);
  }
  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: {
        "Access-Control-Allow-Origin": origin ?? "",
        "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Vary": "Origin",
      },
    });
  }
  if (req.method !== "POST") return response(405, { error: "METHOD_NOT_ALLOWED" }, origin);

  try {
    const authorization = req.headers.get("Authorization") ?? "";
    const token = authorization.replace(/^Bearer\s+/i, "");
    if (!token || token === authorization) return response(401, { error: "UNAUTHORIZED" }, origin);

    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = defaultKey("SUPABASE_PUBLISHABLE_KEYS", "SUPABASE_ANON_KEY");
    const serviceKey = defaultKey("SUPABASE_SECRET_KEYS", "SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) {
      return response(503, { error: "RUNTIME_NOT_CONFIGURED" }, origin);
    }

    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: "Bearer " + token } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: userData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !userData.user) return response(401, { error: "UNAUTHORIZED" }, origin);

    const body = await req.json().catch(() => null);
    if (!body || body.action !== "test_connection" ||
        typeof body.provider_id !== "string" ||
        !/^[a-z0-9_-]{2,40}$/.test(body.provider_id)) {
      return response(400, { error: "INVALID_REQUEST" }, origin);
    }

    const environment = typeof body.environment === "string"
      ? body.environment
      : (body.provider_id === "opn" ? "sandbox" : "default");
    if (!["default", "sandbox", "live"].includes(environment) ||
        (body.provider_id === "opn" && environment !== "sandbox") ||
        (body.provider_id !== "opn" && environment !== "default")) {
      return response(409, { error: "ENVIRONMENT_NOT_AVAILABLE" }, origin);
    }

    const { data: providers, error: providersError } =
      await userClient.rpc("get_owner_payment_providers");
    if (providersError) return response(403, { error: "OWNER_OR_TENANT_ACCESS_REQUIRED" }, origin);

    const provider = (providers ?? []).find((item: Record<string, unknown>) =>
      item.provider_id === body.provider_id
    );
    if (!provider) return response(404, { error: "PROVIDER_NOT_AVAILABLE" }, origin);
    if (provider.has_credentials !== true) {
      return response(409, { error: "CREDENTIALS_NOT_CONFIGURED" }, origin);
    }

    const adapter = adapters[body.provider_id];
    if (!provider.adapter_ready || !adapter) {
      return response(501, {
        error: "ADAPTER_NOT_IMPLEMENTED",
        provider_id: body.provider_id,
        environment,
        connection_state: "configured",
        message: "Credentials are saved securely, but this provider has no tested adapter yet.",
      }, origin);
    }

    // Supabase secret API keys are not JWTs. Send the key in apikey only;
    // do not let supabase-js attach it as Authorization: Bearer.
    const serviceFetch: typeof fetch = (input, init = {}) => {
      const headers = new Headers(input instanceof Request ? input.headers : undefined);
      if (init.headers) new Headers(init.headers).forEach((value, key) => headers.set(key, value));
      headers.delete("Authorization");
      headers.set("apikey", serviceKey);
      return fetch(input, { ...init, headers });
    };
    const admin = createClient(url, serviceKey, {
      global: { fetch: serviceFetch },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { error: rateLimitError } = await admin.rpc("consume_provider_test_slot", {
      p_actor_id: userData.user.id,
      p_provider_id: body.provider_id,
      p_environment: environment,
    });
    if (rateLimitError) {
      const limited = rateLimitError.message?.toLowerCase().includes("rate limit");
      return response(limited ? 429 : 403, {
        error: limited ? "TEST_RATE_LIMITED" : "TEST_NOT_ALLOWED",
      }, origin);
    }

    // Secret retrieval is server-to-server only and happens only after
    // JWT, Owner/Tenant, saved-credential, adapter and rate-limit checks.
    const { data: runtime, error: runtimeError } = await admin.rpc(
      "get_provider_runtime_credentials",
      {
        p_actor_id: userData.user.id,
        p_provider_id: body.provider_id,
        p_environment: environment,
      },
    );
    if (runtimeError || !runtime?.credentials || typeof runtime.credentials !== "object") {
      return response(503, { error: "CREDENTIAL_RUNTIME_UNAVAILABLE" }, origin);
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    let result: AdapterResult;
    try {
      result = await adapter.testConnection({
        credentials: runtime.credentials as ProviderCredentials,
        merchantId: runtime.merchant_id ?? null,
        environment,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }

    const testedAt = new Date().toISOString();
    const state = result.ok ? "connected" : "error";
    const safeErrorCode = result.ok ? null : (result.errorCode ?? "PROVIDER_TEST_FAILED").slice(0, 80);
    await admin.from("tenant_provider_connections").update({
      connection_state: state,
      last_tested_at: testedAt,
      last_test_success: result.ok,
      last_test_error_code: safeErrorCode,
    }).eq("tenant_id", runtime.tenant_id)
      .eq("provider_id", body.provider_id)
      .eq("environment", environment);

    const { error: auditError } = await admin.rpc("record_provider_test_audit", {
      p_actor_id: userData.user.id,
      p_tenant_id: runtime.tenant_id,
      p_provider_id: body.provider_id,
      p_action: result.ok ? "connection_test_succeeded" : "connection_test_failed",
      p_error_code: safeErrorCode,
      p_environment: environment,
    });
    if (auditError) {
      console.error("provider-runtime audit write failed", auditError.code ?? "UNKNOWN");
    }

    return response(result.ok ? 200 : 502, {
      ok: result.ok,
      provider_id: body.provider_id,
      environment,
      connection_state: state,
      tested_at: testedAt,
      error_code: safeErrorCode,
    }, origin);
  } catch (error) {
    // Never log request bodies, provider responses, or credential values.
    console.error("provider-runtime request failed", error instanceof Error ? error.name : "UNKNOWN");
    return response(500, { error: "PROVIDER_RUNTIME_ERROR" }, origin);
  }
});
