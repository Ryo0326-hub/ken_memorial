import { useState, useRef, useEffect, type FormEvent } from "react";
import { loginAdmin } from "@/features/admin/api";
import { ParticleButton } from "@/components/ui/particle-button";

export function AdminLoginPage({
  onLogin,
  onNavigate
}: {
  onLogin: (token: string) => void;
  onNavigate: (path: string) => void;
}) {
  const [email, setEmail] = useState<string>("");
  const [password, setPassword] = useState<string>("");
  const [error, setError] = useState<string>("");
  const [submitting, setSubmitting] = useState<boolean>(false);

  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function handleLogin(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setError("");
    setSubmitting(true);

    try {
      const payload = await loginAdmin({ email, password }, controller.signal);
      if (!controller.signal.aborted) onLogin(payload.access_token);
    } catch (loginError) {
      if (!controller.signal.aborted) setError(loginError instanceof Error ? loginError.message : "Unexpected error");
    } finally {
      if (pending.current === controller) pending.current = null;
      if (!controller.signal.aborted) setSubmitting(false);
    }
  }

  return (
    <section className="content-panel reveal">
      <div className="section-head">
        <h2>Admin Login</h2>
        <p>Restricted access</p>
      </div>

      <form className="tribute-form" onSubmit={handleLogin}>
        <label>
          Admin Email
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
          />
        </label>

        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>

        <div className="cta-row">
          <ParticleButton
            type="submit"
            disabled={submitting}
            variant="soft"
            className="action-button action-button--sign-in"
            icon={<img src="/action-icons/sign-in.svg" alt="" className="action-button__icon" />}
          >
            {submitting ? "Signing in..." : "Sign In"}
          </ParticleButton>
          <ParticleButton
            onClick={() => onNavigate("/")}
            type="button"
            variant="soft"
            className="action-button action-button--cancel"
            icon={<img src="/action-icons/cancel.svg" alt="" className="action-button__icon" />}
          >
            Cancel
          </ParticleButton>
        </div>

        {error && <p className="status error">{error}</p>}
      </form>
    </section>
  );
}
