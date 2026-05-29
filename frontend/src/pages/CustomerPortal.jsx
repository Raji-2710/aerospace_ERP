import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { PageHeader, StatusBadge, Modal, Field, EmptyState } from "../components/UI";
import { Plus } from "lucide-react";

export default function CustomerPortal() {
  const [tab, setTab] = useState("rfqs");
  const [rfqs, setRfqs] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ requirement_summary: "", drawing_refs: "", priority: "normal", due_date: "" });
  const [msg, setMsg] = useState("");

  const load = async () => {
    const [r, j] = await Promise.all([api.get("/customer-portal/rfqs"), api.get("/customer-portal/jobs")]);
    setRfqs(r.data); setJobs(j.data);
  };
  useEffect(() => { load(); }, []);

  const submit = async () => {
    await api.post("/customer-portal/rfqs", { ...form, drawing_refs: form.drawing_refs.split(",").map(s => s.trim()).filter(Boolean) });
    setOpen(false); setForm({ requirement_summary: "", drawing_refs: "", priority: "normal", due_date: "" });
    setMsg("RFQ submitted. Our team will review feasibility shortly.");
    setTimeout(() => setMsg(""), 4000);
    load();
  };

  return (
    <div data-testid="customer-portal-page">
      <PageHeader title="Welcome" subtitle="Submit new RFQs and track your orders end-to-end." />
      {msg && <div className="mb-3 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2" data-testid="customer-msg">{msg}</div>}

      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="kpi-tile"><div className="kpi-label">Open RFQs</div><div className="kpi-value text-amber-600">{rfqs.filter(r => !["closed", "rejected"].includes(r.status)).length}</div></div>
        <div className="kpi-tile"><div className="kpi-label">Active Orders</div><div className="kpi-value text-blue-600">{jobs.filter(j => !["completed", "cancelled"].includes(j.status)).length}</div></div>
        <div className="kpi-tile"><div className="kpi-label">Completed</div><div className="kpi-value text-emerald-600">{jobs.filter(j => j.status === "completed").length}</div></div>
      </div>

      <div className="tab-list">
        <button className={`tab-item ${tab === "rfqs" ? "active" : ""}`} onClick={() => setTab("rfqs")} data-testid="customer-tab-rfqs">My RFQs</button>
        <button className={`tab-item ${tab === "jobs" ? "active" : ""}`} onClick={() => setTab("jobs")} data-testid="customer-tab-jobs">Active Orders</button>
      </div>

      {tab === "rfqs" && (
        <>
          <div className="flex justify-end mb-3">
            <button className="btn-primary flex items-center gap-1.5" onClick={() => setOpen(true)} data-testid="customer-new-rfq-btn"><Plus className="w-4 h-4" />Submit RFQ</button>
          </div>
          {rfqs.length === 0 ? <EmptyState title="No RFQs yet" description="Submit your first RFQ above." /> : (
            <div className="card-surface overflow-hidden">
              <table className="data-table">
                <thead><tr><th>RFQ No</th><th>Summary</th><th>Priority</th><th>Submitted</th><th>Status</th></tr></thead>
                <tbody>{rfqs.map(r => (
                  <tr key={r.id} data-testid={`customer-rfq-row-${r.rfq_no}`}>
                    <td className="mono text-blue-700 font-medium">{r.rfq_no}</td>
                    <td className="text-[12px] max-w-md truncate">{r.requirement_summary}</td>
                    <td className="text-[11px] uppercase">{r.priority}</td>
                    <td className="mono text-[12px]">{r.created_at?.slice(0, 10)}</td>
                    <td><StatusBadge status={r.status} /></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === "jobs" && (
        jobs.length === 0 ? <EmptyState title="No orders yet" /> : (
          <div className="card-surface overflow-hidden">
            <table className="data-table">
              <thead><tr><th>Job No</th><th>Description</th><th>Due</th><th>Progress</th><th>Status</th></tr></thead>
              <tbody>{jobs.map(j => (
                <tr key={j.id} data-testid={`customer-job-row-${j.job_no}`}>
                  <td className="mono text-blue-700">{j.job_no}</td>
                  <td className="text-[12px]">{j.description}</td>
                  <td className="mono text-[12px]">{j.due_date || "—"}</td>
                  <td><div className="flex items-center gap-2"><div className="w-24 h-1.5 bg-gray-100 rounded"><div className="h-1.5 bg-blue-600 rounded" style={{ width: `${j.progress_pct || 0}%` }} /></div><span className="mono text-[11px]">{j.progress_pct || 0}%</span></div></td>
                  <td><StatusBadge status={j.status} /></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        )
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Submit New RFQ" testid="customer-rfq-modal">
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2"><Field label="Requirement Summary"><textarea rows="4" className="input-field" value={form.requirement_summary} onChange={e => setForm({...form, requirement_summary: e.target.value})} placeholder="Material grade, qty, tolerances, special processes…" data-testid="customer-rfq-summary" /></Field></div>
          <div className="col-span-2"><Field label="Drawing References (comma separated)"><input className="input-field" value={form.drawing_refs} onChange={e => setForm({...form, drawing_refs: e.target.value})} data-testid="customer-rfq-drawings" /></Field></div>
          <Field label="Priority"><select className="input-field" value={form.priority} onChange={e => setForm({...form, priority: e.target.value})} data-testid="customer-rfq-priority"><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></Field>
          <Field label="Required By"><input type="date" className="input-field" value={form.due_date} onChange={e => setForm({...form, due_date: e.target.value})} data-testid="customer-rfq-due" /></Field>
        </div>
        <div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" onClick={submit} data-testid="customer-rfq-submit">Submit RFQ</button></div>
      </Modal>
    </div>
  );
}

export function CustomerDispatches() {
  const [items, setItems] = useState([]);
  useEffect(() => { api.get("/customer-portal/dispatches").then(({ data }) => setItems(data)); }, []);
  return (
    <div data-testid="customer-dispatches-page">
      <PageHeader title="Dispatches" subtitle="All your dispatched orders." />
      {items.length === 0 ? <EmptyState title="No dispatches yet" /> : (
        <div className="card-surface overflow-hidden"><table className="data-table">
          <thead><tr><th>Dispatch No</th><th>Items</th><th>QC</th><th>Status</th></tr></thead>
          <tbody>{items.map(d => (
            <tr key={d.id}><td className="mono text-blue-700">{d.dispatch_no}</td>
              <td className="text-[12px]">{(d.items || []).map(i => i.description).join(", ")}</td>
              <td>{d.qc_clearance ? "✓" : "—"}</td>
              <td><StatusBadge status={d.status} /></td></tr>
          ))}</tbody></table></div>
      )}
    </div>
  );
}

export function CustomerInvoices() {
  const [items, setItems] = useState([]);
  useEffect(() => { api.get("/customer-portal/invoices").then(({ data }) => setItems(data)); }, []);
  return (
    <div data-testid="customer-invoices-page">
      <PageHeader title="Invoices" subtitle="All your invoices and payment status." />
      {items.length === 0 ? <EmptyState title="No invoices yet" /> : (
        <div className="card-surface overflow-hidden"><table className="data-table">
          <thead><tr><th>Invoice No</th><th>Amount</th><th>Due</th><th>Paid</th><th>Status</th></tr></thead>
          <tbody>{items.map(i => (
            <tr key={i.id}><td className="mono text-blue-700">{i.invoice_no}</td>
              <td className="mono">₹{(i.amount || 0).toLocaleString("en-IN")}</td>
              <td className="mono text-[12px]">{i.due_date || "—"}</td>
              <td className="mono">₹{(i.paid_amount || 0).toLocaleString("en-IN")}</td>
              <td><StatusBadge status={i.status} /></td></tr>
          ))}</tbody></table></div>
      )}
    </div>
  );
}
