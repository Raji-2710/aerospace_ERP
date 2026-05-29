import React, { useEffect, useState, useRef } from "react";
import { api } from "../lib/api";
import { Bell } from "lucide-react";

export default function NotificationBell() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  const load = async () => {
    try { const { data } = await api.get("/notifications?limit=20"); setItems(data); } catch {}
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 30000);
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => { clearInterval(t); document.removeEventListener("mousedown", h); };
  }, []);

  const unread = items.filter(n => !n.read).length;
  const markRead = async (n) => {
    await api.post(`/notifications/${n.id}/read`);
    load();
    if (n.link) window.location.href = n.link;
  };
  const markAll = async () => { await api.post("/notifications/mark-all-read"); load(); };

  return (
    <div className="relative" ref={ref}>
      <button className="btn-secondary !py-1.5 relative" onClick={() => setOpen(!open)} data-testid="notif-bell-btn">
        <Bell className="w-4 h-4" />
        {unread > 0 && <span className="absolute -top-1 -right-1 bg-red-600 text-white text-[10px] mono rounded-full w-4 h-4 flex items-center justify-center">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-12 w-80 bg-white border border-gray-200 rounded-md shadow-md z-50" data-testid="notif-dropdown">
          <div className="flex items-center justify-between px-3 py-2 border-b border-gray-200">
            <div className="h-card-title">Notifications</div>
            {unread > 0 && <button className="text-[11px] text-blue-600" onClick={markAll} data-testid="notif-mark-all">Mark all read</button>}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {items.length === 0 && <div className="p-4 text-center text-gray-400 text-sm">No notifications</div>}
            {items.map(n => (
              <button key={n.id} onClick={() => markRead(n)} className={`w-full text-left px-3 py-2 border-b border-gray-100 hover:bg-gray-50 ${!n.read ? "bg-blue-50/40" : ""}`} data-testid={`notif-item-${n.id}`}>
                <div className="flex items-center justify-between">
                  <div className="text-[13px] font-medium text-gray-900">{n.title}</div>
                  {!n.read && <span className="w-2 h-2 rounded-full bg-blue-600" />}
                </div>
                <div className="text-[12px] text-gray-600 mt-0.5">{n.body}</div>
                <div className="text-[10px] text-gray-400 mono mt-1">{new Date(n.created_at).toLocaleString("en-IN")}</div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
