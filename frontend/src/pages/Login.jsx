import React, { useState } from "react";
import { useAuth, formatApiError } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";

const BG_URL = "https://static.prod-images.emergentagent.com/jobs/4ed79f0e-0d99-444d-a243-e97fdfa7e9a6/images/bad4e37b183a760274c01e9a47ddc92a9a0c783204212bf31a2c2a8f2bfa984a.png";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("admin@sumek.com");
  const [password, setPassword] = useState("Admin@12345");
  const [otp, setOtp] = useState("");
  const [needOtp, setNeedOtp] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError(""); setLoading(true);
    try {
      const res = await login(email, password, needOtp ? otp : null);
      if (res?.requires_otp) {
        setNeedOtp(true);
        setLoading(false);
        return;
      }
      navigate("/");
    } catch (err) {
      setError(formatApiError(err.response?.data?.detail) || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen grid grid-cols-1 md:grid-cols-2">
      <div className="hidden md:flex items-end bg-[#0F172A] relative">
        <img src={BG_URL} alt="" className="absolute inset-0 w-full h-full object-cover opacity-90" />
        <div className="relative z-10 p-10 text-white">
          <div className="mono text-[11px] uppercase tracking-[0.2em] text-blue-300 mb-3">Operational Backbone</div>
          <h1 className="text-4xl font-semibold tracking-tight leading-tight">
            Precision engineering,<br/>orchestrated end-to-end.
          </h1>
          <p className="text-sm text-gray-300 mt-3 max-w-md">
            From RFQ to dispatch — 16 stages, full traceability, director-approved at every gate.
          </p>
          <div className="mt-10 flex items-center gap-6 text-xs text-gray-300 mono">
            <div>AS9100 READY</div><div>·</div><div>FACTORY-LAN + CLOUD</div><div>·</div><div>RBAC + AUDIT</div>
          </div>
        </div>
      </div>

      <div className="flex flex-col items-center justify-center p-8 bg-white">
        <div className="w-full max-w-sm">
          <div className="flex items-center gap-2 mb-8">
            <div className="w-9 h-9 bg-[#111827] text-white rounded-md flex items-center justify-center text-xs font-bold mono">S∙U</div>
            <div>
              <div className="text-[15px] font-semibold leading-tight">S & U MEK Engineers</div>
              <div className="text-[11px] text-gray-500 uppercase tracking-wider">ERP · Pvt. Ltd.</div>
            </div>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight mb-1">Sign in</h2>
          <p className="text-sm text-gray-500 mb-6">Access the operations dashboard.</p>

          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label className="label-field">Email</label>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required disabled={needOtp}
                className="input-field" data-testid="login-email-input" />
            </div>
            <div>
              <label className="label-field">Password</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required disabled={needOtp}
                className="input-field" data-testid="login-password-input" />
            </div>
            {needOtp && (
              <div>
                <label className="label-field">Authenticator code</label>
                <input type="text" value={otp} onChange={(e) => setOtp(e.target.value)} required maxLength={6}
                  className="input-field mono" placeholder="6-digit code" data-testid="login-otp-input" autoFocus />
              </div>
            )}
            {error && <div className="text-sm text-red-600 bg-red-50 border border-red-100 rounded-md px-3 py-2" data-testid="login-error">{error}</div>}
            <button type="submit" disabled={loading} className="btn-primary w-full" data-testid="login-submit-button">
              {loading ? "Signing in…" : (needOtp ? "Verify code" : "Sign in")}
            </button>
            {needOtp && <button type="button" className="btn-secondary w-full" onClick={() => { setNeedOtp(false); setOtp(""); setError(""); }}>Back</button>}
          </form>

          <div className="mt-8 border-t border-gray-200 pt-4 text-[11px] text-gray-500">
            <div className="mono">Demo: admin@sumek.com / Admin@12345</div>
            <div className="mono">Other roles: director@sumek.com / Sumek@12345</div>
          </div>
        </div>
      </div>
    </div>
  );
}
