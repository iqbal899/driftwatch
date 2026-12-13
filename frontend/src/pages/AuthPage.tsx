import { useState, type FormEvent } from "react";
import { ActivityIcon } from "../components/Icons";
import { useAuth } from "../context/auth-context";
import { useToast } from "../context/toast-context";
import { ApiClientError } from "../lib/api";
import { navigate } from "../lib/router";

interface AuthPageProps {
  mode: "login" | "register";
}

export function AuthPage({ mode }: AuthPageProps) {
  const { login, register } = useAuth();
  const { notify } = useToast();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isRegister = mode === "register";

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      if (isRegister) {
        await register(name.trim(), email.trim(), password);
        notify("Account created", "success", "Welcome to DriftWatch.");
      } else {
        await login(email.trim(), password);
        notify("Signed in", "success");
      }
      navigate("/", true);
    } catch (err) {
      if (err instanceof ApiClientError) {
        const detail = err.errors
          ?.map((issue) => `${issue.field}: ${issue.message}`)
          .join(", ");
        setError(detail ? `${err.message}: ${detail}` : err.message);
      } else {
        setError("Unable to connect to DriftWatch API.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark brand-mark-lg">
            <ActivityIcon size={22} />
          </span>
          <div>
            <h1>DriftWatch</h1>
            <p className="muted">API Reliability & Contract Drift Platform</p>
          </div>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={`auth-tab ${!isRegister ? "auth-tab-active" : ""}`}
            onClick={() => {
              setError(null);
              navigate("/login");
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={`auth-tab ${isRegister ? "auth-tab-active" : ""}`}
            onClick={() => {
              setError(null);
              navigate("/register");
            }}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="form-stack">
          {error ? <div className="alert alert-error">{error}</div> : null}

          {isRegister ? (
            <label className="field">
              <span>Full Name</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full Name"
                required
              />
            </label>
          ) : null}

          <label className="field">
            <span>Email Address</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isRegister ? "Minimum 8 characters" : "••••••••"}
              minLength={isRegister ? 8 : 1}
              required
            />
          </label>

          <button
            type="submit"
            className="btn btn-primary btn-full"
            disabled={submitting}
          >
            {submitting
              ? isRegister
                ? "Creating account..."
                : "Signing in..."
              : isRegister
              ? "Create Account"
              : "Sign In"}
          </button>
        </form>
      </div>
    </div>
  );
}
