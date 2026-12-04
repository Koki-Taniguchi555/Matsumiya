import { NextRequest, NextResponse } from "next/server";
import type { User } from "@supabase/supabase-js";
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
    const allowed = await authorize(user);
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

async function authorize(user: User) {
  if (!user.email || !user.email_confirmed_at) return false;
  const { data: profile, error: profileError } = await adminClient().from("app_user_profiles").select("user_id").eq("user_id", user.id).maybeSingle();
  if (profileError) throw profileError;
  let allowed = !!profile || await provisionInitialAdmin(user.id, user.email);
  // Explicitly approved demo users; provision only after verified email authentication.
  const email = user.email.trim().toLowerCase();
  const approvedRole = email === "nakano@matsumiya-gas.com" || email === "gotoh@matsumiya-gas.com" ? "admin" : email === "someya@matsumiya-gas.com" ? "viewer" : null;
  if (!allowed && user.email_confirmed_at && approvedRole) {
    const db = adminClient();
    const { data: inserted, error: insertError } = await db.from("app_user_profiles").upsert({ user_id: user.id, email, role: approvedRole, branch_id: null }, { onConflict: "user_id", ignoreDuplicates: true }).select("user_id");
    if (insertError) throw insertError;
    if (inserted?.length) {
      const audit = await db.from("app_access_audit_logs").insert({ user_id: user.id, event_type: "role_assigned", details: { role: approvedRole, source: "requested_demo_access" } });
      if (audit.error) throw audit.error;
    }
    allowed = true;
  }
  return allowed;
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return NextResponse.json({ error: "不正なリクエストです。" }, { status: 403 });
  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
  try {
    const body = await request.json();
    const supabase = await createAuthServerClient();
    if (body.action !== "login" || typeof body.email !== "string" || typeof body.password !== "string") return fail("入力内容をご確認ください。");
    const { data, error } = await supabase.auth.signInWithPassword({ email: body.email.trim().toLowerCase(), password: body.password });
    if (error || !data.user) return fail(error?.status === 429 ? "試行回数の上限に達しました。時間をおいて再度お試しください。" : "メールアドレスまたはパスワードをご確認ください。", error?.status === 429 ? 429 : 401);
    if (!(await authorize(data.user))) {
      await supabase.auth.signOut();
      await writeAccessAudit(data.user.id, "login_rejected", { method: "password" });
      return fail("システムの利用権限がありません。管理者へお問い合わせください。", 403);
    }
    await writeAccessAudit(data.user.id, "login", { method: "password" });
    return NextResponse.json({ ok: true });
  } catch {
    return fail("認証処理に失敗しました。再度お試しください。", 500);
  }
}
