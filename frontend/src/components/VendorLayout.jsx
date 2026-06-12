import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ShoppingCart, FolderOpen, LogOut, FileText } from "lucide-react";

export default function VendorLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const handleLogout = async () => { await logout(); navigate("/login"); };

  const items = [
    { to: "/vendor", label: "My Purchase Orders", icon: ShoppingCart, testid: "vendor-nav-pos" },
    { to: "/vendor/documents", label: "Certificates & Docs", icon: FolderOpen, testid: "vendor-nav-docs" },
    { to: "/vendor/profile", label: "Profile", icon: FileText, testid: "vendor-nav-profile" },
  ];

  return (
    <div className="flex h-screen overflow-hidden">
      <aside className="w-[240px] flex-shrink-0 bg-[#0F172A] text-white flex flex-col">
        <div className="px-4 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 bg-white rounded-md flex items-center justify-center p-1">
              <img src="/logo.png" alt="S & U MEK" className="w-full h-full object-contain" />
            </div>
            <div>
              <div className="text-[13px] font-semibold leading-tight">Vendor Portal</div>
              <div className="text-[10px] text-blue-300 uppercase tracking-wider">S & U MEK</div>
            </div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto py-2 px-2">
          {items.map((it) => (
            <NavLink key={it.to} to={it.to} end={it.to === "/vendor"} data-testid={it.testid}
              className={({ isActive }) => `flex items-center gap-3 px-3 py-2 rounded-md text-[13px] transition-colors mb-0.5 ${isActive ? "bg-white text-[#0F172A] font-medium" : "text-blue-100 hover:bg-white/10"}`}>
              <it.icon className="w-4 h-4" strokeWidth={1.75} />
              <span>{it.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 p-3">
          <div className="text-[11px] text-blue-300">Signed in as</div>
          <div className="text-[13px] font-medium truncate" data-testid="vendor-user-name">{user?.name}</div>
          <div className="text-[11px] text-blue-300 mt-0.5 mono">{user?.email}</div>
          <button onClick={handleLogout} data-testid="vendor-logout-button"
            className="mt-2 flex items-center gap-2 px-3 py-2 rounded-md text-[13px] text-red-300 hover:bg-white/10 w-full">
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
