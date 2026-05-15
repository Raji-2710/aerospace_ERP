import React from "react";

export function PageHeader({ title, subtitle, actions, testid }) {
  return (
    <div className="flex items-start justify-between mb-6" data-testid={testid}>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-gray-900">{title}</h1>
        {subtitle && <p className="text-sm text-gray-500 mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function StatusBadge({ status }) {
  const s = (status || "").toLowerCase();
  let cls = "status-default";
  if (s.includes("pending") || s.includes("draft")) cls = "status-pending";
  else if (s.includes("approved") || s.includes("completed") || s.includes("dispatched") || s.includes("closed")) cls = "status-completed";
  else if (s.includes("rejected") || s.includes("delayed") || s.includes("blocked") || s.includes("open")) cls = "status-delayed";
  else if (s.includes("progress") || s.includes("active") || s.includes("released") || s.includes("running")) cls = "status-active";
  const label = (status || "—").replace(/_/g, " ");
  return <span className={`status-badge ${cls}`}>{label}</span>;
}

export function EmptyState({ title = "Nothing here yet", description, action }) {
  return (
    <div className="card-surface p-12 text-center">
      <img
        src="https://static.prod-images.emergentagent.com/jobs/4ed79f0e-0d99-444d-a243-e97fdfa7e9a6/images/32e147d3483efe2ca1108ad2d324154b13c2ed82cac660068d6e31cd367f3361.png"
        alt="" className="w-24 h-24 mx-auto mb-4 opacity-80" />
      <h3 className="text-base font-medium text-gray-900">{title}</h3>
      {description && <p className="text-sm text-gray-500 mt-1">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function KpiTile({ label, value, accent = "blue", testid, onClick }) {
  const colors = {
    blue: "text-blue-600",
    amber: "text-amber-600",
    red: "text-red-600",
    emerald: "text-emerald-600",
    gray: "text-gray-700",
  };
  return (
    <button onClick={onClick} className="kpi-tile text-left" data-testid={testid}>
      <div className="kpi-label">{label}</div>
      <div className={`kpi-value ${colors[accent] || colors.gray}`}>{value ?? "—"}</div>
    </button>
  );
}

export function Field({ label, children }) {
  return (
    <label className="block">
      <span className="label-field">{label}</span>
      {children}
    </label>
  );
}

export function Modal({ open, onClose, title, children, testid }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose} data-testid={testid || "modal"}>
      <div className="bg-white rounded-md border border-gray-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3">
          <h3 className="text-[15px] font-semibold">{title}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-lg" data-testid="modal-close-btn">×</button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
