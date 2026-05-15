import React, { useEffect, useState } from "react";
import { api, formatApiError } from "../lib/api";
import { PageHeader, StatusBadge, Modal, Field, EmptyState } from "../components/UI";
import { Plus } from "lucide-react";

export default function RFQs() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [approvals, setApprovals] = useState([]);
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState("");
  const [form, setForm] = useState({ customer: "", customer_contact: "", requirement_summary: "", drawing_refs: "", priority: "normal", due_date: "" });
  const [err, setErr] = useState("");

  const load = async () => {
    const { data } = await api.get("/rfqs");
    setItems(data);
  };
  useEffect(() => { load(); }, []);

  const openDetail = async (r) => {
    setDetail(r);
    const [a, c] = await Promise.all([
      api.get(`/approvals/rfq/${r.id}`),
      api.get(`/comments?entity_type=rfq&entity_id=${r.id}`),
    ]);
    setApprovals(a.data); setComments(c.data);
  };

  const submit = async () => {
    setErr("");
    try {
      await api.post("/rfqs", { ...form, drawing_refs: form.drawing_refs.split(",").map(s => s.trim()).filter(Boolean) });
      setOpen(false);
      setForm({ customer: "", customer_contact: "", requirement_summary: "", drawing_refs: "", priority: "normal", due_date: "" });
      load();
    } catch (e) { setErr(formatApiError(e.response?.data?.detail)); }
  };

  const approve = async (decision) => {
    await api.post(`/rfqs/${detail.id}/approve`, { decision, comments: "" });
    load(); openDetail(detail);
  };

  const addComment = async () => {
    if (!commentText.trim()) return;
    await api.post("/comments", { entity_type: "rfq", entity_id: detail.id, text: commentText });
    setCommentText("");
    const { data } = await api.get(`/comments?entity_type=rfq&entity_id=${detail.id}`);
    setComments(data);
  };

  return (
    <div data-testid="rfqs-page">
      <PageHeader title="RFQ Management" subtitle="Stage 1 – RFQ receipt, feasibility tracking, customer requirements."
        actions={<button className="btn-primary flex items-center gap-1.5" onClick={() => setOpen(true)} data-testid="create-rfq-button"><Plus className="w-4 h-4" />New RFQ</button>} />

      {items.length === 0 ? <EmptyState title="No RFQs yet" description="Create your first RFQ to begin the workflow." /> : (
        <div className="card-surface overflow-hidden">
          <table className="data-table">
            <thead><tr><th>RFQ No</th><th>Customer</th><th>Summary</th><th>Priority</th><th>Due</th><th>Status</th></tr></thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id} className="cursor-pointer" onClick={() => openDetail(r)} data-testid={`rfq-row-${r.rfq_no}`}>
                  <td className="mono text-blue-700">{r.rfq_no}</td>
                  <td>{r.customer}</td>
                  <td className="text-gray-600 max-w-md truncate">{r.requirement_summary}</td>
                  <td className="uppercase text-[11px] tracking-wide">{r.priority}</td>
                  <td className="mono text-[12px]">{r.due_date || "—"}</td>
                  <td><StatusBadge status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="New RFQ" testid="rfq-create-modal">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Customer"><input className="input-field" value={form.customer} onChange={e => setForm({...form, customer: e.target.value})} data-testid="rfq-form-customer" /></Field>
          <Field label="Contact"><input className="input-field" value={form.customer_contact} onChange={e => setForm({...form, customer_contact: e.target.value})} data-testid="rfq-form-contact" /></Field>
          <Field label="Drawing Refs (comma separated)"><input className="input-field" value={form.drawing_refs} onChange={e => setForm({...form, drawing_refs: e.target.value})} data-testid="rfq-form-drawings" /></Field>
          <Field label="Priority">
            <select className="input-field" value={form.priority} onChange={e => setForm({...form, priority: e.target.value})} data-testid="rfq-form-priority">
              <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option>
            </select>
          </Field>
          <Field label="Due Date"><input type="date" className="input-field" value={form.due_date} onChange={e => setForm({...form, due_date: e.target.value})} data-testid="rfq-form-due" /></Field>
          <div className="col-span-2"><Field label="Requirement Summary"><textarea rows="3" className="input-field" value={form.requirement_summary} onChange={e => setForm({...form, requirement_summary: e.target.value})} data-testid="rfq-form-summary" /></Field></div>
        </div>
        {err && <div className="text-sm text-red-600 mt-3">{err}</div>}
        <div className="flex justify-end gap-2 mt-5">
          <button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
          <button className="btn-primary" onClick={submit} data-testid="rfq-submit-button">Create RFQ</button>
        </div>
      </Modal>

      <Modal open={!!detail} onClose={() => setDetail(null)} title={detail?.rfq_no || ""} testid="rfq-detail-modal">
        {detail && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4 text-[13px]">
              <div><div className="label-field">Customer</div>{detail.customer}</div>
              <div><div className="label-field">Status</div><StatusBadge status={detail.status} /></div>
              <div><div className="label-field">Priority</div>{detail.priority}</div>
              <div><div className="label-field">Due</div><span className="mono">{detail.due_date || "—"}</span></div>
              <div className="col-span-2"><div className="label-field">Summary</div>{detail.requirement_summary}</div>
              <div className="col-span-2"><div className="label-field">Drawings</div><span className="mono">{(detail.drawing_refs || []).join(", ") || "—"}</span></div>
            </div>
            <div className="border-t border-gray-200 pt-4">
              <div className="h-card-title mb-3">Approval History</div>
              {approvals.length === 0 ? <div className="text-sm text-gray-500">No approvals yet.</div> :
                <div className="space-y-2">{approvals.map(a => (
                  <div key={a.id} className="text-[12px] flex items-center justify-between border-b border-gray-100 py-1.5">
                    <div><span className="font-medium">{a.approver_name}</span> <span className="text-gray-500">({a.approver_role})</span></div>
                    <div className="flex gap-3 items-center"><StatusBadge status={a.decision} /><span className="mono text-gray-400">{new Date(a.timestamp).toLocaleString("en-IN")}</span></div>
                  </div>
                ))}</div>}
              <div className="flex gap-2 mt-3">
                <button className="btn-primary" onClick={() => approve("approved")} data-testid="rfq-approve-btn">Sign off / Approve</button>
                <button className="btn-secondary" onClick={() => approve("rejected")} data-testid="rfq-reject-btn">Reject</button>
              </div>
            </div>
            <div className="border-t border-gray-200 pt-4">
              <div className="h-card-title mb-3">Comments</div>
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {comments.map(c => (
                  <div key={c.id} className="text-[12px] bg-gray-50 rounded p-2">
                    <div className="font-medium">{c.author_name} <span className="text-gray-400 mono">· {new Date(c.created_at).toLocaleString("en-IN")}</span></div>
                    <div className="text-gray-700">{c.text}</div>
                  </div>
                ))}
              </div>
              <div className="flex gap-2 mt-2">
                <input className="input-field" placeholder="Add a comment…" value={commentText} onChange={e => setCommentText(e.target.value)} data-testid="rfq-comment-input" />
                <button className="btn-secondary" onClick={addComment} data-testid="rfq-comment-add">Post</button>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
