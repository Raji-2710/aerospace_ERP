import React, { useState } from "react";
import { api, formatApiError } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { PageHeader, Field } from "../components/UI";
import { ShieldCheck, Smartphone } from "lucide-react";

export default function Profile() {
  const { user, refresh } = useAuth();
  const [setup, setSetup] = useState(null);
  const [otp, setOtp] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const startSetup = async () => {
    setErr(""); setMsg("");
    try { const { data } = await api.post("/auth/2fa/setup"); setSetup(data); }
    catch (e) { setErr(formatApiError(e.response?.data?.detail)); }
  };
  const verify = async () => {
    setErr("");
    try { await api.post("/auth/2fa/verify", { otp }); setMsg("2FA enabled successfully."); setSetup(null); setOtp(""); refresh(); }
    catch (e) { setErr(formatApiError(e.response?.data?.detail)); }
  };
  const disable = async () => {
    if (!confirm("Disable 2FA?")) return;
    await api.post("/auth/2fa/disable"); setMsg("2FA disabled."); refresh();
  };

  const eligible = user && ["director", "admin"].includes(user.role);
  const enabled = user?.totp_enabled;

  return (
    <div data-testid="profile-page">
      <PageHeader title="Profile & Security" subtitle="Two-factor authentication and account info." />
      <div className="grid grid-cols-2 gap-4">
        <div className="card-surface p-5">
          <div className="h-card-title mb-3">Account</div>
          <div className="space-y-2 text-[13px]">
            <div><div className="label-field">Name</div>{user?.name}</div>
            <div><div className="label-field">Email</div><span className="mono">{user?.email}</span></div>
            <div><div className="label-field">Role</div>{user?.role}</div>
            <div><div className="label-field">Department</div>{user?.department || "—"}</div>
          </div>
        </div>
        <div className="card-surface p-5">
          <div className="h-card-title mb-3 flex items-center gap-2"><ShieldCheck className="w-4 h-4" />Two-factor Authentication</div>
          {msg && <div className="text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2 mb-3" data-testid="profile-msg">{msg}</div>}
          {err && <div className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2 mb-3" data-testid="profile-err">{err}</div>}
          {!eligible && <div className="text-[13px] text-gray-500">2FA is required only for Director and Admin accounts.</div>}
          {eligible && !enabled && !setup && (
            <>
              <div className="text-[13px] text-gray-600 mb-3">Add an authenticator app (Google / Microsoft / Zoho Authenticator) for an extra security layer.</div>
              <button className="btn-primary flex items-center gap-1.5" onClick={startSetup} data-testid="2fa-setup-btn"><Smartphone className="w-4 h-4" />Enable 2FA</button>
            </>
          )}
          {eligible && enabled && (
            <>
              <div className="text-[13px] text-emerald-700 mb-3 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" />2FA is active on your account.
              </div>
              <button className="btn-secondary" onClick={disable} data-testid="2fa-disable-btn">Disable 2FA</button>
            </>
          )}
          {setup && (
            <div className="space-y-3 text-[13px]">
              <div>1. Open your authenticator app and add an account.</div>
              <div>2. Scan QR or enter the key:</div>
              <img alt="QR" src={`https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(setup.otpauth_url)}`} className="border border-gray-200 rounded-md p-2" />
              <div><span className="label-field">Manual key</span><span className="mono select-all bg-gray-50 px-2 py-1 rounded">{setup.secret}</span></div>
              <Field label="3. Enter the 6-digit code"><input className="input-field mono" value={otp} onChange={e => setOtp(e.target.value)} maxLength={6} data-testid="2fa-otp-input" /></Field>
              <button className="btn-primary" onClick={verify} data-testid="2fa-verify-btn">Verify &amp; Enable</button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
