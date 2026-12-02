"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { createAuthBrowserClient } from "@/lib/supabase-browser";

type Mode = "login" | "email" | "setup";
export default function LoginPage() {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const pending = useRef(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("setup") === "1") setMode("setup");
    const error = params.get("error");
    if (error) setMessage(error === "not_authorized" ? "システムの利用権限がありません。管理者へお問い合わせください。" : "認証リンクが無効、期限切れ、または認証に失敗しました。新しいメールを発行し、同じブラウザで開いてください。");
  }, []);
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown(c => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  function changeMode(next: Mode) {
    setMode(next); setPassword(""); setConfirmation(""); setMessage("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current || (mode === "email" && cooldown > 0)) return;
    if (mode === "setup" && password !== confirmation) { setMessage("確認用パスワードが一致しません。"); return; }
    pending.current = true;
    setSubmitting(true); setMessage("");
    try {
      if (mode === "email") {
        setCooldown(60);
        const { error } = await createAuthBrowserClient().auth.signInWithOtp({
          email: email.trim().toLowerCase(),
          options: { emailRedirectTo: window.location.origin + "/auth/callback", shouldCreateUser: true }
        });
        if (error) {
          if (error.status === 429) setMessage("メール送信回数の上限に達しました。時間をおいて再度お試しください。");
          else setMessage("認証メールを送信できませんでした。入力内容をご確認ください。");
          return;
        }
        setMessage("認証メールを送信しました。この画面と同じブラウザで最新のメールリンクを開いてください。");
        return;
      }
      const response = await fetch("/auth/callback", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: mode === "setup" ? "set_password" : "login", email, password })
      });
      const result = await response.json();
      if (!response.ok) { setMessage(result.error || "認証に失敗しました。"); return; }
      setPassword(""); setConfirmation("");
      window.location.replace("/");
    } catch {
      setMessage("処理に失敗しました。再度お試しください。");
    } finally { pending.current = false; setSubmitting(false); }
  }

  return <main className="loginShell"><section className="loginCard">
    <p className="loginCompany">松宮工材</p><h1>容器管理システム</h1>
    <p>{mode === "setup" ? "次回以降のログインに使用するパスワードを設定してください。" : mode === "email" ? "初回設定・パスワード再設定用の認証メールを送信します。" : "登録済みのメールアドレスとパスワードでログインしてください。"}</p>
    <form onSubmit={submit}>
      {mode !== "setup" && <label>メールアドレス<input type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="username" required /></label>}
      {mode !== "email" && <label>{mode === "setup" ? "新しいパスワード（英字・数字を含む12〜72文字）" : "パスワード"}<input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete={mode === "setup" ? "new-password" : "current-password"} minLength={mode === "setup" ? 12 : undefined} maxLength={72} required /></label>}
      {mode === "setup" && <label>パスワード（確認）<input type="password" value={confirmation} onChange={event => setConfirmation(event.target.value)} autoComplete="new-password" minLength={12} maxLength={72} required /></label>}
      <button className="actionButton" disabled={submitting || (mode === "email" && cooldown > 0)}>{submitting ? "処理中…" : mode === "login" ? "ログイン" : mode === "setup" ? "パスワードを設定してログイン" : cooldown > 0 ? `再送信まで ${cooldown}秒` : "認証メールを送信"}</button>
    </form>
    {message && <p className="loginMessage" role="status">{message}</p>}
    {mode === "login" && <button type="button" className="actionButton" onClick={() => changeMode("email")} disabled={submitting}>初回パスワード設定・パスワードをお忘れの方</button>}
    {mode === "email" && <button type="button" className="actionButton" onClick={() => changeMode("login")} disabled={submitting}>ログイン画面に戻る</button>}
    {mode === "setup" && <button type="button" className="actionButton" onClick={() => window.location.replace("/")} disabled={submitting}>今回は設定せずに進む</button>}
  </section></main>;
}
