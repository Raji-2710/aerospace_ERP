import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { PageHeader, StatusBadge, Modal, Field, EmptyState } from "../components/UI";
import { Plus } from "lucide-react";

export default function QC() {
  const [tab, setTab] = useState("inspections");
  const [insp, setInsp] = useState([]);
  const [ncrs, setNcrs] = useState([]);
  const [open, setOpen] = useState(false);
  const [ncrOpen, setNcrOpen] = useState(false);
  const [form, setForm] = useState({ inspection_no: "", type: "in_process", target_id: "", remarks: "" });
  const [nForm, setNForm] = useState({ description: "", severity: "minor", job_id: "", root_cause: "", capa: "" });

  const load = async () => {
    const [i, n] = await Promise.all([api.get("/inspections"), api.get("/ncrs")]);
    setInsp(i.data); setNcrs(n.data);
  };
  useEffect(() => { load(); }, []);

  const submitInsp = async () => { await api.post("/inspections", form); setOpen(false); load(); };
  const submitNcr = async () => { await api.post("/ncrs", nForm); setNcrOpen(false); load(); };
  const setInspStatus = async (id, status) => { await api.patch(`/inspections/${id}`, { status }); load(); };

  return (
    <div data-testid="qc-page">
      <PageHeader title="Quality Control & NCR" subtitle="Stages 13–14 – Inspections, NCR, rework, CAPA." />
      <div className="tab-list">
        <button className={`tab-item ${tab === "inspections" ? "active" : ""}`} onClick={() => setTab("inspections")} data-testid="qc-tab-insp">Inspections</button>
        <button className={`tab-item ${tab === "ncrs" ? "active" : ""}`} onClick={() => setTab("ncrs")} data-testid="qc-tab-ncrs">NCRs</button>
      </div>

      {tab === "inspections" && (
        <>
          <div className="flex justify-end mb-3"><button className="btn-primary flex items-center gap-1.5" onClick={() => setOpen(true)} data-testid="insp-create-btn"><Plus className="w-4 h-4" />New Inspection</button></div>
          {insp.length === 0 ? <EmptyState title="No inspections yet" /> : (
            <div className="card-surface overflow-hidden">
              <table className="data-table">
                <thead><tr><th>Inspection No</th><th>Type</th><th>Target</th><th>Remarks</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>{insp.map(i => (
                  <tr key={i.id} data-testid={`insp-row-${i.inspection_no}`}>
                    <td className="mono text-blue-700">{i.inspection_no}</td>
                    <td className="uppercase text-[11px]">{i.type?.replace("_", " ")}</td>
                    <td className="mono text-[12px]">{(i.target_id || "—").slice(0, 8)}</td>
                    <td className="text-[12px] text-gray-600 max-w-xs truncate">{i.remarks}</td>
                    <td><StatusBadge status={i.status} /></td>
                    <td className="flex gap-1">
                      <button className="btn-secondary !py-1 !text-[11px]" onClick={() => setInspStatus(i.id, "accepted")} data-testid={`insp-accept-${i.inspection_no}`}>Accept</button>
                      <button className="btn-secondary !py-1 !text-[11px]" onClick={() => setInspStatus(i.id, "rejected")} data-testid={`insp-reject-${i.inspection_no}`}>Reject</button>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === "ncrs" && (
        <>
          <div className="flex justify-end mb-3"><button className="btn-primary flex items-center gap-1.5" onClick={() => setNcrOpen(true)} data-testid="ncr-create-btn"><Plus className="w-4 h-4" />New NCR</button></div>
          {ncrs.length === 0 ? <EmptyState title="No NCRs" /> : (
            <div className="card-surface overflow-hidden">
              <table className="data-table">
                <thead><tr><th>NCR No</th><th>Job</th><th>Description</th><th>Severity</th><th>Status</th></tr></thead>
                <tbody>{ncrs.map(n => (
                  <tr key={n.id} data-testid={`ncr-row-${n.ncr_no}`}>
                    <td className="mono text-blue-700">{n.ncr_no}</td>
                    <td className="mono text-[12px]">{(n.job_id || "—").slice(0, 8)}</td>
                    <td className="text-[12px] max-w-md truncate">{n.description}</td>
                    <td><span className={`text-[11px] uppercase font-medium ${n.severity === "major" ? "text-red-600" : n.severity === "critical" ? "text-red-700" : "text-amber-600"}`}>{n.severity}</span></td>
                    <td><StatusBadge status={n.status} /></td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="New Inspection">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Inspection No"><input className="input-field" value={form.inspection_no} onChange={e => setForm({...form, inspection_no: e.target.value})} data-testid="insp-form-no" /></Field>
          <Field label="Type"><select className="input-field" value={form.type} onChange={e => setForm({...form, type: e.target.value})} data-testid="insp-form-type"><option value="incoming">Incoming</option><option value="in_process">In-process</option><option value="final">Final</option></select></Field>
          <Field label="Target Job/PO ID"><input className="input-field" value={form.target_id} onChange={e => setForm({...form, target_id: e.target.value})} data-testid="insp-form-target" /></Field>
          <Field label="Remarks"><input className="input-field" value={form.remarks} onChange={e => setForm({...form, remarks: e.target.value})} data-testid="insp-form-remarks" /></Field>
        </div>
        <div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" onClick={submitInsp} data-testid="insp-submit-btn">Create</button></div>
      </Modal>

      <Modal open={ncrOpen} onClose={() => setNcrOpen(false)} title="New NCR">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Job ID"><input className="input-field" value={nForm.job_id} onChange={e => setNForm({...nForm, job_id: e.target.value})} data-testid="ncr-form-job" /></Field>
          <Field label="Severity"><select className="input-field" value={nForm.severity} onChange={e => setNForm({...nForm, severity: e.target.value})} data-testid="ncr-form-severity"><option value="minor">Minor</option><option value="major">Major</option><option value="critical">Critical</option></select></Field>
          <div className="col-span-2"><Field label="Description"><textarea rows="2" className="input-field" value={nForm.description} onChange={e => setNForm({...nForm, description: e.target.value})} data-testid="ncr-form-desc" /></Field></div>
          <div className="col-span-2"><Field label="Root Cause"><textarea rows="2" className="input-field" value={nForm.root_cause} onChange={e => setNForm({...nForm, root_cause: e.target.value})} data-testid="ncr-form-cause" /></Field></div>
          <div className="col-span-2"><Field label="CAPA"><textarea rows="2" className="input-field" value={nForm.capa} onChange={e => setNForm({...nForm, capa: e.target.value})} data-testid="ncr-form-capa" /></Field></div>
        </div>
        <div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setNcrOpen(false)}>Cancel</button><button className="btn-primary" onClick={submitNcr} data-testid="ncr-submit-btn">Create NCR</button></div>
      </Modal>
    </div>
  );
}
