"use client";
import { FormEvent, useEffect, useRef, useState } from "react";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const pending = useRef(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("error")) setMessage("認証に失敗しました。管理者から案内されたメールアドレスとパスワードでログインしてください。");
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setSubmitting(true); setMessage("");
    try {
      const response = await fetch("/auth/callback", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "login", email, password })
      });
      const result = await response.json();
      if (!response.ok) { setMessage(result.error || "認証に失敗しました。"); return; }
      setPassword("");
      window.location.replace("/");
    } catch {
      setMessage("処理に失敗しました。再度お試しください。");
    } finally { pending.current = false; setSubmitting(false); }
  }

  return <main className="loginShell"><section className="loginCard">
    <p className="loginCompany">松宮工材</p><h1>容器管理システム</h1>
    <p>管理者から案内されたメールアドレスとパスワードでログインしてください。</p>
    <form onSubmit={submit}>
      <label>メールアドレス<input type="email" value={email} onChange={event => setEmail(event.target.value)} autoComplete="username" required /></label>
      <label>パスワード<input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" required /></label>
      <button className="actionButton" disabled={submitting}>{submitting ? "ログイン中…" : "ログイン"}</button>
    </form>
    {message && <p className="loginMessage" role="status">{message}</p>}
    <p>パスワードが不明な場合は管理者へお問い合わせください。</p>
  </section></main>;
}
