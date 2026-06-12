import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { PageHeader, StatusBadge } from "../components/UI";
import { Download, PlayCircle, Mail, MessageSquare, ShieldCheck, HardDrive } from "lucide-react";

export default function Integrations() {
  const [status, setStatus] = useState(null);
  const [history, setHistory] = useState([]);
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState("");

  const load = async () => {
    const [s, h] = await Promise.all([api.get("/integrations/status"), api.get("/integrations/backup/history").catch(() => ({ data: [] }))]);
    setStatus(s.data); setHistory(h.data || []);
  };
  useEffect(() => { load(); }, []);

  const runBackup = async () => {
    setRunning(true); setMsg("");
    try {
      const { data } = await api.post("/integrations/backup/run");
      setMsg(data.ok ? `Backup successful · ${data.timestamp}` : "Backup completed with warnings (check logs)");
      load();
    } catch (e) { setMsg("Backup failed: " + (e.response?.data?.detail || e.message)); }
    finally { setRunning(false); }
  };

  const API = process.env.REACT_APP_BACKEND_URL + "/api";

  return (
    <div data-testid="integrations-page">
      <PageHeader title="Integrations · Tally · Backup" subtitle="Email / SMS providers, Tally XML export, factory-LAN backup automation." />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        <ProviderTile icon={Mail} label="Email" provider={status?.email_provider} testid="prov-email" />
        <ProviderTile icon={MessageSquare} label="SMS" provider={status?.sms_provider} testid="prov-sms" />
        <ProviderTile icon={ShieldCheck} label="IP Allowlist" provider={status?.ip_allowlist_active ? "active" : "inactive"} testid="prov-ip" />
        <ProviderTile icon={HardDrive} label="Backup" provider="local" testid="prov-backup" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="card-surface p-5">
          <div className="h-card-title mb-3">Tally ERP Export</div>
          <p className="text-[13px] text-gray-600 mb-3">Download Tally XML files and import them into Tally Prime / Tally.ERP 9 via Gateway of Tally → Import Data.</p>
          <div className="flex flex-col gap-2">
            <a className="btn-secondary flex items-center gap-1.5 justify-center" href={`${API}/integrations/tally/customers`} target="_blank" rel="noreferrer" data-testid="tally-customers-btn"><Download className="w-4 h-4" />Customer Ledgers (XML)</a>
            <a className="btn-secondary flex items-center gap-1.5 justify-center" href={`${API}/integrations/tally/vendors`} target="_blank" rel="noreferrer" data-testid="tally-vendors-btn"><Download className="w-4 h-4" />Vendor Ledgers (XML)</a>
            <a className="btn-secondary flex items-center gap-1.5 justify-center" href={`${API}/integrations/tally/sales-vouchers`} target="_blank" rel="noreferrer" data-testid="tally-vouchers-btn"><Download className="w-4 h-4" />Sales Vouchers (XML)</a>
          </div>
        </div>

        <div className="card-surface p-5">
          <div className="h-card-title mb-3">Backups</div>
          <p className="text-[13px] text-gray-600 mb-3">Daily auto-backup at <span className="mono">{String(2).padStart(2, "0")}:00</span> writes to <span className="mono">{status?.backup_dir || "/app/backups"}</span> · retention <span className="mono">{status?.backup_retention_days || 30} days</span>.</p>
          <button className="btn-primary flex items-center gap-1.5" onClick={runBackup} disabled={running} data-testid="backup-run-btn"><PlayCircle className="w-4 h-4" />{running ? "Running…" : "Run backup now"}</button>
          {msg && <div className="mt-3 text-[13px] text-gray-700 bg-gray-50 border border-gray-200 rounded-md px-3 py-2" data-testid="backup-msg">{msg}</div>}
          {history.length > 0 && (
            <div className="mt-4">
              <div className="text-[11px] uppercase tracking-wide text-gray-500 mb-1">Recent backups</div>
              <div className="border border-gray-200 rounded-md max-h-44 overflow-y-auto">
                {history.map((b, i) => (
                  <div key={i} className="flex items-center justify-between px-3 py-1.5 border-b border-gray-100 text-[12px]" data-testid={`backup-row-${i}`}>
                    <span className="mono">{b.timestamp}</span>
                    <span>{b.ok ? <span className="text-emerald-700">✓ OK</span> : <span className="text-amber-700">warnings</span>}</span>
                    <span className="mono text-gray-500">{((b.uploads_size_bytes || 0) / 1024).toFixed(1)} KB uploads</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="card-surface p-5 mt-4">
        <div className="h-card-title mb-2">How to enable real providers</div>
        <div className="text-[12px] text-gray-600 space-y-1.5 mono">
          <div>RESEND_API_KEY=re_xxxxxxxxxxx (in /app/backend/.env)</div>
          <div>RESEND_FROM="S &amp; U MEK &lt;noreply@yourdomain.com&gt;"</div>
          <div>TWILIO_ACCOUNT_SID=ACxxxxxx · TWILIO_AUTH_TOKEN=xxx · TWILIO_FROM=+1xxx</div>
          <div>IP_ALLOWLIST=1.2.3.4,5.6.7.8 (Director-role login filter)</div>
        </div>
      </div>
    </div>
  );
}

function ProviderTile({ icon: Icon, label, provider, testid }) {
  const live = provider && !["log_sink", "inactive"].includes(provider);
  return (
    <div className="kpi-tile" data-testid={testid}>
      <div className="flex items-center justify-between">
        <div className="kpi-label flex items-center gap-1.5"><Icon className="w-3.5 h-3.5" />{label}</div>
        <span className={`text-[10px] uppercase font-medium tracking-wider ${live ? "text-emerald-700" : "text-gray-500"}`}>{live ? "LIVE" : "SINK"}</span>
      </div>
      <div className="kpi-value text-[18px]">{provider || "—"}</div>
    </div>
  );
}
