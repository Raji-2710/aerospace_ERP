import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { PageHeader, StatusBadge, Modal, Field, EmptyState } from "../components/UI";
import { Plus, CheckCircle2 } from "lucide-react";

export default function Dispatch() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState({ dispatch_no: "", customer: "", job_id: "", qc_clearance: false, stores_clearance: false, packing_verified: false });

  const load = async () => { const { data } = await api.get("/dispatches"); setItems(data); };
  useEffect(() => { load(); }, []);

  const submit = async () => { await api.post("/dispatches", form); setOpen(false); load(); };
  const approve = async (decision) => { await api.post(`/dispatches/${detail.id}/approve`, { decision }); setDetail(null); load(); };

  return (
    <div data-testid="dispatch-page">
      <PageHeader title="Stores Handover & Dispatch" subtitle="Stage 15 – Final dispatch, requires QC + Stores + Director sign-off."
        actions={<button className="btn-primary flex items-center gap-1.5" onClick={() => setOpen(true)} data-testid="dispatch-create-btn"><Plus className="w-4 h-4" />New Dispatch</button>} />

      {items.length === 0 ? <EmptyState title="No dispatches yet" /> : (
        <div className="card-surface overflow-hidden">
          <table className="data-table">
            <thead><tr><th>Dispatch No</th><th>Customer</th><th>QC</th><th>Stores</th><th>Packing</th><th>Status</th></tr></thead>
            <tbody>{items.map(d => (
              <tr key={d.id} className="cursor-pointer" onClick={() => setDetail(d)} data-testid={`dispatch-row-${d.dispatch_no}`}>
                <td className="mono text-blue-700">{d.dispatch_no}</td>
                <td>{d.customer}</td>
                <td>{d.qc_clearance ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <span className="text-gray-300">—</span>}</td>
                <td>{d.stores_clearance ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <span className="text-gray-300">—</span>}</td>
                <td>{d.packing_verified ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <span className="text-gray-300">—</span>}</td>
                <td><StatusBadge status={d.status} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="New Dispatch">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Dispatch No"><input className="input-field" value={form.dispatch_no} onChange={e => setForm({...form, dispatch_no: e.target.value})} data-testid="dispatch-form-no" /></Field>
          <Field label="Customer"><input className="input-field" value={form.customer} onChange={e => setForm({...form, customer: e.target.value})} data-testid="dispatch-form-customer" /></Field>
          <Field label="Job ID"><input className="input-field" value={form.job_id} onChange={e => setForm({...form, job_id: e.target.value})} data-testid="dispatch-form-job" /></Field>
        </div>
        <div className="flex gap-4 mt-3 text-[13px]">
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.qc_clearance} onChange={e => setForm({...form, qc_clearance: e.target.checked})} data-testid="dispatch-qc-check" />QC Cleared</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.stores_clearance} onChange={e => setForm({...form, stores_clearance: e.target.checked})} data-testid="dispatch-stores-check" />Stores Cleared</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={form.packing_verified} onChange={e => setForm({...form, packing_verified: e.target.checked})} data-testid="dispatch-packing-check" />Packing Verified</label>
        </div>
        <div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" onClick={submit} data-testid="dispatch-submit-btn">Create</button></div>
      </Modal>

      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail?.dispatch_no || ""}>
        {detail && (
          <div className="space-y-3 text-[13px]">
            <div><span className="label-field">Customer</span>{detail.customer}</div>
            <div className="flex gap-3">
              <div className={`px-2 py-1 rounded text-[11px] uppercase ${detail.qc_clearance ? "bg-emerald-50 text-emerald-700" : "bg-gray-50 text-gray-400"}`}>QC {detail.qc_clearance ? "✓" : "—"}</div>
              <div className={`px-2 py-1 rounded text-[11px] uppercase ${detail.stores_clearance ? "bg-emerald-50 text-emerald-700" : "bg-gray-50 text-gray-400"}`}>Stores {detail.stores_clearance ? "✓" : "—"}</div>
              <div className={`px-2 py-1 rounded text-[11px] uppercase ${detail.packing_verified ? "bg-emerald-50 text-emerald-700" : "bg-gray-50 text-gray-400"}`}>Packing {detail.packing_verified ? "✓" : "—"}</div>
            </div>
            <div className="flex gap-2 pt-2 border-t border-gray-200">
              <button className="btn-primary" onClick={() => approve("approved")} data-testid="dispatch-approve-btn">Director Approve</button>
              <button className="btn-secondary" onClick={() => approve("rejected")} data-testid="dispatch-reject-btn">Reject</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
