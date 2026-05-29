import React, { useEffect, useState } from "react";
import { api, formatApiError } from "../lib/api";
import { PageHeader, StatusBadge, Modal, Field, EmptyState } from "../components/UI";
import { Plus } from "lucide-react";

function genericListPage({ entity, title, subtitle, columns, formFields, endpoint, approveEndpoint, listEndpoint, defaultForm, derive, testidPrefix }) {
  return function Page() {
    const [items, setItems] = useState([]);
    const [open, setOpen] = useState(false);
    const [form, setForm] = useState({ ...defaultForm });
    const [err, setErr] = useState("");
    const [detail, setDetail] = useState(null);

    const load = async () => { const { data } = await api.get(listEndpoint || endpoint); setItems(data); };
    useEffect(() => { load(); }, []);

    const submit = async () => {
      setErr("");
      try {
        const payload = derive ? derive(form) : form;
        await api.post(endpoint, payload);
        setOpen(false); setForm({ ...defaultForm }); load();
      } catch (e) { setErr(formatApiError(e.response?.data?.detail)); }
    };

    const approve = async (decision) => {
      await api.post(`${approveEndpoint}/${detail.id}/approve`, { decision, comments: "" });
      setDetail(null); load();
    };

    return (
      <div data-testid={`${testidPrefix}-page`}>
        <PageHeader title={title} subtitle={subtitle}
          actions={<button className="btn-primary flex items-center gap-1.5" onClick={() => setOpen(true)} data-testid={`${testidPrefix}-create-btn`}><Plus className="w-4 h-4" />New</button>} />

        {items.length === 0 ? <EmptyState title={`No ${title.toLowerCase()} yet`} /> : (
          <div className="card-surface overflow-hidden">
            <table className="data-table">
              <thead><tr>{columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
              <tbody>
                {items.map((it) => (
                  <tr key={it.id} className={approveEndpoint ? "cursor-pointer" : ""} onClick={() => approveEndpoint && setDetail(it)} data-testid={`${testidPrefix}-row-${it.id}`}>
                    {columns.map((c) => (
                      <td key={c.key}>{c.render ? c.render(it[c.key], it) : (it[c.key] ?? "—")}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Modal open={open} onClose={() => setOpen(false)} title={`New ${title.replace(/s$/, "")}`} testid={`${testidPrefix}-modal`}>
          <div className="grid grid-cols-2 gap-4">
            {formFields.map((f) => (
              <div key={f.key} className={f.full ? "col-span-2" : ""}>
                <Field label={f.label}>
                  {f.type === "select" ? (
                    <select className="input-field" value={form[f.key] || ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} data-testid={`${testidPrefix}-form-${f.key}`}>
                      {f.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                    </select>
                  ) : f.type === "textarea" ? (
                    <textarea rows="3" className="input-field" value={form[f.key] || ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} data-testid={`${testidPrefix}-form-${f.key}`} />
                  ) : (
                    <input type={f.type || "text"} className="input-field" value={form[f.key] || ""} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} data-testid={`${testidPrefix}-form-${f.key}`} />
                  )}
                </Field>
              </div>
            ))}
          </div>
          {err && <div className="text-sm text-red-600 mt-3">{err}</div>}
          <div className="flex justify-end gap-2 mt-5">
            <button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
            <button className="btn-primary" onClick={submit} data-testid={`${testidPrefix}-submit-btn`}>Create</button>
          </div>
        </Modal>

        {approveEndpoint && (
          <Modal open={!!detail} onClose={() => setDetail(null)} title={detail ? (detail.po_no || detail.quote_no || detail.dispatch_no || detail.pr_no || detail.id) : ""} testid={`${testidPrefix}-detail-modal`}>
            {detail && (
              <div className="space-y-3 text-[13px]">
                <pre className="text-[12px] bg-gray-50 p-3 rounded border border-gray-200 overflow-x-auto">{JSON.stringify(detail, null, 2)}</pre>
                <div className="flex gap-2 pt-2 border-t border-gray-200">
                  <button className="btn-primary" onClick={() => approve("approved")} data-testid={`${testidPrefix}-approve-btn`}>Approve</button>
                  <button className="btn-secondary" onClick={() => approve("rejected")} data-testid={`${testidPrefix}-reject-btn`}>Reject</button>
                  {entity === "quotation" && (
                    <a className="btn-secondary" href={`${process.env.REACT_APP_BACKEND_URL}/api/print/quotation/${detail.id}`} target="_blank" rel="noreferrer" data-testid={`${testidPrefix}-print-btn`}>Print / PDF</a>
                  )}
                </div>
              </div>
            )}
          </Modal>
        )}
      </div>
    );
  };
}

export const Quotations = genericListPage({
  entity: "quotation",
  title: "Quotations",
  subtitle: "Stage 4 – Costing → quotation → Director approval before issue.",
  endpoint: "/quotations",
  approveEndpoint: "/quotations",
  testidPrefix: "quotations",
  columns: [
    { key: "quote_no", label: "Quote No", render: (v) => <span className="mono text-blue-700">{v}</span> },
    { key: "customer", label: "Customer" },
    { key: "total", label: "Total", render: (v) => <span className="mono">₹{(v || 0).toLocaleString("en-IN")}</span> },
    { key: "delivery_days", label: "Delivery (d)", render: (v) => <span className="mono">{v}</span> },
    { key: "status", label: "Status", render: (v) => <StatusBadge status={v} /> },
  ],
  formFields: [
    { key: "quote_no", label: "Quote No" },
    { key: "customer", label: "Customer" },
    { key: "delivery_days", label: "Delivery Days", type: "number" },
    { key: "tax_pct", label: "Tax %", type: "number" },
    { key: "subtotal", label: "Subtotal", type: "number" },
    { key: "overheads", label: "Overheads", type: "number" },
    { key: "margin", label: "Margin %", type: "number" },
    { key: "terms", label: "Terms", full: true, type: "textarea" },
  ],
  defaultForm: { quote_no: "", customer: "", delivery_days: 30, tax_pct: 18, subtotal: 0, overheads: 0, margin: 15, terms: "" },
  derive: (f) => ({ ...f, items: [{ description: "Item 1", qty: 1, unit_price: Number(f.subtotal) || 0 }] }),
});

export const POs = genericListPage({
  entity: "po", title: "Customer POs", subtitle: "Stage 5 – PO upload, comparison to quote, project initiation.",
  endpoint: "/pos", testidPrefix: "pos",
  columns: [
    { key: "po_no", label: "PO No", render: v => <span className="mono text-blue-700">{v}</span> },
    { key: "customer", label: "Customer" },
    { key: "amount", label: "Amount", render: v => <span className="mono">₹{(v || 0).toLocaleString("en-IN")}</span> },
    { key: "delivery_date", label: "Delivery", render: v => <span className="mono">{v || "—"}</span> },
    { key: "status", label: "Status", render: v => <StatusBadge status={v} /> },
  ],
  formFields: [
    { key: "po_no", label: "PO Number" }, { key: "customer", label: "Customer" },
    { key: "amount", label: "Amount", type: "number" }, { key: "delivery_date", label: "Delivery Date", type: "date" },
    { key: "comparison_notes", label: "Comparison vs Quote", type: "textarea", full: true },
  ],
  defaultForm: { po_no: "", customer: "", amount: 0, delivery_date: "", comparison_notes: "" },
});

export const Jobs = genericListPage({
  entity: "job", title: "Projects / Jobs", subtitle: "Stages 5–14 – Job execution from planning through QC.",
  endpoint: "/jobs", testidPrefix: "jobs",
  columns: [
    { key: "job_no", label: "Job No", render: v => <span className="mono text-blue-700">{v}</span> },
    { key: "customer", label: "Customer" }, { key: "description", label: "Description" },
    { key: "progress_pct", label: "Progress", render: v => <div className="w-24 h-1.5 bg-gray-100 rounded"><div className="h-1.5 bg-blue-600 rounded" style={{ width: `${v || 0}%` }} /></div> },
    { key: "due_date", label: "Due", render: v => <span className="mono">{v || "—"}</span> },
    { key: "status", label: "Status", render: v => <StatusBadge status={v} /> },
  ],
  formFields: [
    { key: "job_no", label: "Job No" }, { key: "customer", label: "Customer" },
    { key: "description", label: "Description", full: true, type: "textarea" },
    { key: "start_date", label: "Start", type: "date" }, { key: "due_date", label: "Due", type: "date" },
    { key: "priority", label: "Priority", type: "select", options: [
      { value: "low", label: "Low" }, { value: "normal", label: "Normal" }, { value: "high", label: "High" }, { value: "urgent", label: "Urgent" }] },
    { key: "progress_pct", label: "Progress %", type: "number" },
  ],
  defaultForm: { job_no: "", customer: "", description: "", start_date: "", due_date: "", priority: "normal", progress_pct: 0 },
});

export const VendorPOs = genericListPage({
  entity: "vendor_po", title: "Vendor POs", subtitle: "Stage 8 – Sub-vendor POs requiring Director approval.",
  endpoint: "/vendor-pos", approveEndpoint: "/vendor-pos", testidPrefix: "vendor-pos",
  columns: [
    { key: "po_no", label: "VPO No", render: v => <span className="mono text-blue-700">{v}</span> },
    { key: "vendor_name", label: "Vendor" }, { key: "amount", label: "Amount", render: v => <span className="mono">₹{(v || 0).toLocaleString("en-IN")}</span> },
    { key: "delivery_date", label: "Delivery", render: v => <span className="mono">{v || "—"}</span> },
    { key: "status", label: "Status", render: v => <StatusBadge status={v} /> },
  ],
  formFields: [
    { key: "po_no", label: "VPO No" }, { key: "vendor_name", label: "Vendor" },
    { key: "amount", label: "Amount", type: "number" }, { key: "delivery_date", label: "Delivery", type: "date" },
  ],
  defaultForm: { po_no: "", vendor_name: "", amount: 0, delivery_date: "" },
});
