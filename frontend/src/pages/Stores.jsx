import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { PageHeader, StatusBadge, Modal, Field, EmptyState } from "../components/UI";
import { Plus, AlertTriangle } from "lucide-react";

export default function Stores() {
  const [tab, setTab] = useState("stock");
  const [stock, setStock] = useState([]);
  const [movs, setMovs] = useState([]);
  const [open, setOpen] = useState(false);
  const [movOpen, setMovOpen] = useState(false);
  const [form, setForm] = useState({ item_code: "", name: "", qty: 0, min_stock: 0, uom: "pcs", location: "" });
  const [movForm, setMovForm] = useState({ item_code: "", qty: 0, type: "issue", notes: "" });

  const load = async () => {
    const [s, m] = await Promise.all([api.get("/stock"), api.get("/stores-movements")]);
    setStock(s.data); setMovs(m.data);
  };
  useEffect(() => { load(); }, []);

  const submitStock = async () => { await api.post("/stock", form); setOpen(false); setForm({ item_code: "", name: "", qty: 0, min_stock: 0, uom: "pcs", location: "" }); load(); };
  const submitMov = async () => { await api.post("/stores-movements", movForm); setMovOpen(false); setMovForm({ item_code: "", qty: 0, type: "issue", notes: "" }); load(); };

  return (
    <div data-testid="stores-page">
      <PageHeader title="Stores & Inventory" subtitle="Stage 10 – Stock levels, issues, returns, reorder alerts." />
      <div className="tab-list">
        <button className={`tab-item ${tab === "stock" ? "active" : ""}`} onClick={() => setTab("stock")} data-testid="stores-tab-stock">Stock</button>
        <button className={`tab-item ${tab === "movements" ? "active" : ""}`} onClick={() => setTab("movements")} data-testid="stores-tab-movements">Movements</button>
      </div>

      {tab === "stock" && (
        <>
          <div className="flex justify-end mb-3"><button className="btn-primary flex items-center gap-1.5" onClick={() => setOpen(true)} data-testid="stock-create-btn"><Plus className="w-4 h-4" />New Item</button></div>
          {stock.length === 0 ? <EmptyState title="No items yet" /> : (
            <div className="card-surface overflow-hidden">
              <table className="data-table">
                <thead><tr><th>Code</th><th>Name</th><th>Qty</th><th>Min</th><th>UoM</th><th>Location</th><th></th></tr></thead>
                <tbody>{stock.map(s => {
                  const low = (s.qty || 0) < (s.min_stock || 0);
                  return (
                    <tr key={s.id} data-testid={`stock-row-${s.item_code}`}>
                      <td className="mono text-blue-700">{s.item_code}</td>
                      <td>{s.name}</td>
                      <td className="mono">{s.qty}</td>
                      <td className="mono text-gray-500">{s.min_stock}</td>
                      <td className="text-[11px] uppercase">{s.uom}</td>
                      <td className="mono text-[12px]">{s.location}</td>
                      <td>{low && <span className="text-amber-600 text-[11px] flex items-center gap-1"><AlertTriangle className="w-3 h-3" />REORDER</span>}</td>
                    </tr>
                  );
                })}</tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === "movements" && (
        <>
          <div className="flex justify-end mb-3"><button className="btn-primary flex items-center gap-1.5" onClick={() => setMovOpen(true)} data-testid="mov-create-btn"><Plus className="w-4 h-4" />New Movement</button></div>
          {movs.length === 0 ? <EmptyState title="No movements yet" /> : (
            <div className="card-surface overflow-hidden">
              <table className="data-table">
                <thead><tr><th>Item</th><th>Type</th><th>Qty</th><th>Ref</th><th>Notes</th><th>Time</th></tr></thead>
                <tbody>{movs.map(m => (
                  <tr key={m.id} data-testid={`mov-row-${m.id}`}>
                    <td className="mono text-blue-700">{m.item_code}</td>
                    <td><StatusBadge status={m.type} /></td>
                    <td className="mono">{m.qty}</td>
                    <td className="text-[12px]">{m.ref_id || "—"}</td>
                    <td className="text-[12px] text-gray-600">{m.notes}</td>
                    <td className="mono text-[11px] text-gray-400">{new Date(m.created_at).toLocaleString("en-IN")}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Add / Update Stock Item">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Item Code"><input className="input-field" value={form.item_code} onChange={e => setForm({...form, item_code: e.target.value})} data-testid="stock-form-code" /></Field>
          <Field label="Name"><input className="input-field" value={form.name} onChange={e => setForm({...form, name: e.target.value})} data-testid="stock-form-name" /></Field>
          <Field label="Qty"><input type="number" className="input-field" value={form.qty} onChange={e => setForm({...form, qty: Number(e.target.value)})} data-testid="stock-form-qty" /></Field>
          <Field label="Min Stock"><input type="number" className="input-field" value={form.min_stock} onChange={e => setForm({...form, min_stock: Number(e.target.value)})} data-testid="stock-form-min" /></Field>
          <Field label="UoM"><input className="input-field" value={form.uom} onChange={e => setForm({...form, uom: e.target.value})} data-testid="stock-form-uom" /></Field>
          <Field label="Location"><input className="input-field" value={form.location} onChange={e => setForm({...form, location: e.target.value})} data-testid="stock-form-loc" /></Field>
        </div>
        <div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" onClick={submitStock} data-testid="stock-submit-btn">Save</button></div>
      </Modal>

      <Modal open={movOpen} onClose={() => setMovOpen(false)} title="New Stock Movement">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Item Code"><input className="input-field" value={movForm.item_code} onChange={e => setMovForm({...movForm, item_code: e.target.value})} data-testid="mov-form-code" /></Field>
          <Field label="Qty"><input type="number" className="input-field" value={movForm.qty} onChange={e => setMovForm({...movForm, qty: Number(e.target.value)})} data-testid="mov-form-qty" /></Field>
          <Field label="Type"><select className="input-field" value={movForm.type} onChange={e => setMovForm({...movForm, type: e.target.value})} data-testid="mov-form-type"><option value="issue">Issue</option><option value="return">Return</option><option value="receive">Receive</option></select></Field>
          <Field label="Notes"><input className="input-field" value={movForm.notes} onChange={e => setMovForm({...movForm, notes: e.target.value})} data-testid="mov-form-notes" /></Field>
        </div>
        <div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setMovOpen(false)}>Cancel</button><button className="btn-primary" onClick={submitMov} data-testid="mov-submit-btn">Save</button></div>
      </Modal>
    </div>
  );
}
