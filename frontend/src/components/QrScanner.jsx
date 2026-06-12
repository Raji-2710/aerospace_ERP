import React, { useEffect, useRef, useState } from "react";
import { Html5Qrcode } from "html5-qrcode";
import { api } from "../lib/api";
import { Modal } from "./UI";
import { ScanLine, X } from "lucide-react";

export default function QrScanner({ onResult }) {
  const [open, setOpen] = useState(false);
  const [manual, setManual] = useState("");
  const [result, setResult] = useState(null);
  const [err, setErr] = useState("");
  const scannerRef = useRef(null);
  const elemId = "qr-reader-box";

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const start = async () => {
      try {
        const html5 = new Html5Qrcode(elemId);
        scannerRef.current = html5;
        await html5.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          async (text) => {
            if (cancelled) return;
            await html5.stop();
            await lookup(text);
          },
          () => {}
        );
      } catch (e) { setErr(`Camera unavailable: ${e.message || e}`); }
    };
    start();
    return () => {
      cancelled = true;
      const s = scannerRef.current;
      if (s) { try { s.stop().then(() => s.clear()).catch(() => {}); } catch {} }
    };
  }, [open]);

  const lookup = async (code) => {
    setErr("");
    try {
      const { data } = await api.get(`/qr/lookup?code=${encodeURIComponent(code)}`);
      setResult({ code, ...data });
      if (onResult) onResult({ code, ...data });
    } catch (e) { setErr("Lookup failed"); }
  };

  const reset = () => { setResult(null); setManual(""); setErr(""); };

  return (
    <>
      <button className="btn-secondary flex items-center gap-1.5" onClick={() => { reset(); setOpen(true); }} data-testid="qr-scan-btn">
        <ScanLine className="w-4 h-4" />Scan QR
      </button>
      <Modal open={open} onClose={() => { setOpen(false); reset(); }} title="QR / Barcode Scan" testid="qr-scan-modal">
        {!result && (
          <>
            <div id={elemId} className="w-full bg-black rounded-md overflow-hidden" style={{ minHeight: 280 }} data-testid="qr-reader-box" />
            <div className="mt-3 text-[12px] text-gray-500">Point camera at a lot, GRN, inspection, dispatch or job QR.</div>
            <div className="mt-3 border-t border-gray-200 pt-3">
              <div className="label-field mb-1">Manual entry</div>
              <div className="flex gap-2">
                <input className="input-field" placeholder="e.g. LOT-RAW-AL7075-001" value={manual} onChange={e => setManual(e.target.value)} data-testid="qr-manual-input" />
                <button className="btn-primary" onClick={() => manual && lookup(manual)} data-testid="qr-manual-submit">Lookup</button>
              </div>
            </div>
          </>
        )}
        {err && <div className="mt-3 text-sm text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-2" data-testid="qr-error">{err}</div>}
        {result && (
          <div className="space-y-3" data-testid="qr-result">
            <div className="text-[13px]"><span className="label-field">Scanned</span><span className="mono">{result.code}</span></div>
            {result.entity ? (
              <>
                <div className="text-[13px]"><span className="label-field">Entity</span><span className="uppercase text-[11px]">{result.entity}</span></div>
                <pre className="text-[11px] bg-gray-50 p-3 rounded border border-gray-200 max-h-80 overflow-y-auto">{JSON.stringify(result.data, null, 2)}</pre>
              </>
            ) : <div className="text-sm text-gray-500">No matching record found.</div>}
            <button className="btn-secondary" onClick={reset} data-testid="qr-scan-again">Scan again</button>
          </div>
        )}
      </Modal>
    </>
  );
}
