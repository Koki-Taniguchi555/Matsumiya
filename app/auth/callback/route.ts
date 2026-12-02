import { NextRequest, NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase";
import { createAuthServerClient, provisionInitialAdmin, writeAccessAudit } from "@/lib/auth";

function redirect(request: NextRequest, path: string) { return NextResponse.redirect(new URL(path, request.url)); }

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) return redirect(request, "/login?error=missing_code");
  try {
    const supabase = await createAuthServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user?.email) throw userError ?? new Error("ログイン情報を確認できませんでした。");
    const { data: profile, error: profileError } = await adminClient().from("app_user_profiles").select("user_id").eq("user_id", user.id).maybeSingle();
    if (profileError) throw profileError;
    let allowed = !!profile || await provisionInitialAdmin(user.id, user.email);
    // Explicitly approved demo user; provision only after verified email authentication.
    if (!allowed && user.email_confirmed_at && user.email.trim().toLowerCase() === "someya@matsumiya-gas.com") {
      const db = adminClient();
      const { data: inserted, error: insertError } = await db.from("app_user_profiles").upsert({ user_id: user.id, email: user.email.trim().toLowerCase(), role: "viewer", branch_id: null }, { onConflict: "user_id", ignoreDuplicates: true }).select("user_id");
      if (insertError) throw insertError;
      if (inserted?.length) {
        const audit = await db.from("app_access_audit_logs").insert({ user_id: user.id, event_type: "role_assigned", details: { role: "viewer", source: "requested_demo_access" } });
        if (audit.error) throw audit.error;
      }
      allowed = true;
    }
    if (!allowed) {
      await writeAccessAudit(user.id, "login_rejected", { email: user.email.toLowerCase() });
      await supabase.auth.signOut();
      return redirect(request, "/login?error=not_authorized");
    }
    await writeAccessAudit(user.id, "login", { email: user.email.toLowerCase() });
    return redirect(request, "/");
  } catch {
    return redirect(request, "/login?error=callback_failed");
  }
}
