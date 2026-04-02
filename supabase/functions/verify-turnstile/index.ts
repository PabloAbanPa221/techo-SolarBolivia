// Supabase Edge Function: verify-turnstile
// ------------------------------------
// Deploy:
//   supabase functions deploy verify-turnstile
// Set secret:
//   supabase secrets set TURNSTILE_SECRET_KEY=xxxx
//
// Frontend calls:
//   supabase.functions.invoke('verify-turnstile', { body: { token } })
//
// If you don't deploy this function, the app will still work (captcha won't hard-block).

import { serve } from "https://deno.land/std@0.224.0/http/server.ts";

serve(async (req) => {
  try {
    const secret = Deno.env.get("TURNSTILE_SECRET_KEY");
    if (!secret) {
      return new Response(JSON.stringify({ ok: false, error: "missing_secret" }), {
        status: 500,
        headers: { "content-type": "application/json" },
      });
    }

    const { token } = await req.json().catch(() => ({ token: null }));
    if (!token) {
      return new Response(JSON.stringify({ ok: false, error: "missing_token" }), {
        status: 400,
        headers: { "content-type": "application/json" },
      });
    }

    const form = new URLSearchParams();
    form.set("secret", secret);
    form.set("response", token);

    const resp = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form.toString(),
    });

    const data = await resp.json();

    // Turnstile returns { success: boolean, ... }
    if (!data?.success) {
      return new Response(JSON.stringify({ ok: false, data }), {
        status: 403,
        headers: { "content-type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, error: String(e) }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }
});
