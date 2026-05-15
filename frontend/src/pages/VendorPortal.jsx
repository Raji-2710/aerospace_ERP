import React, { useEffect, useRef, useState } from "react";
import { api, formatApiError } from "../lib/api";
import { PageHeader, StatusBadge, Modal, Field, EmptyState } from "../components/UI";
import { CheckCircle2, Upload, Truck, FileText } from "lucide-react";

export default function VendorPortal() {
  const [pos, setPos] = useState([]);
  const [vendor, setVendor] = useState(null);
  const [active, setActive] = useState(null);
  const [tab, setTab] = useState("ack"); // ack | dispatch | upload
  const [ackForm, setAckForm] = useState({ notes: "" });
  const [dispForm, setDispForm] = useState({ dispatch_date: "", courier: "", tracking: "" });
  const [uploadForm, setUploadForm] = useState({ doc_type: "certificate", name: "" });
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const fileRef = useRef(null);

  const load = async () => {
    try {
      const [m, p] = await Promise.all([api.get("/vendor-portal/me"), api.get("/vendor-portal/pos")]);
      setVendor(m.data.vendor); setPos(p.data);
    } catch (e) { setErr(formatApiError(e.response?.data?.detail)); }
  };
  useEffect(() => { load(); }, []);

  const openPO = (po) => { setActive(po); setTab("ack"); setMsg(""); setErr(""); };
  const close = () => setActive(null);

  const acknowledge = async () => {
    setErr(""); setMsg("");
    try { await api.post(`/vendor-portal/pos/${active.id}/acknowledge`, ackForm); setMsg("PO acknowledged. Thank you."); load(); close(); }
    catch (e) { setErr(formatApiError(e.response?.data?.detail)); }
  };
  const notifyDispatch = async () => {
    setErr("");
    try { await api.post(`/vendor-portal/pos/${active.id}/notify-dispatch`, dispForm); setMsg("Dispatch notified."); load(); close(); }
    catch (e) { setErr(formatApiError(e.response?.data?.detail)); }
  };
  const upload = async () => {
    setErr("");
    const file = fileRef.current?.files?.[0];
    if (!file) { setErr("Select a file"); return; }
    setUploading(true);
    try {
      const fd = new FormData(); fd.append("file", file);
      const { data: f } = await api.post("/files/upload", fd, { headers: { "Content-Type": "multipart/form-data" } });
      await api.post(`/vendor-portal/pos/${active.id}/upload-certificate`, {
        file_id: f.id, doc_type: uploadForm.doc_type, name: uploadForm.name || file.name,
      });
      setMsg("Certificate uploaded and sent for approval.");
      close();
    } catch (e) { setErr(formatApiError(e.response?.data?.detail)); }
    finally { setUploading(false); }
  };

  return (
    <div data-testid="vendor-portal-page">
      <PageHeader
        title={vendor ? `Welcome, ${vendor.name}` : "Vendor Portal"}
        subtitle="Manage your S & U MEK purchase orders, acknowledge, notify dispatch and upload certificates."
      />

      {msg && <div className="mb-3 text-sm text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2" data-testid="vendor-msg">{msg}</div>}
      {err && <div className="mb-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2" data-testid="vendor-err">{err}</div>}

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <div className="kpi-tile"><div className="kpi-label">Total POs</div><div className="kpi-value text-blue-600">{pos.length}</div></div>
        <div className="kpi-tile"><div className="kpi-label">Pending Ack</div><div className="kpi-value text-amber-600">{pos.filter(p => !p.vendor_ack).length}</div></div>
        <div className="kpi-tile"><div className="kpi-label">Dispatched</div><div className="kpi-value text-emerald-600">{pos.filter(p => p.vendor_dispatched).length}</div></div>
        <div className="kpi-tile"><div className="kpi-label">Open Value</div><div className="kpi-value mono">₹{pos.reduce((a, p) => a + (p.amount || 0), 0).toLocaleString("en-IN")}</div></div>
      </div>

      {pos.length === 0 ? <EmptyState title="No purchase orders yet" description="Your buyer at S & U MEK will create a PO that will appear here." /> : (
        <div className="card-surface overflow-hidden">
          <table className="data-table">
            <thead><tr><th>PO No</th><th>Amount</th><th>Delivery</th><th>Ack</th><th>Dispatched</th><th>Status</th><th></th></tr></thead>
            <tbody>{pos.map(p => (
              <tr key={p.id} data-testid={`vendor-po-row-${p.po_no}`}>
                <td className="mono text-blue-700 font-medium">{p.po_no}</td>
                <td className="mono">₹{(p.amount || 0).toLocaleString("en-IN")}</td>
                <td className="mono text-[12px]">{p.delivery_date || "—"}</td>
                <td>{p.vendor_ack ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <span className="text-gray-300 text-[11px]">pending</span>}</td>
                <td>{p.vendor_dispatched ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <span className="text-gray-300 text-[11px]">—</span>}</td>
                <td><StatusBadge status={p.status} /></td>
                <td><button className="btn-secondary !py-1 !text-[11px]" onClick={() => openPO(p)} data-testid={`vendor-po-open-${p.po_no}`}>Open →</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}

      <Modal open={!!active} onClose={close} title={active?.po_no || ""} testid="vendor-po-modal">
        {active && (
          <div>
            <div className="grid grid-cols-2 gap-3 text-[13px] mb-3 pb-3 border-b border-gray-200">
              <div><div className="label-field">Amount</div><span className="mono">₹{(active.amount || 0).toLocaleString("en-IN")}</span></div>
              <div><div className="label-field">Delivery</div><span className="mono">{active.delivery_date || "—"}</span></div>
              <div className="col-span-2"><div className="label-field">Items</div>
                <ul className="text-[12px] space-y-1">{(active.items || []).map((it, i) => <li key={i} className="mono">· {it.description || it.item || JSON.stringify(it)}</li>)}</ul>
              </div>
            </div>

            <div className="tab-list">
              <button className={`tab-item ${tab === "ack" ? "active" : ""}`} onClick={() => setTab("ack")} data-testid="vendor-tab-ack">Acknowledge</button>
              <button className={`tab-item ${tab === "dispatch" ? "active" : ""}`} onClick={() => setTab("dispatch")} data-testid="vendor-tab-dispatch">Notify Dispatch</button>
              <button className={`tab-item ${tab === "upload" ? "active" : ""}`} onClick={() => setTab("upload")} data-testid="vendor-tab-upload">Upload Certificate</button>
            </div>

            {tab === "ack" && (
              <div>
                {active.vendor_ack ? (
                  <div className="text-sm text-emerald-700 bg-emerald-50 rounded-md p-3 flex items-center gap-2"><CheckCircle2 className="w-4 h-4" />Already acknowledged on <span className="mono">{active.vendor_ack_at?.slice(0, 10)}</span></div>
                ) : (
                  <>
                    <Field label="Notes (optional)">
                      <textarea rows="3" className="input-field" value={ackForm.notes} onChange={e => setAckForm({ notes: e.target.value })} placeholder="Confirm delivery date or note any concerns" data-testid="vendor-ack-notes" />
                    </Field>
                    <div className="flex justify-end mt-3">
                      <button className="btn-primary flex items-center gap-1.5" onClick={acknowledge} data-testid="vendor-ack-submit"><CheckCircle2 className="w-4 h-4" />Acknowledge PO</button>
                    </div>
                  </>
                )}
              </div>
            )}

            {tab === "dispatch" && (
              <div>
                {active.vendor_dispatched ? (
                  <div className="text-sm text-emerald-700 bg-emerald-50 rounded-md p-3">
                    Dispatched on <span className="mono">{active.vendor_dispatch_date}</span> via <span className="mono">{active.vendor_courier || "—"}</span> · Tracking <span className="mono">{active.vendor_tracking || "—"}</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Dispatch Date"><input type="date" className="input-field" value={dispForm.dispatch_date} onChange={e => setDispForm({...dispForm, dispatch_date: e.target.value})} data-testid="vendor-disp-date" /></Field>
                    <Field label="Courier"><input className="input-field" value={dispForm.courier} onChange={e => setDispForm({...dispForm, courier: e.target.value})} data-testid="vendor-disp-courier" /></Field>
                    <div className="col-span-2"><Field label="Tracking No"><input className="input-field" value={dispForm.tracking} onChange={e => setDispForm({...dispForm, tracking: e.target.value})} data-testid="vendor-disp-tracking" /></Field></div>
                    <div className="col-span-2 flex justify-end mt-2">
                      <button className="btn-primary flex items-center gap-1.5" onClick={notifyDispatch} data-testid="vendor-disp-submit"><Truck className="w-4 h-4" />Notify Dispatch</button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === "upload" && (
              <div className="space-y-3">
                <Field label="Document Type">
                  <select className="input-field" value={uploadForm.doc_type} onChange={e => setUploadForm({...uploadForm, doc_type: e.target.value})} data-testid="vendor-up-type">
                    <option value="certificate">Material Test Certificate (MTC)</option>
                    <option value="inspection_report">Inspection Report</option>
                    <option value="invoice">Invoice</option>
                    <option value="other">Other</option>
                  </select>
                </Field>
                <Field label="Document Name (optional)"><input className="input-field" value={uploadForm.name} onChange={e => setUploadForm({...uploadForm, name: e.target.value})} placeholder="e.g. MTC-2024-0033" data-testid="vendor-up-name" /></Field>
                <Field label="File">
                  <input type="file" ref={fileRef} className="text-[12px]" data-testid="vendor-up-file" />
                </Field>
                <div className="flex justify-end pt-2">
                  <button className="btn-primary flex items-center gap-1.5" onClick={upload} disabled={uploading} data-testid="vendor-up-submit"><Upload className="w-4 h-4" />{uploading ? "Uploading…" : "Upload"}</button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

export function VendorProfile() {
  const [vendor, setVendor] = useState(null);
  const [user, setUser] = useState(null);
  useEffect(() => { (async () => { const { data } = await api.get("/vendor-portal/me"); setVendor(data.vendor); setUser(data.user); })(); }, []);
  return (
    <div data-testid="vendor-profile-page">
      <PageHeader title="Profile" subtitle="Your account and vendor record." />
      {vendor && user && (
        <div className="grid grid-cols-2 gap-4">
          <div className="card-surface p-5">
            <div className="h-card-title mb-3">Login Account</div>
            <div className="space-y-2 text-[13px]">
              <div><div className="label-field">Name</div>{user.name}</div>
              <div><div className="label-field">Email</div><span className="mono">{user.email}</span></div>
              <div><div className="label-field">Role</div>{user.role}</div>
            </div>
          </div>
          <div className="card-surface p-5">
            <div className="h-card-title mb-3">Vendor Record</div>
            <div className="space-y-2 text-[13px]">
              <div><div className="label-field">Vendor</div>{vendor.name}</div>
              <div><div className="label-field">Contact</div>{vendor.contact_person} · <span className="mono">{vendor.phone}</span></div>
              <div><div className="label-field">Category</div><span className="uppercase text-[11px]">{vendor.category}</span></div>
              <div><div className="label-field">Performance Score</div><span className="mono">{vendor.performance_score?.toFixed?.(1) || vendor.performance_score}</span></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function VendorDocs() {
  const [docs, setDocs] = useState([]);
  useEffect(() => { (async () => {
    const { data: pos } = await api.get("/vendor-portal/pos");
    const all = [];
    for (const p of pos) {
      try { const { data } = await api.get(`/documents?entity_type=vendor_po&entity_id=${p.id}`); all.push(...data.map(d => ({ ...d, po_no: p.po_no }))); } catch {}
    }
    setDocs(all);
  })(); }, []);
  return (
    <div data-testid="vendor-docs-page">
      <PageHeader title="Certificates & Documents" subtitle="All certificates and reports you have shared with S & U MEK." />
      {docs.length === 0 ? <EmptyState title="No documents uploaded yet" description="Upload MTCs and reports from each PO's detail view." /> : (
        <div className="card-surface overflow-hidden">
          <table className="data-table">
            <thead><tr><th>PO</th><th>Document</th><th>Type</th><th>Rev</th><th>Status</th><th>Uploaded</th></tr></thead>
            <tbody>{docs.map(d => (
              <tr key={d.id} data-testid={`vendor-doc-row-${d.id}`}>
                <td className="mono text-blue-700">{d.po_no}</td>
                <td>{d.name} {d.file_ref && <a className="text-[11px] text-blue-600 ml-1" href={`${process.env.REACT_APP_BACKEND_URL}/api/files/${d.file_ref}`} target="_blank" rel="noreferrer">↗</a>}</td>
                <td className="text-[11px] uppercase">{d.doc_type}</td>
                <td className="mono text-[12px]">{d.revision}</td>
                <td><StatusBadge status={d.status} /></td>
                <td className="mono text-[11px] text-gray-500">{new Date(d.created_at).toLocaleDateString("en-IN")}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
