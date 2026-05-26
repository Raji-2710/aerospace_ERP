import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { PageHeader, StatusBadge, Modal, Field, EmptyState } from "../components/UI";
import { Plus, Play, CheckCircle2 } from "lucide-react";

export default function RouteCards() {
  const [items, setItems] = useState([]);
  const [active, setActive] = useState(null);
  const [logs, setLogs] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ job_id: "", part_no: "", qty_order: 0, ops_text: "10|Saw cut|BANDSAW-01|5\n20|Turn|CNC-VMC-01|22\n30|Mill|CNC-VMC-01|35" });

  const load = async () => { const { data } = await api.get("/route-cards"); setItems(data); };
  useEffect(() => { load(); }, []);

  const submit = async () => {
    const operations = form.ops_text.split("\n").filter(Boolean).map(line => {
      const [op_no, operation, machine, std_time_min] = line.split("|").map(s => s?.trim());
      return { op_no: Number(op_no), operation, machine, std_time_min: Number(std_time_min || 0), status: "pending" };
    });
    await api.post("/route-cards", { job_id: form.job_id, part_no: form.part_no, qty_order: Number(form.qty_order), operations });
    setOpen(false); load();
  };

  const release = async (rc) => {
    await api.post(`/route-cards/${rc.id}/release`, { decision: "approved" });
    load();
  };

  const openCard = async (rc) => {
    setActive(rc);
    const { data } = await api.get(`/operation-logs?route_card_id=${rc.id}`);
    setLogs(data);
  };

  const logOp = async (op, status) => {
    const qty_ok = status === "completed" ? Number(prompt("Qty OK?", "10") || 0) : 0;
    const qty_rej = status === "completed" ? Number(prompt("Qty rejected?", "0") || 0) : 0;
    await api.post("/operation-logs", {
      route_card_id: active.id, job_id: active.job_id,
      op_no: op.op_no, operation: op.operation, machine_id: op.machine,
      status, qty_ok, qty_rej,
      end_ts: status === "completed" ? new Date().toISOString() : null,
    });
    // Mark op status on route card
    const updated = active.operations.map(o => o.op_no === op.op_no ? { ...o, status } : o);
    await api.patch(`/route-cards/${active.id}`, { operations: updated });
    openCard({ ...active, operations: updated });
    load();
  };

  return (
    <div data-testid="routecards-page">
      <PageHeader title="Route Cards & Operations" subtitle="Job-level operation sequencing, status, shopfloor logging."
        actions={<button className="btn-primary flex items-center gap-1.5" onClick={() => setOpen(true)} data-testid="rc-create-btn"><Plus className="w-4 h-4" />New Route Card</button>} />

      {items.length === 0 ? <EmptyState title="No route cards yet" /> : (
        <div className="card-surface overflow-hidden">
          <table className="data-table">
            <thead><tr><th>Card No</th><th>Part No</th><th>Qty</th><th>Operations</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>{items.map(rc => {
              const total = rc.operations?.length || 0;
              const done = rc.operations?.filter(o => o.status === "completed").length || 0;
              return (
                <tr key={rc.id} data-testid={`rc-row-${rc.card_no}`}>
                  <td><button className="mono text-blue-700 font-medium hover:underline" onClick={() => openCard(rc)} data-testid={`rc-open-${rc.card_no}`}>{rc.card_no}</button></td>
                  <td>{rc.part_no}</td>
                  <td className="mono">{rc.qty_order}</td>
                  <td>
                    <div className="flex items-center gap-2"><span className="mono text-[12px]">{done}/{total}</span>
                      <div className="w-24 h-1.5 bg-gray-100 rounded"><div className="h-1.5 bg-blue-600 rounded" style={{ width: `${total ? (done / total) * 100 : 0}%` }} /></div>
                    </div>
                  </td>
                  <td><StatusBadge status={rc.status} /></td>
                  <td>{rc.status === "draft" && <button className="btn-secondary !py-1 !text-[11px]" onClick={() => release(rc)} data-testid={`rc-release-${rc.card_no}`}>Release</button>}</td>
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="New Route Card" testid="rc-modal">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Job ID"><input className="input-field" value={form.job_id} onChange={e => setForm({...form, job_id: e.target.value})} data-testid="rc-form-job" /></Field>
          <Field label="Part No"><input className="input-field" value={form.part_no} onChange={e => setForm({...form, part_no: e.target.value})} data-testid="rc-form-part" /></Field>
          <Field label="Qty Order"><input type="number" className="input-field" value={form.qty_order} onChange={e => setForm({...form, qty_order: Number(e.target.value)})} data-testid="rc-form-qty" /></Field>
        </div>
        <div className="mt-3">
          <Field label="Operations (op_no | operation | machine | std_min, one per line)">
            <textarea rows="6" className="input-field mono text-[12px]" value={form.ops_text} onChange={e => setForm({...form, ops_text: e.target.value})} data-testid="rc-form-ops" />
          </Field>
        </div>
        <div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" onClick={submit} data-testid="rc-submit-btn">Create</button></div>
      </Modal>

      <Modal open={!!active} onClose={() => { setActive(null); setLogs([]); }} title={active?.card_no || ""} testid="rc-detail-modal">
        {active && (
          <div className="space-y-4">
            <div className="text-[13px] grid grid-cols-3 gap-3 pb-3 border-b border-gray-200">
              <div><div className="label-field">Part</div>{active.part_no}</div>
              <div><div className="label-field">Qty</div><span className="mono">{active.qty_order}</span></div>
              <div><div className="label-field">Status</div><StatusBadge status={active.status} /></div>
            </div>
            <div>
              <div className="h-card-title mb-2">Operations</div>
              <div className="space-y-2">
                {active.operations.map((op) => (
                  <div key={op.op_no} className="flex items-center justify-between border border-gray-200 rounded-md px-3 py-2">
                    <div className="flex items-center gap-3 text-[13px]">
                      <span className="mono text-blue-700 font-medium">Op {op.op_no}</span>
                      <span>{op.operation}</span>
                      <span className="text-[11px] text-gray-500 mono">{op.machine}</span>
                      <span className="text-[11px] text-gray-500">{op.std_time_min} min</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge status={op.status} />
                      {op.status !== "completed" && (
                        <>
                          {op.status !== "in_progress" && <button className="btn-secondary !py-1 !text-[11px] flex items-center gap-1" onClick={() => logOp(op, "in_progress")} data-testid={`rc-op-start-${op.op_no}`}><Play className="w-3 h-3" />Start</button>}
                          <button className="btn-secondary !py-1 !text-[11px] flex items-center gap-1" onClick={() => logOp(op, "completed")} data-testid={`rc-op-complete-${op.op_no}`}><CheckCircle2 className="w-3 h-3" />Complete</button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {logs.length > 0 && (
              <div>
                <div className="h-card-title mb-2">Operation Log</div>
                <table className="data-table">
                  <thead><tr><th>Time</th><th>Op</th><th>Operation</th><th>Status</th><th>OK</th><th>Rej</th></tr></thead>
                  <tbody>{logs.map(l => (
                    <tr key={l.id}>
                      <td className="mono text-[11px]">{new Date(l.start_ts || l.created_at).toLocaleString("en-IN")}</td>
                      <td className="mono">{l.op_no}</td>
                      <td className="text-[12px]">{l.operation}</td>
                      <td><StatusBadge status={l.status} /></td>
                      <td className="mono text-emerald-600">{l.qty_ok}</td>
                      <td className="mono text-red-600">{l.qty_rej}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
