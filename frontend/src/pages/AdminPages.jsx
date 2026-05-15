import React, { useEffect, useState } from "react";
import { api, formatApiError } from "../lib/api";
import { PageHeader, Modal, Field, EmptyState } from "../components/UI";
import { Plus } from "lucide-react";

export function Admin() {
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ email: "", password: "", name: "", role: "machine_operator", department: "" });
  const [err, setErr] = useState("");

  const load = async () => {
    const [u, r] = await Promise.all([api.get("/users"), api.get("/roles")]);
    setUsers(u.data); setRoles(r.data);
  };
  useEffect(() => { load(); }, []);

  const submit = async () => {
    setErr("");
    try { await api.post("/auth/register", form); setOpen(false); load(); }
    catch (e) { setErr(formatApiError(e.response?.data?.detail)); }
  };

  const toggleActive = async (u) => { await api.patch(`/users/${u.id}`, { active: !u.active }); load(); };
  const changeRole = async (u, role) => { await api.patch(`/users/${u.id}`, { role }); load(); };

  return (
    <div data-testid="admin-page">
      <PageHeader title="Users, Roles & Departments" subtitle="Configure who owns each stage and who approves."
        actions={<button className="btn-primary flex items-center gap-1.5" onClick={() => setOpen(true)} data-testid="user-create-btn"><Plus className="w-4 h-4" />New User</button>} />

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
