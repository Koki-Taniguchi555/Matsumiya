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
    return redirect(request, "/login?setup=1");
  } catch {
    return redirect(request, "/login?error=callback_failed");
  }
}

async function authorize(user: User) {
  if (!user.email || !user.email_confirmed_at) return false;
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
  return allowed;
}

export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== request.nextUrl.origin) return NextResponse.json({ error: "不正なリクエストです。" }, { status: 403 });
  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
  try {
    const body = await request.json();
    const supabase = await createAuthServerClient();
    if (body.action === "set_password") {
      const { data: { user }, error } = await supabase.auth.getUser();
      if (error || !user || !(await authorize(user))) return fail("先にメール認証を完了してください。", 401);
      if (typeof body.password !== "string" || body.password.length < 12 || body.password.length > 72 || !/[A-Za-z]/.test(body.password) || !/[0-9]/.test(body.password)) return fail("パスワードは英字・数字を含む12〜72文字にしてください。");
      const result = await supabase.auth.updateUser({ password: body.password });
      if (result.error) return fail("パスワードを設定できませんでした。新しい認証メールから再度お試しください。");
      return NextResponse.json({ ok: true });
    }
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
