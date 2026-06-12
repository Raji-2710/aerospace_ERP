import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { FileText, Briefcase, Truck, Wallet, LogOut, Plus } from "lucide-react";

export default function CustomerLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const handleLogout = async () => { await logout(); navigate("/login"); };
  const items = [
    { to: "/customer", label: "My RFQs", icon: FileText, testid: "customer-nav-rfqs" },
    { to: "/customer/jobs", label: "Order Status", icon: Briefcase, testid: "customer-nav-jobs" },
    { to: "/customer/dispatches", label: "Dispatches", icon: Truck, testid: "customer-nav-dispatches" },
    { to: "/customer/invoices", label: "Invoices", icon: Wallet, testid: "customer-nav-invoices" },
  ];
  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="w-[240px] flex-shrink-0 bg-[#0B3D2E] text-white flex flex-col">
        <div className="px-4 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-white rounded-md flex items-center justify-center p-1">
              <img src="/logo.png" alt="S & U MEK" className="w-full h-full object-contain" />
            </div>
            <div><div className="text-[13px] font-semibold leading-tight">Customer Portal</div><div className="text-[10px] text-emerald-200 uppercase tracking-wider">S & U MEK</div></div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto py-2 px-2">
          {items.map((it) => (
            <NavLink key={it.to} to={it.to} end={it.to === "/customer"} data-testid={it.testid}
              className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-md text-[13px] transition-colors mb-0.5 ${isActive ? "bg-white text-[#0B3D2E] font-medium" : "text-emerald-100 hover:bg-white/10"}`}>
              <it.icon className="w-4 h-4" strokeWidth={1.75} /><span>{it.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 p-3">
          <div className="text-[11px] text-emerald-200">Signed in as</div>
          <div className="text-[13px] font-medium truncate" data-testid="customer-user-name">{user?.name}</div>
          <div className="text-[11px] text-emerald-200 mt-0.5 mono">{user?.customer_name}</div>
          <button onClick={handleLogout} data-testid="customer-logout-button"
            className="mt-2 flex items-center gap-2 px-3 py-2 rounded-md text-[13px] text-red-200 hover:bg-white/10 w-full">
            <LogOut className="w-4 h-4" />Sign out
          </button>
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto bg-[#F9FAFB]">
        <div className="p-6 max-w-[1200px] mx-auto">{children}</div>
      </main>
    </div>
  );
}
