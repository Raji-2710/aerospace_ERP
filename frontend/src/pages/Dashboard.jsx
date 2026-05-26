import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { KpiTile, PageHeader, StatusBadge } from "../components/UI";
import { Link } from "react-router-dom";

const tiles = [
  { key: "rfqs_pending", label: "RFQs Pending", accent: "amber", to: "/rfqs" },
  { key: "quotations_pending", label: "Quotations Pending", accent: "amber", to: "/quotations" },
  { key: "active_projects", label: "Active Projects", accent: "blue", to: "/jobs" },
  { key: "jobs_delayed", label: "Jobs Delayed", accent: "red", to: "/jobs" },
  { key: "procurement_pending", label: "Procurement Pending", accent: "amber", to: "/procurement" },
  { key: "production_bottlenecks", label: "Production Bottlenecks", accent: "red", to: "/production" },
  { key: "qc_pending", label: "QC Pending", accent: "amber", to: "/qc" },
  { key: "dispatch_pending", label: "Dispatch Pending", accent: "blue", to: "/dispatch" },
  { key: "ncr_open", label: "Rework / NCR Open", accent: "red", to: "/qc" },
  { key: "director_approvals_pending", label: "Director Approvals", accent: "amber", to: "/quotations" },
  { key: "lots_on_hold", label: "Lots on QC Hold", accent: "red", to: "/lots" },
  { key: "fair_pending", label: "FAIR Pending", accent: "amber", to: "/fair" },
  { key: "capa_open", label: "CAPA Open", accent: "red", to: "/qc" },
  { key: "calibration_due", label: "Calibration Due (30d)", accent: "amber", to: "/machines" },
];

export default function Dashboard() {
  const [stats, setStats] = useState({});
  const [rfqs, setRfqs] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [audit, setAudit] = useState([]);

  useEffect(() => {
    (async () => {
      try {
        const [s, r, j] = await Promise.all([
          api.get("/dashboard/stats"),
          api.get("/rfqs"),
          api.get("/jobs"),
        ]);
        setStats(s.data); setRfqs(r.data.slice(0, 5)); setJobs(j.data.slice(0, 5));
        try { const a = await api.get("/audit-logs?limit=8"); setAudit(a.data); } catch {}
      } catch (e) { console.error(e); }
    })();
  }, []);

  return (
    <div data-testid="dashboard-page">
      <PageHeader title="Operations Dashboard" subtitle="Real-time view of the 16-stage workflow." testid="dashboard-header" />

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 mb-8">
        {tiles.map((t) => (
          <Link key={t.key} to={t.to} className="contents">
            <KpiTile label={t.label} value={stats[t.key] ?? "—"} accent={t.accent} testid={`kpi-${t.key}`} />
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="card-surface lg:col-span-2">
          <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
            <h3 className="h-card-title">Recent RFQs</h3>
            <Link to="/rfqs" className="text-[12px] text-blue-600">View all →</Link>
          </div>
          <table className="data-table">
            <thead>
              <tr><th>RFQ No</th><th>Customer</th><th>Priority</th><th>Status</th></tr>
            </thead>
            <tbody>
              {rfqs.length === 0 && <tr><td colSpan="4" className="text-center text-gray-400 py-6">No RFQs yet</td></tr>}
              {rfqs.map((r) => (
                <tr key={r.id} data-testid={`dashboard-rfq-row-${r.rfq_no}`}>
                  <td className="mono text-blue-700">{r.rfq_no}</td>
                  <td>{r.customer}</td>
                  <td><span className="text-xs uppercase tracking-wide">{r.priority}</span></td>
                  <td><StatusBadge status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="card-surface">
          <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
            <h3 className="h-card-title">Active Jobs</h3>
            <Link to="/jobs" className="text-[12px] text-blue-600">View all →</Link>
          </div>
          <div className="divide-y divide-gray-200">
            {jobs.length === 0 && <div className="p-4 text-center text-gray-400 text-sm">No jobs yet</div>}
            {jobs.map((j) => (
              <div key={j.id} className="p-3" data-testid={`dashboard-job-${j.job_no}`}>
                <div className="flex items-center justify-between">
                  <span className="mono text-[12px] text-blue-700">{j.job_no}</span>
                  <StatusBadge status={j.status} />
                </div>
                <div className="text-[13px] mt-1 text-gray-700 truncate">{j.description}</div>
                <div className="mt-2 h-1.5 bg-gray-100 rounded">
                  <div className="h-1.5 bg-blue-600 rounded" style={{ width: `${j.progress_pct || 0}%` }} />
                </div>
                <div className="flex justify-between text-[11px] text-gray-500 mt-1 mono">
                  <span>{j.customer}</span><span>{j.progress_pct || 0}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {audit.length > 0 && (
        <div className="card-surface mt-4">
          <div className="border-b border-gray-200 px-4 py-3">
            <h3 className="h-card-title">Recent Activity</h3>
          </div>
          <div className="divide-y divide-gray-200 text-[13px]">
            {audit.map((a) => (
              <div key={a.id} className="flex items-center justify-between px-4 py-2.5">
                <div className="flex items-center gap-3">
                  <span className="mono text-[11px] text-gray-400">{new Date(a.timestamp).toLocaleString("en-IN")}</span>
                  <span className="text-gray-700">{a.action}</span>
                  <span className="text-gray-400">·</span>
                  <span className="text-gray-500">{a.entity}</span>
                </div>
                <span className="mono text-[11px] text-gray-400">{a.entity_id?.slice(0, 8)}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
