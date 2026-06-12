import React, { useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  LayoutDashboard, FileText, Receipt, ScrollText, Briefcase,
  ShoppingCart, Boxes, Factory, ShieldCheck, Truck,
  Users, Wallet, FolderOpen, Settings, History, LogOut,
  Wrench, Search, Bell, ClipboardCheck, GitBranch, Route, Award, BarChart3, User as UserIcon, Plug,
} from "lucide-react";
import NotificationBell from "./NotificationBell";

const navGroups = [
  {
    label: "Operations",
    items: [
      { to: "/", label: "Dashboard", icon: LayoutDashboard, testid: "sidebar-nav-dashboard" },
      { to: "/rfqs", label: "RFQ Management", icon: FileText, testid: "sidebar-nav-rfqs" },
      { to: "/quotations", label: "Quotations", icon: Receipt, testid: "sidebar-nav-quotations" },
      { to: "/pos", label: "Customer POs", icon: ScrollText, testid: "sidebar-nav-pos" },
      { to: "/jobs", label: "Projects / Jobs", icon: Briefcase, testid: "sidebar-nav-jobs" },
      { to: "/route-cards", label: "Route Cards", icon: Route, testid: "sidebar-nav-routecards" },
    ],
  },
  {
    label: "Execution",
    items: [
      { to: "/procurement", label: "Procurement", icon: ShoppingCart, testid: "sidebar-nav-procurement" },
      { to: "/stores", label: "Stores & Inventory", icon: Boxes, testid: "sidebar-nav-stores" },
      { to: "/lots", label: "Lots & Traceability", icon: GitBranch, testid: "sidebar-nav-lots" },
      { to: "/production", label: "Production", icon: Factory, testid: "sidebar-nav-production" },
      { to: "/qc", label: "QC & NCR · CAPA", icon: ShieldCheck, testid: "sidebar-nav-qc" },
      { to: "/fair", label: "FAIR", icon: Award, testid: "sidebar-nav-fair" },
      { to: "/dispatch", label: "Dispatch", icon: Truck, testid: "sidebar-nav-dispatch" },
      { to: "/machines", label: "Machines & Calibration", icon: Wrench, testid: "sidebar-nav-machines" },
    ],
  },
  {
    label: "Admin",
    items: [
      { to: "/hr", label: "HR & Payroll", icon: Users, testid: "sidebar-nav-hr" },
      { to: "/accounts", label: "Accounts", icon: Wallet, testid: "sidebar-nav-accounts" },
      { to: "/documents", label: "Documents", icon: FolderOpen, testid: "sidebar-nav-documents" },
      { to: "/feedback", label: "Customer Feedback", icon: ClipboardCheck, testid: "sidebar-nav-feedback" },
      { to: "/admin", label: "Users · Approval Rules", icon: Settings, testid: "sidebar-nav-admin" },
      { to: "/audit", label: "Audit Logs", icon: History, testid: "sidebar-nav-audit" },
      { to: "/reports", label: "Reports & Analytics", icon: BarChart3, testid: "sidebar-nav-reports" },
      { to: "/integrations", label: "Integrations · Backup", icon: Plug, testid: "sidebar-nav-integrations" },
      { to: "/profile", label: "Profile & 2FA", icon: UserIcon, testid: "sidebar-nav-profile" },
    ],
  },
];

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside className="w-[240px] flex-shrink-0 bg-[#F3F4F6] border-r border-gray-200 flex flex-col">
        <div className="px-4 py-4 border-b border-gray-200">
          <div className="flex items-center gap-2.5">
            <img src="/logo.png" alt="S & U MEK" className="w-9 h-9 object-contain" />
            <div>
              <div className="text-[13px] font-semibold leading-tight">S & U MEK</div>
              <div className="text-[10px] text-gray-500 uppercase tracking-wider">Engineers ERP</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto py-2 px-2">
          {navGroups.map((g) => (
            <div key={g.label} className="mb-2">
              <div className="sidebar-section-label">{g.label}</div>
              {g.items.map((it) => (
                <NavLink
                  key={it.to}
                  to={it.to}
                  end={it.to === "/"}
                  data-testid={it.testid}
                  className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
                >
                  <it.icon className="w-4 h-4" strokeWidth={1.75} />
                  <span>{it.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="border-t border-gray-200 p-3">
          <div className="text-[11px] text-gray-500">Signed in as</div>
          <div className="text-[13px] font-medium truncate" data-testid="sidebar-user-name">{user?.name}</div>
          <div className="text-[11px] text-gray-500 mt-0.5 uppercase tracking-wide" data-testid="sidebar-user-role">{user?.role?.replace("_", " ")}</div>
          <button onClick={handleLogout} data-testid="sidebar-logout-button" className="mt-2 sidebar-link text-red-600 hover:bg-red-50">
            <LogOut className="w-4 h-4" />Sign out
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col overflow-hidden">
        <header className="h-16 bg-white border-b border-gray-200 flex items-center justify-between px-6 flex-shrink-0">
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Search className="w-4 h-4" />
            <input
              data-testid="topbar-search"
              type="text" value={search} onChange={(e) => setSearch(e.target.value)}
              placeholder="Search RFQs, jobs, POs…"
              className="bg-transparent border-none outline-none text-[13px] w-80 placeholder-gray-400"
            />
          </div>
          <div className="flex items-center gap-3">
            <NotificationBell />
            <div className="text-[12px] text-gray-500 mono">{new Date().toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</div>
          </div>
        </header>
        <main className="flex-1 overflow-y-auto bg-[#F9FAFB]">
          <div className="p-6 max-w-[1400px] mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}
