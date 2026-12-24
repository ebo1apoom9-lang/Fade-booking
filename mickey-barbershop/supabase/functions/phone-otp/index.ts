import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("OTP_ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function json(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
function normalizeThaiPhone(input: string): { e164: string; local: string } {
  const digits = String(input ?? "").replace(/\D/g, "");
  let e164 = "";
  if (digits.startsWith("0") && digits.length === 10) e164 = "+66" + digits.slice(1);
  else if (digits.startsWith("66") && digits.length === 11) e164 = "+" + digits;
  if (!/^\+66[0-9]{9}$/.test(e164)) throw new Error("กรุณากรอกเบอร์โทรศัพท์มือถือไทย 10 หลัก");
  return { e164, local: "0" + e164.slice(3) };
}
function randomOtp(): string {
  const bytes = new Uint32Array(1);
  crypto.getRandomValues(bytes);
  return String(bytes[0] % 1_000_000).padStart(6, "0");
}
async function otpHash(userId: string, phone: string, otp: string): Promise<string> {
  const secret = Deno.env.get("OTP_HASH_SECRET") || Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!secret) throw new Error("OTP_HASH_SECRET_NOT_CONFIGURED");
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(userId + "|" + phone + "|" + otp));
  return Array.from(new Uint8Array(signature), (b) => b.toString(16).padStart(2, "0")).join("");
}
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json(405, { error: "METHOD_NOT_ALLOWED" });
  try {
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return json(401, { error: "UNAUTHORIZED" });
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: "Bearer " + token } }, auth: { persistSession: false, autoRefreshToken: false } });
    const { data: userData, error: authError } = await userClient.auth.getUser(token);
    if (authError || !userData.user) return json(401, { error: "UNAUTHORIZED" });
    const user = userData.user;
    const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const body = await req.json().catch(() => ({}));
    const { data: profile, error: profileError } = await admin.from("profiles").select("id, role, phone, is_active").eq("id", user.id).maybeSingle();
    if (profileError || !profile || profile.is_active === false) return json(403, { error: "PROFILE_NOT_AVAILABLE" });

    if (body?.action === "send") {
      const phone = normalizeThaiPhone(body.phone);
      const otp = randomOtp();
      const hash = await otpHash(user.id, phone.e164, otp);
      const { error: issueError } = await admin.rpc("issue_phone_otp_challenge", { p_user_id: user.id, p_phone_e164: phone.e164, p_otp_hash: hash });
      if (issueError) {
        const message = issueError.message ?? "";
        if (message.includes("OTP_RESEND_WAIT")) return json(429, { error: "RESEND_WAIT", retryAfterSeconds: 60 });
        if (message.includes("OTP_RATE_LIMIT")) return json(429, { error: "RATE_LIMIT", retryAfterSeconds: 900 });
        return json(400, { error: "OTP_REQUEST_REJECTED" });
      }
      const apiKey = Deno.env.get("THSMS_API_KEY");
      const senderName = Deno.env.get("THSMS_SENDER_NAME") || "FADE";
      if (!apiKey) {
        await admin.from("phone_otp_challenges").update({ otp_hash: "" }).eq("user_id", user.id);
        return json(503, { error: "SMS_PROVIDER_NOT_CONFIGURED" });
      }
      const smsResponse = await fetch("https://api.thsms.org/v1/sms/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-API-Key": apiKey },
        body: JSON.stringify({
          sender_name: senderName,
          recipients: [phone.local],
          message: "รหัสยืนยันเบอร์โทรศัพท์ FADE คือ " + otp + " รหัสหมดอายุใน 5 นาที ห้ามเปิดเผยรหัสนี้",
          message_type: "superfast",
        }),
      });
      const smsResult = await smsResponse.json().catch(() => ({}));
      if (!smsResponse.ok || smsResult?.success !== true) {
        await admin.from("phone_otp_challenges").update({ otp_hash: "" }).eq("user_id", user.id);
        console.error("THSMS send failed", smsResponse.status, JSON.stringify(smsResult).slice(0, 500));
        return json(502, { error: "SMS_DELIVERY_FAILED" });
      }
      return json(200, { ok: true, expiresInSeconds: 300, resendAfterSeconds: 60, phone: phone.e164 });
    }

    if (body?.action === "verify") {
      const phone = normalizeThaiPhone(body.phone);
      const otp = String(body.otp ?? "").trim();
      if (!/^\d{6}$/.test(otp)) return json(400, { error: "INVALID_CODE_FORMAT" });
      const hash = await otpHash(user.id, phone.e164, otp);
      const { data: result, error: verifyError } = await admin.rpc("verify_phone_otp_challenge", { p_user_id: user.id, p_phone_e164: phone.e164, p_otp_hash: hash });
      if (verifyError) return json(400, { error: "VERIFICATION_FAILED" });
      if (!result?.ok) {
        const reason = result?.reason ?? "INVALID";
        return json(reason === "TOO_MANY_ATTEMPTS" ? 429 : 400, { error: reason, attemptsRemaining: result?.attempts_remaining });
      }
      const now = new Date().toISOString();
      const { error: profilePhoneError } = await admin.from("profiles").update({ phone: phone.local }).eq("id", user.id);
      if (profilePhoneError) return json(500, { error: "PROFILE_UPDATE_FAILED" });
      const { error: profileVerifiedError } = await admin.from("profiles").update({ phone_verified_at: now }).eq("id", user.id);
      if (profileVerifiedError) return json(500, { error: "VERIFICATION_SAVE_FAILED" });
      if (profile.role === "customer") {
        const { data: customer, error: customerReadError } = await admin.from("customers").select("id").eq("auth_user_id", user.id).maybeSingle();
        if (customerReadError || !customer) return json(409, { error: "CUSTOMER_PROFILE_REQUIRED" });
        const { error: customerPhoneError } = await admin.from("customers").update({ phone: phone.local }).eq("auth_user_id", user.id);
        if (customerPhoneError) return json(500, { error: "CUSTOMER_PHONE_UPDATE_FAILED" });
        const { error: customerVerifiedError } = await admin.from("customers").update({ phone_verified_at: now }).eq("auth_user_id", user.id);
        if (customerVerifiedError) return json(500, { error: "CUSTOMER_VERIFICATION_SAVE_FAILED" });
      }
      return json(200, { ok: true, verified: true, phone: phone.e164 });
    }
    return json(400, { error: "UNKNOWN_ACTION" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "UNKNOWN_ERROR";
    if (message.includes("กรุณากรอก")) return json(400, { error: "INVALID_PHONE", message });
    console.error("phone-otp error", message);
    return json(500, { error: "INTERNAL_ERROR" });
  }
});
