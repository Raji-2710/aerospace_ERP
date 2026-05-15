import React, { useEffect, useState } from "react";
import { api, formatApiError } from "../lib/api";
import { PageHeader, StatusBadge, Modal, Field, EmptyState } from "../components/UI";
import { Plus } from "lucide-react";

export default function Procurement() {
  const [tab, setTab] = useState("requisitions");
  const [prs, setPrs] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [grns, setGrns] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ items_text: "AL7075 Bar Ø50 x 20kg", urgency: "normal", job_id: "" });
  const [vForm, setVForm] = useState({ name: "", contact_person: "", email: "", phone: "", category: "raw_material" });
  const [vOpen, setVOpen] = useState(false);
  const [err, setErr] = useState("");

  const load = async () => {
    const [p, v, g] = await Promise.all([api.get("/purchase-requisitions"), api.get("/vendors"), api.get("/grns")]);
    setPrs(p.data); setVendors(v.data); setGrns(g.data);
  };
  useEffect(() => { load(); }, []);

  const submitPR = async () => {
    setErr("");
    try {
      const items = form.items_text.split("\n").filter(Boolean).map(s => ({ item: s, qty: 1 }));
      await api.post("/purchase-requisitions", { items, urgency: form.urgency, job_id: form.job_id || null });
      setOpen(false); load();
    } catch (e) { setErr(formatApiError(e.response?.data?.detail)); }
  };

  const submitVendor = async () => {
    try { await api.post("/vendors", vForm); setVOpen(false); setVForm({ name: "", contact_person: "", email: "", phone: "", category: "raw_material" }); load(); } catch {}
  };

  const approvePR = async (id) => { await api.post(`/purchase-requisitions/${id}/approve`, { decision: "approved" }); load(); };

  const createVendorLogin = async (v) => {
    if (!v.email) { alert("Vendor must have an email first."); return; }
    try {
      const { data } = await api.post(`/vendors/${v.id}/create-login`, { email: v.email });
      alert(`Login created.\nEmail: ${data.user.email}\nInitial password: ${data.initial_password}\nShare with the vendor securely.`);
    } catch (e) {
      alert(formatApiError(e.response?.data?.detail) || "Failed to create login");
    }
  };

  return (
    <div data-testid="procurement-page">
      <PageHeader title="Procurement & Outsourcing" subtitle="Stage 8 – PRs, vendor management, vendor POs, GRN tracking." />
      <div className="tab-list">
        {[["requisitions", "Purchase Requisitions"], ["vendors", "Vendors"], ["grns", "GRN / Inward"]].map(([k, l]) => (
          <button key={k} className={`tab-item ${tab === k ? "active" : ""}`} onClick={() => setTab(k)} data-testid={`procurement-tab-${k}`}>{l}</button>
        ))}
      </div>

      {tab === "requisitions" && (
        <>
          <div className="flex justify-end mb-3"><button className="btn-primary flex items-center gap-1.5" onClick={() => setOpen(true)} data-testid="pr-create-btn"><Plus className="w-4 h-4" />New PR</button></div>
          {prs.length === 0 ? <EmptyState title="No requisitions yet" /> : (
            <div className="card-surface overflow-hidden">
              <table className="data-table">
                <thead><tr><th>PR No</th><th>Items</th><th>Urgency</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>{prs.map(p => (
                  <tr key={p.id} data-testid={`pr-row-${p.pr_no}`}>
                    <td className="mono text-blue-700">{p.pr_no}</td>
                    <td className="text-[12px]">{(p.items || []).map(i => i.item).join(", ")}</td>
                    <td className="uppercase text-[11px]">{p.urgency}</td>
                    <td><StatusBadge status={p.status} /></td>
                    <td>{p.status === "pending_approval" && <button className="btn-secondary !py-1" onClick={() => approvePR(p.id)} data-testid={`pr-approve-${p.pr_no}`}>Approve</button>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === "vendors" && (
        <>
          <div className="flex justify-end mb-3"><button className="btn-primary flex items-center gap-1.5" onClick={() => setVOpen(true)} data-testid="vendor-create-btn"><Plus className="w-4 h-4" />New Vendor</button></div>
          {vendors.length === 0 ? <EmptyState title="No vendors yet" /> : (
            <div className="card-surface overflow-hidden">
              <table className="data-table">
                <thead><tr><th>Name</th><th>Contact</th><th>Category</th><th>Score</th><th>Portal Login</th></tr></thead>
                <tbody>{vendors.map(v => (
                  <tr key={v.id} data-testid={`vendor-row-${v.id}`}>
                    <td className="font-medium">{v.name}</td>
                    <td className="text-[12px]">{v.contact_person} · {v.email}</td>
                    <td className="uppercase text-[11px]">{v.category}</td>
                    <td className="mono">{v.performance_score?.toFixed(1)}</td>
                    <td>
                      <button className="btn-secondary !py-1 !text-[11px]" onClick={() => createVendorLogin(v)} data-testid={`vendor-create-login-${v.id}`}>
                        Create login
                      </button>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === "grns" && (
        grns.length === 0 ? <EmptyState title="No GRNs yet" description="GRNs are created on incoming material receipt." /> : (
          <div className="card-surface overflow-hidden">
            <table className="data-table">
              <thead><tr><th>GRN No</th><th>Vendor</th><th>Tag</th><th>Status</th></tr></thead>
              <tbody>{grns.map(g => (
                <tr key={g.id}><td className="mono text-blue-700">{g.grn_no}</td><td>{g.vendor_name}</td><td className="mono text-[11px]">{g.traceability_tag || "—"}</td><td><StatusBadge status={g.status} /></td></tr>
              ))}</tbody>
            </table>
          </div>
        )
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="New Purchase Requisition" testid="pr-modal">
        <Field label="Items (one per line)"><textarea rows="4" className="input-field" value={form.items_text} onChange={e => setForm({...form, items_text: e.target.value})} data-testid="pr-items-input" /></Field>
        <div className="grid grid-cols-2 gap-4 mt-3">
          <Field label="Urgency"><select className="input-field" value={form.urgency} onChange={e => setForm({...form, urgency: e.target.value})} data-testid="pr-urgency-select"><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option></select></Field>
          <Field label="Job ID (optional)"><input className="input-field" value={form.job_id} onChange={e => setForm({...form, job_id: e.target.value})} data-testid="pr-job-input" /></Field>
        </div>
        {err && <div className="text-sm text-red-600 mt-2">{err}</div>}
        <div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" onClick={submitPR} data-testid="pr-submit-btn">Create PR</button></div>
      </Modal>

      <Modal open={vOpen} onClose={() => setVOpen(false)} title="New Vendor" testid="vendor-modal">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Name"><input className="input-field" value={vForm.name} onChange={e => setVForm({...vForm, name: e.target.value})} data-testid="vendor-form-name" /></Field>
          <Field label="Contact Person"><input className="input-field" value={vForm.contact_person} onChange={e => setVForm({...vForm, contact_person: e.target.value})} data-testid="vendor-form-contact" /></Field>
          <Field label="Email"><input className="input-field" value={vForm.email} onChange={e => setVForm({...vForm, email: e.target.value})} data-testid="vendor-form-email" /></Field>
          <Field label="Phone"><input className="input-field" value={vForm.phone} onChange={e => setVForm({...vForm, phone: e.target.value})} data-testid="vendor-form-phone" /></Field>
          <Field label="Category"><select className="input-field" value={vForm.category} onChange={e => setVForm({...vForm, category: e.target.value})} data-testid="vendor-form-category"><option value="raw_material">Raw Material</option><option value="special_process">Special Process</option><option value="tooling">Tooling</option><option value="consumables">Consumables</option></select></Field>
        </div>
        <div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setVOpen(false)}>Cancel</button><button className="btn-primary" onClick={submitVendor} data-testid="vendor-submit-btn">Create</button></div>
      </Modal>
    </div>
  );
}
