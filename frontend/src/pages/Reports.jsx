import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { PageHeader, StatusBadge, EmptyState } from "../components/UI";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell, Legend, PieChart, Pie } from "recharts";

const TABS = [
  { key: "oee", label: "Machine OEE" },
  { key: "supplier", label: "Supplier Performance" },
  { key: "stock", label: "Stock Ageing" },
  { key: "ncr", label: "NCR Pareto" },
  { key: "cost", label: "Project Cost" },
  { key: "tool", label: "Tool Life / Calibration" },
];

export default function Reports() {
  const [tab, setTab] = useState("oee");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const endpoint = {
      oee: "/reports/machine-oee", supplier: "/reports/supplier-performance",
      stock: "/reports/stock-ageing", ncr: "/reports/ncr-pareto",
      cost: "/reports/project-cost", tool: "/reports/tool-life",
    }[tab];
    setLoading(true);
    api.get(endpoint).then(({ data }) => setData(data)).finally(() => setLoading(false));
  }, [tab]);

  return (
    <div data-testid="reports-page">
      <PageHeader title="Reports & Analytics" subtitle="Operational intelligence across machines, suppliers, stock, quality and cost." />
      <div className="tab-list">
        {TABS.map(t => (
          <button key={t.key} className={`tab-item ${tab === t.key ? "active" : ""}`} onClick={() => setTab(t.key)} data-testid={`reports-tab-${t.key}`}>{t.label}</button>
        ))}
      </div>

      {loading && <div className="text-sm text-gray-500 p-8 text-center">Loading…</div>}

      {!loading && tab === "oee" && <OEEView data={data || []} />}
      {!loading && tab === "supplier" && <SupplierView data={data || []} />}
      {!loading && tab === "stock" && <StockView data={data || []} />}
      {!loading && tab === "ncr" && <NCRView data={data || {by_severity: [], by_root_cause: []}} />}
      {!loading && tab === "cost" && <CostView data={data || []} />}
      {!loading && tab === "tool" && <ToolView data={data || []} />}
    </div>
  );
}

function ChartCard({ title, children }) {
  return <div className="card-surface p-4 mb-4"><div className="h-card-title mb-3">{title}</div>{children}</div>;
}

function OEEView({ data }) {
  if (!data.length) return <EmptyState title="No machines tracked yet" />;
  return (
    <>
      <ChartCard title="OEE by Machine">
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data}>
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} unit="%" />
            <Tooltip />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="utilization_pct" fill="#3B82F6" name="Availability" />
            <Bar dataKey="quality_pct" fill="#10B981" name="Quality" />
            <Bar dataKey="oee_pct" fill="#F59E0B" name="OEE" />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
      <div className="card-surface overflow-hidden">
        <table className="data-table"><thead><tr><th>Machine</th><th>Type</th><th>Availability</th><th>Performance</th><th>Quality</th><th>OEE</th><th>OK / Rej</th><th>Status</th></tr></thead>
          <tbody>{data.map(r => (
            <tr key={r.machine_id} data-testid={`oee-row-${r.machine_id}`}>
              <td className="font-medium">{r.name}</td><td className="text-[11px] uppercase">{r.type}</td>
              <td className="mono">{r.utilization_pct}%</td><td className="mono">{r.performance_pct}%</td>
              <td className="mono">{r.quality_pct}%</td>
              <td><span className={`mono font-medium ${r.oee_pct >= 75 ? "text-emerald-700" : r.oee_pct >= 60 ? "text-amber-700" : "text-red-700"}`}>{r.oee_pct}%</span></td>
              <td className="mono text-[12px]"><span className="text-emerald-700">{r.total_ok}</span> / <span className="text-red-700">{r.total_rej}</span></td>
              <td><StatusBadge status={r.status} /></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

function SupplierView({ data }) {
  if (!data.length) return <EmptyState title="No vendor POs yet" />;
  return (
    <>
      <ChartCard title="On-time Delivery % by Supplier">
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data}>
            <XAxis dataKey="name" tick={{ fontSize: 11 }} />
            <YAxis tick={{ fontSize: 11 }} unit="%" />
            <Tooltip />
            <Bar dataKey="on_time_pct" fill="#10B981" name="On-time %" />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
      <div className="card-surface overflow-hidden">
        <table className="data-table"><thead><tr><th>Vendor</th><th>Category</th><th>POs</th><th>Delivered</th><th>On-time</th><th>Overdue</th><th>On-time %</th><th>Score</th></tr></thead>
          <tbody>{data.map(r => (
            <tr key={r.vendor_id} data-testid={`supplier-row-${r.vendor_id}`}>
              <td className="font-medium">{r.name}</td><td className="text-[11px] uppercase">{r.category}</td>
              <td className="mono">{r.po_count}</td><td className="mono">{r.delivered}</td>
              <td className="mono text-emerald-700">{r.on_time}</td><td className="mono text-red-700">{r.overdue}</td>
              <td className="mono">{r.on_time_pct}%</td><td className="mono">{r.score}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

function StockView({ data }) {
  const buckets = data.reduce((acc, r) => ({ ...acc, [r.bucket]: (acc[r.bucket] || 0) + 1 }), {});
  const chart = Object.entries(buckets).map(([bucket, count]) => ({ bucket, count }));
  if (!data.length) return <EmptyState title="No stock items" />;
  return (
    <>
      <ChartCard title="Stock Items by Age Bucket">
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={chart}><XAxis dataKey="bucket" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} /><Tooltip />
            <Bar dataKey="count" fill="#3B82F6" name="Items" /></BarChart>
        </ResponsiveContainer>
      </ChartCard>
      <div className="card-surface overflow-hidden">
        <table className="data-table"><thead><tr><th>Item Code</th><th>Name</th><th>Qty</th><th>Min</th><th>Age (d)</th><th>Bucket</th><th>Reorder?</th></tr></thead>
          <tbody>{data.map(r => (
            <tr key={r.item_code} data-testid={`stock-age-row-${r.item_code}`}>
              <td className="mono text-blue-700">{r.item_code}</td><td>{r.name}</td>
              <td className="mono">{r.qty}</td><td className="mono text-gray-500">{r.min_stock}</td>
              <td className="mono">{r.age_days}</td>
              <td><span className="text-[11px] uppercase font-medium">{r.bucket}</span></td>
              <td>{r.below_min && <span className="text-amber-700 text-[11px] font-medium">YES</span>}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

const PIE_COLORS = ["#DC2626", "#F59E0B", "#3B82F6", "#10B981", "#8B5CF6", "#6B7280"];

function NCRView({ data }) {
  if (!data.total) return <EmptyState title="No NCRs to analyse" />;
  return (
    <>
      <div className="grid grid-cols-2 gap-4">
        <ChartCard title="NCRs by Severity">
          <ResponsiveContainer width="100%" height={240}>
            <PieChart><Pie data={data.by_severity} dataKey="count" nameKey="severity" cx="50%" cy="50%" outerRadius={80} label>
              {data.by_severity.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
            </Pie><Tooltip /><Legend wrapperStyle={{ fontSize: 11 }} /></PieChart>
          </ResponsiveContainer>
        </ChartCard>
        <ChartCard title="Top Root Causes">
          <ResponsiveContainer width="100%" height={240}>
            <BarChart data={data.by_root_cause.slice(0, 8)} layout="vertical">
              <XAxis type="number" tick={{ fontSize: 11 }} /><YAxis dataKey="cause" type="category" tick={{ fontSize: 10 }} width={140} />
              <Tooltip /><Bar dataKey="count" fill="#DC2626" /></BarChart>
          </ResponsiveContainer>
        </ChartCard>
      </div>
      <div className="card-surface p-4"><div className="text-[13px]">Total: <span className="font-medium mono">{data.total}</span> · Open: <span className="text-red-700 font-medium mono">{data.open}</span></div></div>
    </>
  );
}

function CostView({ data }) {
  if (!data.length) return <EmptyState title="No jobs yet" />;
  return (
    <>
      <ChartCard title="Cost by Job (Material + Labour)">
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={data}>
            <XAxis dataKey="job_no" tick={{ fontSize: 10 }} /><YAxis tick={{ fontSize: 11 }} />
            <Tooltip /><Legend wrapperStyle={{ fontSize: 11 }} />
            <Bar dataKey="material_cost" stackId="a" fill="#3B82F6" name="Material" />
            <Bar dataKey="labour_cost" stackId="a" fill="#10B981" name="Labour" />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>
      <div className="card-surface overflow-hidden">
        <table className="data-table"><thead><tr><th>Job No</th><th>Customer</th><th>Status</th><th>Material</th><th>Labour</th><th>Total</th><th>Progress</th></tr></thead>
          <tbody>{data.map(r => (
            <tr key={r.job_id} data-testid={`cost-row-${r.job_no}`}>
              <td className="mono text-blue-700">{r.job_no}</td><td>{r.customer}</td>
              <td><StatusBadge status={r.status} /></td>
              <td className="mono">₹{(r.material_cost || 0).toLocaleString("en-IN")}</td>
              <td className="mono">₹{(r.labour_cost || 0).toLocaleString("en-IN")}</td>
              <td className="mono font-medium">₹{(r.total_cost || 0).toLocaleString("en-IN")}</td>
              <td className="mono">{r.progress_pct}%</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

function ToolView({ data }) {
  if (!data.length) return <EmptyState title="No instruments registered" />;
  return (
    <div className="card-surface overflow-hidden">
      <table className="data-table"><thead><tr><th>Instrument</th><th>Serial No</th><th>Last Cal</th><th>Next Due</th><th>Status</th><th>Cert Ref</th></tr></thead>
        <tbody>{data.map(r => (
          <tr key={r.id} data-testid={`tool-row-${r.id}`}>
            <td>{r.instrument}</td><td className="mono text-[12px]">{r.instrument_no}</td>
            <td className="mono text-[12px]">{r.last_cal_date || "—"}</td>
            <td className="mono text-[12px]">{r.next_due_date || "—"}</td>
            <td>
              {r.status_calc === "overdue" && <span className="text-red-700 text-[11px] font-medium uppercase">Overdue</span>}
              {r.status_calc === "due_soon" && <span className="text-amber-700 text-[11px] font-medium uppercase">Due Soon</span>}
              {r.status_calc === "ok" && <span className="text-emerald-700 text-[11px] font-medium uppercase">OK</span>}
            </td>
            <td className="mono text-[12px]">{r.certificate_ref || "—"}</td>
          </tr>
        ))}</tbody>
      </table>
    </div>
  );
}
