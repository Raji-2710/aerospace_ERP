import React, { useEffect, useState } from "react";
import { api, formatApiError } from "../lib/api";
import { PageHeader, Modal, Field, EmptyState } from "../components/UI";
import { Plus } from "lucide-react";

export function Admin() {
  const [tab, setTab] = useState("users");
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [rules, setRules] = useState([]);
  const [open, setOpen] = useState(false);
  const [ruleOpen, setRuleOpen] = useState(false);
  const [form, setForm] = useState({ email: "", password: "", name: "", role: "machine_operator", department: "" });
  const [ruleForm, setRuleForm] = useState({ entity_type: "rfq", stage: "release", roles_text: "ppc_owner,director", min_approvers: 2 });
  const [err, setErr] = useState("");

  const load = async () => {
    const [u, r, ar] = await Promise.all([api.get("/users"), api.get("/roles"), api.get("/approval-rules")]);
    setUsers(u.data); setRoles(r.data); setRules(ar.data);
  };
  useEffect(() => { load(); }, []);

  const submit = async () => {
    setErr("");
    try { await api.post("/auth/register", form); setOpen(false); load(); }
    catch (e) { setErr(formatApiError(e.response?.data?.detail)); }
  };

  const submitRule = async () => {
    const required_roles = ruleForm.roles_text.split(",").map(s => s.trim()).filter(Boolean);
    await api.post("/approval-rules", { entity_type: ruleForm.entity_type, stage: ruleForm.stage, required_roles, min_approvers: Number(ruleForm.min_approvers) });
    setRuleOpen(false); load();
  };

  const deleteRule = async (id) => { if (!confirm("Delete this rule?")) return; await api.delete(`/approval-rules/${id}`); load(); };
  const toggleRule = async (r) => { await api.patch(`/approval-rules/${r.id}`, { active: !r.active }); load(); };

  const toggleActive = async (u) => { await api.patch(`/users/${u.id}`, { active: !u.active }); load(); };
  const changeRole = async (u, role) => { await api.patch(`/users/${u.id}`, { role }); load(); };

  return (
    <div data-testid="admin-page">
      <PageHeader title="Admin · Users, Roles & Approval Rules" subtitle="Configure who owns each stage and who approves." />
      <div className="tab-list">
        <button className={`tab-item ${tab === "users" ? "active" : ""}`} onClick={() => setTab("users")} data-testid="admin-tab-users">Users</button>
        <button className={`tab-item ${tab === "rules" ? "active" : ""}`} onClick={() => setTab("rules")} data-testid="admin-tab-rules">Approval Rules</button>
      </div>

      {tab === "users" && (<>
        <div className="flex justify-end mb-3"><button className="btn-primary flex items-center gap-1.5" onClick={() => setOpen(true)} data-testid="user-create-btn"><Plus className="w-4 h-4" />New User</button></div>
        <div className="card-surface overflow-hidden">
          <table className="data-table">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Department</th><th>Active</th></tr></thead>
            <tbody>{users.map(u => (
              <tr key={u.id} data-testid={`user-row-${u.email}`}>
                <td>{u.name}</td>
                <td className="mono text-[12px]">{u.email}</td>
                <td>
                  <select className="input-field !py-1 !text-[12px]" value={u.role} onChange={(e) => changeRole(u, e.target.value)} data-testid={`user-role-${u.email}`}>
                    {roles.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
                  </select>
                </td>
                <td className="text-[12px]">{u.department || "—"}</td>
                <td><button onClick={() => toggleActive(u)} className="btn-secondary !py-1 !text-[11px]" data-testid={`user-toggle-${u.email}`}>{u.active ? "Active" : "Inactive"}</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </>)}

      {tab === "rules" && (<>
        <div className="flex justify-end mb-3"><button className="btn-primary flex items-center gap-1.5" onClick={() => setRuleOpen(true)} data-testid="rule-create-btn"><Plus className="w-4 h-4" />New Rule</button></div>
        <div className="card-surface overflow-hidden">
          <table className="data-table">
            <thead><tr><th>Entity</th><th>Stage</th><th>Required Roles</th><th>Min</th><th>Active</th><th>Action</th></tr></thead>
            <tbody>{rules.map(r => (
              <tr key={r.id} data-testid={`rule-row-${r.entity_type}-${r.stage}`}>
                <td className="text-[12px] uppercase font-medium">{r.entity_type}</td>
                <td className="text-[12px]">{r.stage}</td>
                <td className="text-[12px]">{(r.required_roles || []).map(x => <span key={x} className="inline-block bg-gray-100 rounded px-2 py-0.5 mr-1 mono text-[11px]">{x}</span>)}</td>
                <td className="mono">{r.min_approvers}</td>
                <td><button className="btn-secondary !py-1 !text-[11px]" onClick={() => toggleRule(r)} data-testid={`rule-toggle-${r.id}`}>{r.active ? "Active" : "Inactive"}</button></td>
                <td><button className="text-red-600 text-[11px]" onClick={() => deleteRule(r.id)} data-testid={`rule-del-${r.id}`}>Delete</button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </>)}

      <Modal open={open} onClose={() => setOpen(false)} title="New User">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Name"><input className="input-field" value={form.name} onChange={e => setForm({...form, name: e.target.value})} data-testid="user-form-name" /></Field>
          <Field label="Email"><input className="input-field" value={form.email} onChange={e => setForm({...form, email: e.target.value})} data-testid="user-form-email" /></Field>
          <Field label="Password"><input type="password" className="input-field" value={form.password} onChange={e => setForm({...form, password: e.target.value})} data-testid="user-form-password" /></Field>
          <Field label="Role"><select className="input-field" value={form.role} onChange={e => setForm({...form, role: e.target.value})} data-testid="user-form-role">{roles.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}</select></Field>
          <Field label="Department"><input className="input-field" value={form.department} onChange={e => setForm({...form, department: e.target.value})} data-testid="user-form-dept" /></Field>
        </div>
        {err && <div className="text-sm text-red-600 mt-3">{err}</div>}
        <div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button><button className="btn-primary" onClick={submit} data-testid="user-submit-btn">Create</button></div>
      </Modal>

      <Modal open={ruleOpen} onClose={() => setRuleOpen(false)} title="New Approval Rule" testid="rule-modal">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Entity Type"><input className="input-field mono" value={ruleForm.entity_type} onChange={e => setRuleForm({...ruleForm, entity_type: e.target.value})} placeholder="rfq | quotation | vendor_po | ..." data-testid="rule-form-entity" /></Field>
          <Field label="Stage"><input className="input-field" value={ruleForm.stage} onChange={e => setRuleForm({...ruleForm, stage: e.target.value})} data-testid="rule-form-stage" /></Field>
          <div className="col-span-2"><Field label="Required Roles (comma separated)"><input className="input-field mono" value={ruleForm.roles_text} onChange={e => setRuleForm({...ruleForm, roles_text: e.target.value})} data-testid="rule-form-roles" /></Field></div>
          <Field label="Min Approvers"><input type="number" className="input-field" value={ruleForm.min_approvers} onChange={e => setRuleForm({...ruleForm, min_approvers: e.target.value})} data-testid="rule-form-min" /></Field>
        </div>
        <div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setRuleOpen(false)}>Cancel</button><button className="btn-primary" onClick={submitRule} data-testid="rule-submit-btn">Save</button></div>
      </Modal>
    </div>
  );
}

export function Audit() {
  const [items, setItems] = useState([]);
  useEffect(() => { (async () => { try { const { data } = await api.get("/audit-logs?limit=300"); setItems(data); } catch {} })(); }, []);
  return (
    <div data-testid="audit-page">
      <PageHeader title="Audit Logs" subtitle="Every approval, login and key action is recorded." />
      {items.length === 0 ? <EmptyState title="No audit entries (admin/director only)" /> : (
        <div className="card-surface overflow-hidden">
          <table className="data-table">
            <thead><tr><th>Time</th><th>Action</th><th>Entity</th><th>Entity ID</th><th>By</th></tr></thead>
            <tbody>{items.map(a => (
              <tr key={a.id} data-testid={`audit-row-${a.id}`}>
                <td className="mono text-[11px] text-gray-500">{new Date(a.timestamp).toLocaleString("en-IN")}</td>
                <td className="text-[12px]">{a.action}</td>
                <td className="text-[12px] uppercase">{a.entity}</td>
                <td className="mono text-[11px] text-gray-500">{(a.entity_id || "—").slice(0, 12)}</td>
                <td className="mono text-[11px]">{(a.user_id || "—").slice(0, 8)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
