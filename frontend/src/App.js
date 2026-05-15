import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Layout from "./components/Layout";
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

function Shell({ children }) {
  return (
    <ProtectedRoute>
      <Layout>{children}</Layout>
    </ProtectedRoute>
  );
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
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
