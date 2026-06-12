import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider, useAuth } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Layout from "./components/Layout";
import VendorLayout from "./components/VendorLayout";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import RFQs from "./pages/RFQs";
import { Quotations, POs, Jobs, VendorPOs } from "./pages/CommonPages";
import Procurement from "./pages/Procurement";
import Stores from "./pages/Stores";
import QC from "./pages/QC";
import Dispatch from "./pages/Dispatch";
import HR from "./pages/HR";
import { Production, Machines, Accounts, Documents, Feedback } from "./pages/SimplePages";
import { Admin, Audit } from "./pages/AdminPages";
import VendorPortal, { VendorProfile, VendorDocs } from "./pages/VendorPortal";
import Lots from "./pages/Lots";
import RouteCards from "./pages/RouteCards";
import FAIR from "./pages/FAIR";
import Reports from "./pages/Reports";
import CustomerLayout from "./components/CustomerLayout";
import CustomerPortal, { CustomerDispatches, CustomerInvoices } from "./pages/CustomerPortal";
import Profile from "./pages/Profile";
import Integrations from "./pages/Integrations";

function Shell({ children }) {
  return (
    <ProtectedRoute>
      <RoleGate>{children}</RoleGate>
    </ProtectedRoute>
  );
}

function VendorShell({ children }) {
  return (
    <ProtectedRoute>
      <VendorOnlyGate>{children}</VendorOnlyGate>
    </ProtectedRoute>
  );
}

function RoleGate({ children }) {
  const { user } = useAuth();
  if (user?.role === "vendor") return <Navigate to="/vendor" replace />;
  if (user?.role === "customer") return <Navigate to="/customer" replace />;
  return <Layout>{children}</Layout>;
}

function VendorOnlyGate({ children }) {
  const { user } = useAuth();
  if (user?.role !== "vendor") return <Navigate to="/" replace />;
  return <VendorLayout>{children}</VendorLayout>;
}

function CustomerOnlyGate({ children }) {
  const { user } = useAuth();
  if (user?.role !== "customer") return <Navigate to="/" replace />;
  return <CustomerLayout>{children}</CustomerLayout>;
}

function CustomerShell({ children }) {
  return <ProtectedRoute><CustomerOnlyGate>{children}</CustomerOnlyGate></ProtectedRoute>;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Toaster position="top-right" />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<Shell><Dashboard /></Shell>} />
          <Route path="/rfqs" element={<Shell><RFQs /></Shell>} />
          <Route path="/quotations" element={<Shell><Quotations /></Shell>} />
          <Route path="/pos" element={<Shell><POs /></Shell>} />
          <Route path="/jobs" element={<Shell><Jobs /></Shell>} />
          <Route path="/route-cards" element={<Shell><RouteCards /></Shell>} />
          <Route path="/lots" element={<Shell><Lots /></Shell>} />
          <Route path="/fair" element={<Shell><FAIR /></Shell>} />
          <Route path="/procurement" element={<Shell><Procurement /></Shell>} />
          <Route path="/procurement/vendor-pos" element={<Shell><VendorPOs /></Shell>} />
          <Route path="/stores" element={<Shell><Stores /></Shell>} />
          <Route path="/production" element={<Shell><Production /></Shell>} />
          <Route path="/qc" element={<Shell><QC /></Shell>} />
          <Route path="/dispatch" element={<Shell><Dispatch /></Shell>} />
          <Route path="/machines" element={<Shell><Machines /></Shell>} />
          <Route path="/hr" element={<Shell><HR /></Shell>} />
          <Route path="/accounts" element={<Shell><Accounts /></Shell>} />
          <Route path="/documents" element={<Shell><Documents /></Shell>} />
          <Route path="/feedback" element={<Shell><Feedback /></Shell>} />
          <Route path="/admin" element={<Shell><Admin /></Shell>} />
          <Route path="/audit" element={<Shell><Audit /></Shell>} />
          <Route path="/vendor" element={<VendorShell><VendorPortal /></VendorShell>} />
          <Route path="/vendor/documents" element={<VendorShell><VendorDocs /></VendorShell>} />
          <Route path="/vendor/profile" element={<VendorShell><VendorProfile /></VendorShell>} />
          <Route path="/customer" element={<CustomerShell><CustomerPortal /></CustomerShell>} />
          <Route path="/customer/jobs" element={<CustomerShell><CustomerPortal /></CustomerShell>} />
          <Route path="/customer/dispatches" element={<CustomerShell><CustomerDispatches /></CustomerShell>} />
          <Route path="/customer/invoices" element={<CustomerShell><CustomerInvoices /></CustomerShell>} />
          <Route path="/reports" element={<Shell><Reports /></Shell>} />
          <Route path="/integrations" element={<Shell><Integrations /></Shell>} />
          <Route path="/profile" element={<Shell><Profile /></Shell>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
