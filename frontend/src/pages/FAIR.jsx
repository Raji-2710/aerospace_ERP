import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { PageHeader, StatusBadge, Modal, Field, EmptyState } from "../components/UI";
import { Plus, CheckCircle2, XCircle } from "lucide-react";

export default function FAIR() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(null);
  const [form, setForm] = useState({ job_id: "", part_no: "", drawing_ref: "", chars_text: "1|Length|100|0.05|0.05|99.98\n2|Diameter|50|0.02|0.02|50.01\n3|Surface Ra|3.2|0.5|0|2.8" });

  const load = async () => { const { data } = await api.get("/fair"); setItems(data); };
  useEffect(() => { load(); }, []);

  const submit = async () => {
    const characteristics = form.chars_text.split("\n").filter(Boolean).map(line => {
      const [no, name, nominal, tol_plus, tol_minus, measured] = line.split("|").map(s => s?.trim());
      return { no: Number(no), name, nominal: Number(nominal), tol_plus: Number(tol_plus), tol_minus: Number(tol_minus), measured: Number(measured), method: "Caliper", instrument: "MIC-001" };
    });
    await api.post("/fair", { job_id: form.job_id, part_no: form.part_no, drawing_ref: form.drawing_ref, characteristics });
    setOpen(false); load();
  };

  const approve = async (id, decision) => {
    await api.post(`/fair/${id}/approve`, { decision });
    load();
    if (active?.id === id) {
      const { data } = await api.get(`/fair`);
      setActive(data.find(x => x.id === id) || null);
    }
  };

  return (
    <div data-testid="fair-page">
      <PageHeader title="FAIR — First Article Inspection" subtitle="Aerospace AS9102-style first-article inspection with characteristic-level pass/fail."
        actions={<button className="btn-primary flex items-center gap-1.5" onClick={() => setOpen(true)} data-testid="fair-create-btn"><Plus className="w-4 h-4" />New FAIR</button>} />

      {items.length === 0 ? <EmptyState title="No FAIR reports yet" /> : (
        <div className="card-surface overflow-hidden">
          <table className="data-table">
            <thead><tr><th>FAIR No</th><th>Part No</th><th>Drawing</th><th>Chars</th><th>Overall</th><th>Status</th></tr></thead>
            <tbody>{items.map(f => (
              <tr key={f.id} className="cursor-pointer" onClick={() => setActive(f)} data-testid={`fair-row-${f.fair_no}`}>
                <td className="mono text-blue-700 font-medium">{f.fair_no}</td>
                <td>{f.part_no}</td>
                <td className="mono text-[12px]">{f.drawing_ref || "—"}</td>
                <td className="mono text-[12px]">{f.characteristics?.length || 0}</td>
                <td>
                  {f.overall_result === "OK" && <span className="inline-flex items-center gap-1 text-emerald-700 text-[11px] font-medium"><CheckCircle2 className="w-3 h-3" />ACCEPTED</span>}
                  {f.overall_result === "NOK" && <span className="inline-flex items-center gap-1 text-red-700 text-[11px] font-medium"><XCircle className="w-3 h-3" />REJECTED</span>}
                  {f.overall_result === "PENDING" && <span className="text-[11px] text-gray-500">PENDING</span>}
                </td>
                <td><StatusBadge status={f.status} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="New FAIR" testid="fair-modal">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Job ID"><input className="input-field" value={form.job_id} onChange={e => setForm({...form, job_id: e.target.value})} data-testid="fair-form-job" /></Field>
          <Field label="Part No"><input className="input-field" value={form.part_no} onChange={e => setForm({...form, part_no: e.target.value})} data-testid="fair-form-part" /></Field>
          <Field label="Drawing Ref"><input className="input-field" value={form.drawing_ref} onChange={e => setForm({...form, drawing_ref: e.target.value})} data-testid="fair-form-drawing" /></Field>
        </div>
        <div className="mt-3">
          <Field label="Characteristics (no | name | nominal | tol+ | tol- | measured)">
            <textarea rows="6" className="input-field mono text-[12px]" value={form.chars_text} onChange={e => setForm({...form, chars_text: e.target.value})} data-testid="fair-form-chars" />
          </Field>
        </div>
        <div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" onClick={submit} data-testid="fair-submit-btn">Create FAIR</button></div>
      </Modal>

      <Modal open={!!active} onClose={() => setActive(null)} title={active?.fair_no || ""} testid="fair-detail-modal">
        {active && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3 text-[13px] pb-3 border-b border-gray-200">
              <div><div className="label-field">Part</div>{active.part_no}</div>
              <div><div className="label-field">Drawing</div><span className="mono">{active.drawing_ref || "—"}</span></div>
              <div><div className="label-field">Overall</div>{active.overall_result === "OK" ? <span className="text-emerald-700 font-medium">ACCEPTED</span> : active.overall_result === "NOK" ? <span className="text-red-700 font-medium">REJECTED</span> : "PENDING"}</div>
            </div>
            <table className="data-table">
              <thead><tr><th>#</th><th>Characteristic</th><th>Nominal</th><th>+ / -</th><th>Measured</th><th>Result</th></tr></thead>
              <tbody>{(active.characteristics || []).map((c, i) => (
                <tr key={i}>
                  <td className="mono">{c.no}</td>
                  <td>{c.name}</td>
                  <td className="mono">{c.nominal}</td>
                  <td className="mono text-[12px]">+{c.tol_plus} / -{c.tol_minus}</td>
                  <td className="mono">{c.measured}</td>
                  <td>{c.result === "OK" ? <span className="text-emerald-700 text-[11px] font-medium">OK</span> : <span className="text-red-700 text-[11px] font-medium">NOK</span>}</td>
                </tr>
              ))}</tbody>
            </table>
            <div className="flex gap-2 pt-2 border-t border-gray-200">
              <button className="btn-primary" onClick={() => approve(active.id, "approved")} data-testid="fair-approve-btn">QC Sign-off</button>
              <button className="btn-secondary" onClick={() => approve(active.id, "rejected")} data-testid="fair-reject-btn">Reject</button>
              <a className="btn-secondary" href={`${process.env.REACT_APP_BACKEND_URL}/api/print/fair/${active.id}`} target="_blank" rel="noreferrer" data-testid="fair-print-btn">Print / PDF</a>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
