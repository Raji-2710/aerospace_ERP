import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { PageHeader, StatusBadge, EmptyState } from "../components/UI";

function SimpleList({ title, subtitle, endpoint, columns, testid }) {
  const [items, setItems] = useState([]);
  useEffect(() => { (async () => { const { data } = await api.get(endpoint); setItems(data); })(); }, [endpoint]);
  return (
    <div data-testid={testid}>
      <PageHeader title={title} subtitle={subtitle} />
      {items.length === 0 ? <EmptyState title={`No ${title.toLowerCase()}`} /> : (
        <div className="card-surface overflow-hidden">
          <table className="data-table">
            <thead><tr>{columns.map(c => <th key={c.key}>{c.label}</th>)}</tr></thead>
            <tbody>{items.map(it => (
              <tr key={it.id} data-testid={`${testid}-row-${it.id}`}>{columns.map(c => <td key={c.key}>{c.render ? c.render(it[c.key], it) : (it[c.key] ?? "—")}</td>)}</tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function Production() {
  return <SimpleList title="Production" subtitle="Stage 12 – Shopfloor job cards, route cards, operations."
    endpoint="/production-jobs" testid="production-page"
    columns={[
      { key: "id", label: "Prod ID", render: v => <span className="mono text-[12px]">{v.slice(0, 8)}</span> },
      { key: "job_id", label: "Job ID", render: v => <span className="mono text-[12px]">{(v || "—").slice(0, 8)}</span> },
      { key: "operator_id", label: "Operator", render: v => <span className="mono text-[12px]">{(v || "—").slice(0, 8)}</span> },
      { key: "machine_id", label: "Machine", render: v => <span className="mono text-[12px]">{(v || "—").slice(0, 8)}</span> },
      { key: "status", label: "Status", render: v => <StatusBadge status={v} /> },
    ]} />;
}

export function Machines() {
  return <SimpleList title="Machines & Calibration" subtitle="Stage 11 – Machine health, maintenance, calibration."
    endpoint="/machines" testid="machines-page"
    columns={[
      { key: "name", label: "Machine" },
      { key: "type", label: "Type" },
      { key: "utilization_pct", label: "Utilization", render: v => <div className="flex items-center gap-2"><div className="w-20 h-1.5 bg-gray-100 rounded"><div className="h-1.5 bg-blue-600 rounded" style={{ width: `${v || 0}%` }} /></div><span className="mono text-[11px]">{v}%</span></div> },
      { key: "next_maintenance", label: "Next PM", render: v => <span className="mono text-[12px]">{v || "—"}</span> },
      { key: "status", label: "Status", render: v => <StatusBadge status={v} /> },
    ]} />;
}

export function Accounts() {
  const [tab, setTab] = useState("invoices");
  const [inv, setInv] = useState([]);
  const [vb, setVb] = useState([]);
  useEffect(() => { (async () => { const [i, v] = await Promise.all([api.get("/invoices"), api.get("/vendor-bills")]); setInv(i.data); setVb(v.data); })(); }, []);
  return (
    <div data-testid="accounts-page">
      <PageHeader title="Accounts" subtitle="Customer invoices, vendor bills, receivables and payables." />
      <div className="tab-list">
        <button className={`tab-item ${tab === "invoices" ? "active" : ""}`} onClick={() => setTab("invoices")} data-testid="acc-tab-inv">Customer Invoices</button>
        <button className={`tab-item ${tab === "bills" ? "active" : ""}`} onClick={() => setTab("bills")} data-testid="acc-tab-bills">Vendor Bills</button>
      </div>
      {tab === "invoices" && (inv.length === 0 ? <EmptyState title="No invoices" /> : (
        <div className="card-surface overflow-hidden"><table className="data-table">
          <thead><tr><th>Invoice</th><th>Customer</th><th>Amount</th><th>Due</th><th>Status</th></tr></thead>
          <tbody>{inv.map(i => <tr key={i.id}><td className="mono text-blue-700">{i.invoice_no}</td><td>{i.customer}</td><td className="mono">₹{(i.amount || 0).toLocaleString("en-IN")}</td><td className="mono">{i.due_date || "—"}</td><td><StatusBadge status={i.status} /></td></tr>)}</tbody>
        </table></div>
      ))}
      {tab === "bills" && (vb.length === 0 ? <EmptyState title="No vendor bills" /> : (
        <div className="card-surface overflow-hidden"><table className="data-table">
          <thead><tr><th>Bill</th><th>Vendor</th><th>Amount</th><th>Due</th><th>Status</th></tr></thead>
          <tbody>{vb.map(b => <tr key={b.id}><td className="mono text-blue-700">{b.bill_no}</td><td>{b.vendor_name}</td><td className="mono">₹{(b.amount || 0).toLocaleString("en-IN")}</td><td className="mono">{b.due_date || "—"}</td><td><StatusBadge status={b.status} /></td></tr>)}</tbody>
        </table></div>
      ))}
    </div>
  );
}

export function Documents() {
  return <SimpleList title="Document Control" subtitle="Centralised storage with revision control and approval."
    endpoint="/documents" testid="documents-page"
    columns={[
      { key: "name", label: "Document" },
      { key: "doc_type", label: "Type", render: v => <span className="text-[11px] uppercase">{v}</span> },
      { key: "entity_type", label: "Entity", render: v => <span className="text-[11px] uppercase">{v || "—"}</span> },
      { key: "revision", label: "Rev", render: v => <span className="mono text-[12px] bg-gray-100 px-1.5 rounded">{v}</span> },
      { key: "uploaded_by_name", label: "Uploaded By" },
      { key: "status", label: "Status", render: v => <StatusBadge status={v} /> },
    ]} />;
}

export function Feedback() {
  return <SimpleList title="Customer Feedback" subtitle="Stage 16 – Feedback log, CAPA, lessons learned."
    endpoint="/feedbacks" testid="feedback-page"
    columns={[
      { key: "customer", label: "Customer" },
      { key: "rating", label: "Rating", render: v => "★".repeat(v) + "☆".repeat(5 - v) },
      { key: "delivery_perf", label: "Delivery" },
      { key: "quality_perf", label: "Quality" },
      { key: "comments", label: "Comments", render: v => <span className="text-[12px] text-gray-600 max-w-md truncate inline-block">{v}</span> },
    ]} />;
}
