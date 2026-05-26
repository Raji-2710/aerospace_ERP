import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { PageHeader, StatusBadge, Modal, Field, EmptyState } from "../components/UI";
import { Plus } from "lucide-react";

export default function QC() {
  const [tab, setTab] = useState("inspections");
  const [insp, setInsp] = useState([]);
  const [ncrs, setNcrs] = useState([]);
  const [capas, setCapas] = useState([]);
  const [open, setOpen] = useState(false);
  const [ncrOpen, setNcrOpen] = useState(false);
  const [capaOpen, setCapaOpen] = useState(false);
  const [form, setForm] = useState({ inspection_no: "", type: "in_process", target_id: "", remarks: "" });
  const [nForm, setNForm] = useState({ description: "", severity: "minor", job_id: "", root_cause: "", capa: "" });
  const [cForm, setCForm] = useState({ title: "", trigger: "ncr", description: "", root_cause: "", corrective_action: "", preventive_action: "", due_date: "" });

  const load = async () => {
    const [i, n, c] = await Promise.all([api.get("/inspections"), api.get("/ncrs"), api.get("/capa")]);
    setInsp(i.data); setNcrs(n.data); setCapas(c.data);
  };
  useEffect(() => { load(); }, []);

  const submitInsp = async () => { await api.post("/inspections", form); setOpen(false); load(); };
  const submitNcr = async () => { await api.post("/ncrs", nForm); setNcrOpen(false); load(); };
  const submitCapa = async () => { await api.post("/capa", cForm); setCapaOpen(false); load(); };
  const setInspStatus = async (id, status) => { await api.patch(`/inspections/${id}`, { status }); load(); };
  const setCapaStatus = async (id, status) => { await api.patch(`/capa/${id}`, { status }); load(); };

  return (
    <div data-testid="qc-page">
      <PageHeader title="Quality Control" subtitle="Stages 13–14 – Inspections, NCR, CAPA, FAIR." />
      <div className="tab-list">
        <button className={`tab-item ${tab === "inspections" ? "active" : ""}`} onClick={() => setTab("inspections")} data-testid="qc-tab-insp">Inspections</button>
        <button className={`tab-item ${tab === "ncrs" ? "active" : ""}`} onClick={() => setTab("ncrs")} data-testid="qc-tab-ncrs">NCRs</button>
        <button className={`tab-item ${tab === "capa" ? "active" : ""}`} onClick={() => setTab("capa")} data-testid="qc-tab-capa">CAPA</button>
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

      {tab === "capa" && (
        <>
          <div className="flex justify-end mb-3"><button className="btn-primary flex items-center gap-1.5" onClick={() => setCapaOpen(true)} data-testid="capa-create-btn"><Plus className="w-4 h-4" />New CAPA</button></div>
          {capas.length === 0 ? <EmptyState title="No CAPA records" /> : (
            <div className="card-surface overflow-hidden">
              <table className="data-table">
                <thead><tr><th>CAPA No</th><th>Title</th><th>Trigger</th><th>Owner</th><th>Due</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>{capas.map(c => (
                  <tr key={c.id} data-testid={`capa-row-${c.capa_no}`}>
                    <td className="mono text-blue-700">{c.capa_no}</td>
                    <td className="max-w-md truncate">{c.title}</td>
                    <td className="text-[11px] uppercase">{c.trigger}</td>
                    <td className="text-[12px]">{c.owner_role}</td>
                    <td className="mono text-[12px]">{c.due_date || "—"}</td>
                    <td><StatusBadge status={c.status} /></td>
                    <td className="flex gap-1">
                      {c.status !== "verified" && <button className="btn-secondary !py-1 !text-[11px]" onClick={() => setCapaStatus(c.id, "in_progress")} data-testid={`capa-progress-${c.capa_no}`}>In Progress</button>}
                      {c.status !== "closed" && <button className="btn-secondary !py-1 !text-[11px]" onClick={() => setCapaStatus(c.id, "verified")} data-testid={`capa-verify-${c.capa_no}`}>Verify</button>}
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </>
      )}

      <Modal open={capaOpen} onClose={() => setCapaOpen(false)} title="New CAPA" testid="capa-modal">
        <div className="grid grid-cols-2 gap-4">
          <div className="col-span-2"><Field label="Title"><input className="input-field" value={cForm.title} onChange={e => setCForm({...cForm, title: e.target.value})} data-testid="capa-form-title" /></Field></div>
          <Field label="Trigger"><select className="input-field" value={cForm.trigger} onChange={e => setCForm({...cForm, trigger: e.target.value})} data-testid="capa-form-trigger"><option value="ncr">NCR</option><option value="complaint">Customer Complaint</option><option value="audit">Audit Finding</option><option value="internal">Internal</option></select></Field>
          <Field label="Due Date"><input type="date" className="input-field" value={cForm.due_date} onChange={e => setCForm({...cForm, due_date: e.target.value})} data-testid="capa-form-due" /></Field>
          <div className="col-span-2"><Field label="Description"><textarea rows="2" className="input-field" value={cForm.description} onChange={e => setCForm({...cForm, description: e.target.value})} data-testid="capa-form-desc" /></Field></div>
          <div className="col-span-2"><Field label="Root Cause"><textarea rows="2" className="input-field" value={cForm.root_cause} onChange={e => setCForm({...cForm, root_cause: e.target.value})} data-testid="capa-form-cause" /></Field></div>
          <div className="col-span-2"><Field label="Corrective Action"><textarea rows="2" className="input-field" value={cForm.corrective_action} onChange={e => setCForm({...cForm, corrective_action: e.target.value})} data-testid="capa-form-corrective" /></Field></div>
          <div className="col-span-2"><Field label="Preventive Action"><textarea rows="2" className="input-field" value={cForm.preventive_action} onChange={e => setCForm({...cForm, preventive_action: e.target.value})} data-testid="capa-form-preventive" /></Field></div>
        </div>
        <div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setCapaOpen(false)}>Cancel</button><button className="btn-primary" onClick={submitCapa} data-testid="capa-submit-btn">Create CAPA</button></div>
      </Modal>
    </div>
  );
}
