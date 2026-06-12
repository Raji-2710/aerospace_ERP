import React, { useEffect, useState } from "react";
import { api, formatApiError } from "../lib/api";
import { PageHeader, StatusBadge, Modal, Field, EmptyState } from "../components/UI";
import QrScanner from "../components/QrScanner";
import { Plus, Lock, Unlock, GitBranch, AlertCircle } from "lucide-react";

export default function Lots() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ lot_no: "", item_code: "", item_name: "", qty: 0, uom: "kg", source_type: "grn", location: "" });
  const [active, setActive] = useState(null);
  const [genealogy, setGenealogy] = useState(null);
  const [holdReason, setHoldReason] = useState("");
  const [err, setErr] = useState("");

  const load = async () => { const { data } = await api.get("/lots"); setItems(data); };
  useEffect(() => { load(); }, []);

  const submit = async () => {
    setErr("");
    try { await api.post("/lots", form); setOpen(false); setForm({ lot_no: "", item_code: "", item_name: "", qty: 0, uom: "kg", source_type: "grn", location: "" }); load(); }
    catch (e) { setErr(formatApiError(e.response?.data?.detail)); }
  };

  const openGenealogy = async (lot) => {
    setActive(lot);
    const { data } = await api.get(`/lots/${lot.id}/genealogy`);
    setGenealogy(data);
  };

  const hold = async (lot) => {
    const reason = prompt("Hold reason?", "Awaiting inspection");
    if (reason === null) return;
    await api.post(`/lots/${lot.id}/hold`, { reason });
    load();
  };
  const release = async (lot) => {
    await api.post(`/lots/${lot.id}/release`, { notes: "Released after inspection" });
    load();
    if (active?.id === lot.id) openGenealogy(lot);
  };

  return (
    <div data-testid="lots-page">
      <PageHeader title="Lots & Traceability" subtitle="Forward & backward genealogy, QC hold/release, MTC linkage."
        actions={<div className="flex gap-2"><QrScanner onResult={(r) => r.entity === "lot" && openGenealogy(r.data)} /><button className="btn-primary flex items-center gap-1.5" onClick={() => setOpen(true)} data-testid="lot-create-btn"><Plus className="w-4 h-4" />New Lot</button></div>} />

      {items.length === 0 ? <EmptyState title="No lots yet" /> : (
        <div className="card-surface overflow-hidden">
          <table className="data-table">
            <thead><tr><th>Lot No</th><th>Item</th><th>Qty</th><th>Source</th><th>Location</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>{items.map(l => (
              <tr key={l.id} data-testid={`lot-row-${l.lot_no}`}>
                <td>
                  <button className="mono text-blue-700 font-medium hover:underline flex items-center gap-1" onClick={() => openGenealogy(l)} data-testid={`lot-open-${l.lot_no}`}>
                    <GitBranch className="w-3 h-3" />{l.lot_no}
                  </button>
                </td>
                <td><div className="font-medium text-[13px]">{l.item_name || l.item_code}</div><div className="text-[11px] text-gray-500 mono">{l.item_code}</div></td>
                <td className="mono">{l.qty} <span className="text-gray-400">{l.uom}</span></td>
                <td className="text-[11px] uppercase">{l.source_type}</td>
                <td className="mono text-[12px]">{l.location || "—"}</td>
                <td>
                  <StatusBadge status={l.status} />
                  {l.qc_hold && <span className="ml-2 inline-flex items-center gap-1 text-[10px] text-red-700 font-medium"><Lock className="w-3 h-3" />HOLD</span>}
                </td>
                <td>
                  {l.qc_hold
                    ? <button className="btn-secondary !py-1 !text-[11px] flex items-center gap-1" onClick={() => release(l)} data-testid={`lot-release-${l.lot_no}`}><Unlock className="w-3 h-3" />Release</button>
                    : <button className="btn-secondary !py-1 !text-[11px] flex items-center gap-1" onClick={() => hold(l)} data-testid={`lot-hold-${l.lot_no}`}><Lock className="w-3 h-3" />Hold</button>}
                </td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="New Lot" testid="lot-create-modal">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Lot No"><input className="input-field" value={form.lot_no} onChange={e => setForm({...form, lot_no: e.target.value})} data-testid="lot-form-no" /></Field>
          <Field label="Source"><select className="input-field" value={form.source_type} onChange={e => setForm({...form, source_type: e.target.value})} data-testid="lot-form-src"><option value="grn">GRN (Raw Material)</option><option value="production">Production Output</option><option value="manual">Manual</option></select></Field>
          <Field label="Item Code"><input className="input-field" value={form.item_code} onChange={e => setForm({...form, item_code: e.target.value})} data-testid="lot-form-item-code" /></Field>
          <Field label="Item Name"><input className="input-field" value={form.item_name} onChange={e => setForm({...form, item_name: e.target.value})} data-testid="lot-form-item-name" /></Field>
          <Field label="Qty"><input type="number" className="input-field" value={form.qty} onChange={e => setForm({...form, qty: Number(e.target.value)})} data-testid="lot-form-qty" /></Field>
          <Field label="UoM"><input className="input-field" value={form.uom} onChange={e => setForm({...form, uom: e.target.value})} data-testid="lot-form-uom" /></Field>
          <Field label="Location"><input className="input-field" value={form.location} onChange={e => setForm({...form, location: e.target.value})} data-testid="lot-form-loc" /></Field>
        </div>
        {err && <div className="text-sm text-red-600 mt-3">{err}</div>}
        <div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" onClick={submit} data-testid="lot-submit-btn">Create Lot</button></div>
      </Modal>

      <Modal open={!!active} onClose={() => { setActive(null); setGenealogy(null); }} title={active ? `Genealogy · ${active.lot_no}` : ""} testid="lot-genealogy-modal">
        {genealogy && <GenealogyView g={genealogy} />}
      </Modal>
    </div>
  );
}

function LotChip({ lot, depth = 0 }) {
  return (
    <div className="border border-gray-200 rounded-md p-2 bg-white" style={{ marginLeft: depth * 16 }}>
      <div className="flex items-center justify-between">
        <span className="mono text-[12px] font-medium text-blue-700">{lot.lot_no}</span>
        <StatusBadge status={lot.status} />
      </div>
      <div className="text-[11px] text-gray-600">{lot.item_name || lot.item_code} · <span className="mono">{lot.qty} {lot.uom}</span></div>
    </div>
  );
}

function renderTree(nodes, depth = 0, key = "descendants") {
  return (nodes || []).map((n) => (
    <div key={n.id} className="space-y-1.5 mt-1.5">
      <LotChip lot={n} depth={depth} />
      {renderTree(n[key], depth + 1, key)}
    </div>
  ));
}

function GenealogyView({ g }) {
  return (
    <div className="space-y-4 text-[13px]">
      <div className="grid grid-cols-2 gap-3 pb-3 border-b border-gray-200">
        <div><div className="label-field">Item</div>{g.lot.item_name || g.lot.item_code}</div>
        <div><div className="label-field">Qty</div><span className="mono">{g.lot.qty} {g.lot.uom}</span></div>
        <div><div className="label-field">Source</div><span className="uppercase text-[11px]">{g.lot.source_type}</span></div>
        <div><div className="label-field">Location</div><span className="mono">{g.lot.location || "—"}</span></div>
      </div>

      <div>
        <div className="h-card-title mb-2">↖ Ancestors (where this came from)</div>
        {g.ancestors.length === 0 ? <div className="text-[12px] text-gray-500">No parent lots — original input.</div> :
          <div className="space-y-1">{renderTree(g.ancestors, 0, "ancestors")}</div>}
      </div>

      <div>
        <div className="h-card-title mb-2">↘ Descendants (where this material went)</div>
        {g.descendants.length === 0 ? <div className="text-[12px] text-gray-500">Not consumed further yet.</div> :
          <div className="space-y-1">{renderTree(g.descendants, 0, "descendants")}</div>}
      </div>

      <div>
        <div className="h-card-title mb-2">Movements</div>
        {g.movements.length === 0 ? <div className="text-[12px] text-gray-500">No movements logged.</div> :
          <table className="data-table"><thead><tr><th>Time</th><th>Type</th><th>Qty</th><th>Job / Op</th><th>Notes</th></tr></thead>
            <tbody>{g.movements.map(m => (
              <tr key={m.id}>
                <td className="mono text-[11px]">{new Date(m.created_at).toLocaleString("en-IN")}</td>
                <td><StatusBadge status={m.type} /></td>
                <td className="mono">{m.qty}</td>
                <td className="mono text-[11px]">{(m.job_id || "—").slice(0, 8)} · Op-{m.operation_no || "—"}</td>
                <td className="text-[12px] text-gray-600">{m.notes}</td>
              </tr>
            ))}</tbody>
          </table>
        }
      </div>
    </div>
  );
}
