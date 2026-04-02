/**
 * src/pages/LoginPage.jsx
 * ------------------------
 * Full-screen login form with gradient background.
 */
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function LoginPage() {
  const [email,  setEmail]  = useState("admin@pothole.app");
  const [pass,   setPass]   = useState("password123");
  const [error,  setError]  = useState("");
  const [loading, setLoading] = useState(false);
  const { login }    = useAuth();
  const navigate     = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const loggedInUser = await login(email, pass);
      // Send each role to their own home page
      navigate(loggedInUser.role === "worker" ? "/worker" : "/");

    } catch (err) {
      setError(err.response?.data?.error || "Invalid credentials");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4"
      style={{ background: "radial-gradient(ellipse at 60% 40%, #1e1b4b 0%, #0a0f1e 70%)" }}>

      {/* Card */}
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="text-6xl mb-3">🕳️</div>
          <h1 className="text-3xl font-extrabold text-white">PotholeAI</h1>
          <p className="text-slate-400 text-sm mt-1">Road Maintenance Dashboard</p>
        </div>

        <form onSubmit={handleSubmit} className="card space-y-4">
          <h2 className="font-semibold text-slate-200 text-center">Admin Login</h2>

          {error && (
            <div className="bg-red-500/10 border border-red-500/30 rounded-xl px-3 py-2 text-sm text-red-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs text-slate-400 mb-1">Email</label>
            <input
              id="email"
              type="email"
              className="input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Password</label>
            <input
              id="password"
              type="password"
              className="input"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              required
            />
          </div>

          <button type="submit" disabled={loading} className="btn-primary w-full justify-center py-2.5">
            {loading ? (
              <span className="flex items-center gap-2">
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                Signing in…
              </span>
            ) : "Sign In →"}
          </button>

          <p className="text-center text-xs text-slate-600 pt-1">
            Demo: admin@pothole.app / password123
          </p>
        </form>
      </div>
    </div>
  );
}
