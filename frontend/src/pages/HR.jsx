import React, { useEffect, useState } from "react";
import { api } from "../lib/api";
import { PageHeader, StatusBadge, Modal, Field, EmptyState } from "../components/UI";
import { Plus } from "lucide-react";

export default function HR() {
  const [tab, setTab] = useState("employees");
  const [emps, setEmps] = useState([]);
  const [att, setAtt] = useState([]);
  const [pay, setPay] = useState([]);
  const [eOpen, setEOpen] = useState(false);
  const [aOpen, setAOpen] = useState(false);
  const [pOpen, setPOpen] = useState(false);
  const [eForm, setEForm] = useState({ name: "", emp_no: "", role: "machine_operator", department: "Shopfloor", monthly_salary: 0, shift: "Day" });
  const [aForm, setAForm] = useState({ employee_id: "", date: "", in_time: "09:00", out_time: "18:00", hours: 8, overtime_hours: 0, status: "present" });
  const [pForm, setPForm] = useState({ employee_id: "", month: "", days_worked: 26, basic: 0, ot_amount: 0, deductions: 0 });

  const load = async () => {
    const [e, a, p] = await Promise.all([api.get("/employees"), api.get("/attendance"), api.get("/payroll")]);
    setEmps(e.data); setAtt(a.data); setPay(p.data);
  };
  useEffect(() => { load(); }, []);

  const approvePay = async (id) => { await api.post(`/payroll/${id}/approve`, { decision: "approved" }); load(); };

  return (
    <div data-testid="hr-page">
      <PageHeader title="HR & Payroll" subtitle="Employees, attendance, payroll with approval." />
      <div className="tab-list">
        <button className={`tab-item ${tab === "employees" ? "active" : ""}`} onClick={() => setTab("employees")} data-testid="hr-tab-emp">Employees</button>
        <button className={`tab-item ${tab === "attendance" ? "active" : ""}`} onClick={() => setTab("attendance")} data-testid="hr-tab-att">Attendance</button>
        <button className={`tab-item ${tab === "payroll" ? "active" : ""}`} onClick={() => setTab("payroll")} data-testid="hr-tab-pay">Payroll</button>
      </div>

      {tab === "employees" && (<>
        <div className="flex justify-end mb-3"><button className="btn-primary flex items-center gap-1.5" onClick={() => setEOpen(true)} data-testid="emp-create-btn"><Plus className="w-4 h-4" />New Employee</button></div>
        {emps.length === 0 ? <EmptyState title="No employees yet" /> : (
          <div className="card-surface overflow-hidden"><table className="data-table">
            <thead><tr><th>Emp No</th><th>Name</th><th>Role</th><th>Dept</th><th>Salary</th><th>Shift</th></tr></thead>
            <tbody>{emps.map(e => (
              <tr key={e.id} data-testid={`emp-row-${e.emp_no}`}><td className="mono text-blue-700">{e.emp_no}</td><td>{e.name}</td><td className="text-[11px] uppercase">{e.role}</td><td>{e.department}</td><td className="mono">₹{(e.monthly_salary || 0).toLocaleString("en-IN")}</td><td className="text-[12px]">{e.shift}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </>)}

      {tab === "attendance" && (<>
        <div className="flex justify-end mb-3"><button className="btn-primary flex items-center gap-1.5" onClick={() => setAOpen(true)} data-testid="att-create-btn"><Plus className="w-4 h-4" />Add Entry</button></div>
        {att.length === 0 ? <EmptyState title="No attendance records" /> : (
          <div className="card-surface overflow-hidden"><table className="data-table">
            <thead><tr><th>Emp ID</th><th>Date</th><th>In</th><th>Out</th><th>Hours</th><th>OT</th><th>Status</th></tr></thead>
            <tbody>{att.map(a => (
              <tr key={a.id} data-testid={`att-row-${a.id}`}><td className="mono text-[12px]">{(a.employee_id || "—").slice(0, 8)}</td><td className="mono">{a.date}</td><td className="mono">{a.in_time}</td><td className="mono">{a.out_time}</td><td className="mono">{a.hours}</td><td className="mono">{a.overtime_hours}</td><td><StatusBadge status={a.status} /></td></tr>
            ))}</tbody>
          </table></div>
        )}
      </>)}

      {tab === "payroll" && (<>
        <div className="flex justify-end mb-3"><button className="btn-primary flex items-center gap-1.5" onClick={() => setPOpen(true)} data-testid="pay-create-btn"><Plus className="w-4 h-4" />New Payroll</button></div>
        {pay.length === 0 ? <EmptyState title="No payroll records" /> : (
          <div className="card-surface overflow-hidden"><table className="data-table">
            <thead><tr><th>Emp</th><th>Month</th><th>Days</th><th>Basic</th><th>OT</th><th>Net</th><th>Status</th><th></th></tr></thead>
            <tbody>{pay.map(p => (
              <tr key={p.id} data-testid={`pay-row-${p.id}`}><td className="mono text-[12px]">{(p.employee_id || "—").slice(0, 8)}</td><td className="mono">{p.month}</td><td className="mono">{p.days_worked}</td><td className="mono">₹{(p.basic || 0).toLocaleString("en-IN")}</td><td className="mono">₹{(p.ot_amount || 0).toLocaleString("en-IN")}</td><td className="mono font-medium">₹{(p.net || 0).toLocaleString("en-IN")}</td><td><StatusBadge status={p.status} /></td><td>{p.status === "pending_approval" && <button className="btn-secondary !py-1 !text-[11px]" onClick={() => approvePay(p.id)} data-testid={`pay-approve-${p.id}`}>Approve</button>}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </>)}

      <Modal open={eOpen} onClose={() => setEOpen(false)} title="New Employee"><div className="grid grid-cols-2 gap-4">
        <Field label="Emp No"><input className="input-field" value={eForm.emp_no} onChange={e => setEForm({...eForm, emp_no: e.target.value})} data-testid="emp-form-no" /></Field>
        <Field label="Name"><input className="input-field" value={eForm.name} onChange={e => setEForm({...eForm, name: e.target.value})} data-testid="emp-form-name" /></Field>
        <Field label="Role"><input className="input-field" value={eForm.role} onChange={e => setEForm({...eForm, role: e.target.value})} data-testid="emp-form-role" /></Field>
        <Field label="Department"><input className="input-field" value={eForm.department} onChange={e => setEForm({...eForm, department: e.target.value})} data-testid="emp-form-dept" /></Field>
        <Field label="Monthly Salary"><input type="number" className="input-field" value={eForm.monthly_salary} onChange={e => setEForm({...eForm, monthly_salary: Number(e.target.value)})} data-testid="emp-form-sal" /></Field>
        <Field label="Shift"><input className="input-field" value={eForm.shift} onChange={e => setEForm({...eForm, shift: e.target.value})} data-testid="emp-form-shift" /></Field>
      </div><div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setEOpen(false)}>Cancel</button><button className="btn-primary" onClick={async () => { await api.post("/employees", eForm); setEOpen(false); load(); }} data-testid="emp-submit-btn">Save</button></div></Modal>

      <Modal open={aOpen} onClose={() => setAOpen(false)} title="Add Attendance"><div className="grid grid-cols-2 gap-4">
        <Field label="Employee ID"><input className="input-field" value={aForm.employee_id} onChange={e => setAForm({...aForm, employee_id: e.target.value})} data-testid="att-form-emp" /></Field>
        <Field label="Date"><input type="date" className="input-field" value={aForm.date} onChange={e => setAForm({...aForm, date: e.target.value})} data-testid="att-form-date" /></Field>
        <Field label="In Time"><input className="input-field" value={aForm.in_time} onChange={e => setAForm({...aForm, in_time: e.target.value})} data-testid="att-form-in" /></Field>
        <Field label="Out Time"><input className="input-field" value={aForm.out_time} onChange={e => setAForm({...aForm, out_time: e.target.value})} data-testid="att-form-out" /></Field>
        <Field label="Hours"><input type="number" className="input-field" value={aForm.hours} onChange={e => setAForm({...aForm, hours: Number(e.target.value)})} data-testid="att-form-hours" /></Field>
        <Field label="OT Hours"><input type="number" className="input-field" value={aForm.overtime_hours} onChange={e => setAForm({...aForm, overtime_hours: Number(e.target.value)})} data-testid="att-form-ot" /></Field>
      </div><div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setAOpen(false)}>Cancel</button><button className="btn-primary" onClick={async () => { await api.post("/attendance", aForm); setAOpen(false); load(); }} data-testid="att-submit-btn">Save</button></div></Modal>

      <Modal open={pOpen} onClose={() => setPOpen(false)} title="New Payroll"><div className="grid grid-cols-2 gap-4">
        <Field label="Employee ID"><input className="input-field" value={pForm.employee_id} onChange={e => setPForm({...pForm, employee_id: e.target.value})} data-testid="pay-form-emp" /></Field>
        <Field label="Month (YYYY-MM)"><input className="input-field" value={pForm.month} onChange={e => setPForm({...pForm, month: e.target.value})} data-testid="pay-form-month" /></Field>
        <Field label="Days Worked"><input type="number" className="input-field" value={pForm.days_worked} onChange={e => setPForm({...pForm, days_worked: Number(e.target.value)})} data-testid="pay-form-days" /></Field>
        <Field label="Basic"><input type="number" className="input-field" value={pForm.basic} onChange={e => setPForm({...pForm, basic: Number(e.target.value)})} data-testid="pay-form-basic" /></Field>
        <Field label="OT Amount"><input type="number" className="input-field" value={pForm.ot_amount} onChange={e => setPForm({...pForm, ot_amount: Number(e.target.value)})} data-testid="pay-form-ot" /></Field>
        <Field label="Deductions"><input type="number" className="input-field" value={pForm.deductions} onChange={e => setPForm({...pForm, deductions: Number(e.target.value)})} data-testid="pay-form-ded" /></Field>
      </div><div className="flex justify-end gap-2 mt-4"><button className="btn-secondary" onClick={() => setPOpen(false)}>Cancel</button><button className="btn-primary" onClick={async () => { await api.post("/payroll", pForm); setPOpen(false); load(); }} data-testid="pay-submit-btn">Save</button></div></Modal>
    </div>
  );
}
