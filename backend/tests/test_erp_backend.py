"""Backend tests for S & U MEK Engineers ERP."""
import os
import time
import pytest
import requests

BASE = os.environ.get("REACT_APP_BACKEND_URL", "https://aerospace-workflow.preview.emergentagent.com").rstrip("/")
API = f"{BASE}/api"


def _login(email, password):
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": email, "password": password})
    return s, r


@pytest.fixture(scope="session")
def admin_session():
    s, r = _login("admin@sumek.com", "Admin@12345")
    assert r.status_code == 200, f"admin login: {r.status_code} {r.text}"
    return s, r.json()


@pytest.fixture(scope="session")
def director_session():
    s, r = _login("director@sumek.com", "Sumek@12345")
    assert r.status_code == 200, r.text
    return s, r.json()


@pytest.fixture(scope="session")
def operator_session():
    s, r = _login("operator@sumek.com", "Sumek@12345")
    assert r.status_code == 200, r.text
    return s, r.json()


# --- Auth ---
class TestAuth:
    def test_login_sets_cookies_returns_token(self, admin_session):
        s, data = admin_session
        assert data["email"] == "admin@sumek.com"
        assert data["role"] == "admin"
        assert "access_token" in data
        # Cookie names
        names = {c.name for c in s.cookies}
        assert "access_token" in names
        assert "refresh_token" in names

    def test_me_with_cookie(self, admin_session):
        s, _ = admin_session
        r = s.get(f"{API}/auth/me")
        assert r.status_code == 200
        assert r.json()["email"] == "admin@sumek.com"

    def test_invalid_login(self):
        # use a unique email to avoid brute force lockout interference
        r = requests.post(f"{API}/auth/login", json={"email": "nouser@sumek.com", "password": "wrong"})
        assert r.status_code == 401

    def test_brute_force_lockout(self):
        email = "lockout_target@sumek.com"  # never exists
        codes = []
        for _ in range(7):
            r = requests.post(f"{API}/auth/login", json={"email": email, "password": "bad"})
            codes.append(r.status_code)
        assert 429 in codes, f"expected 429 in {codes}"

    def test_logout(self, admin_session):
        s, _ = admin_session
        # don't actually log out the shared session - use a new one
        s2, _ = _login("hr@sumek.com", "Sumek@12345")
        r = s2.post(f"{API}/auth/logout")
        assert r.status_code == 200

    def test_register_requires_admin(self, operator_session):
        s, _ = operator_session
        r = s.post(f"{API}/auth/register", json={
            "email": "TEST_newop@sumek.com", "password": "Pass@12345", "name": "New Op", "role": "machine_operator"
        })
        assert r.status_code == 403

    def test_register_as_admin(self, admin_session):
        s, _ = admin_session
        email = f"TEST_user_{int(time.time())}@sumek.com"
        r = s.post(f"{API}/auth/register", json={
            "email": email, "password": "Pass@12345", "name": "Test User", "role": "machine_operator"
        })
        assert r.status_code == 200
        assert r.json()["email"] == email


# --- Dashboard ---
class TestDashboard:
    def test_kpis(self, admin_session):
        s, _ = admin_session
        r = s.get(f"{API}/dashboard/stats")
        assert r.status_code == 200
        d = r.json()
        for k in ["rfqs_pending", "quotations_pending", "active_projects", "jobs_delayed",
                  "procurement_pending", "production_bottlenecks", "qc_pending",
                  "dispatch_pending", "ncr_open", "director_approvals_pending"]:
            assert k in d
        # seeded values
        assert d["rfqs_pending"] >= 2
        assert d["quotations_pending"] >= 1
        assert d["active_projects"] >= 2
        assert d["jobs_delayed"] >= 1


# --- RFQ ---
class TestRFQ:
    def test_rfq_crud_and_approve(self, admin_session, operator_session, director_session):
        sa, _ = admin_session
        so, _ = operator_session
        sd, _ = director_session

        # operator creates
        r = so.post(f"{API}/rfqs", json={"customer": "TEST_Customer", "requirement_summary": "test"})
        assert r.status_code == 200
        rfq = r.json()
        rfq_id = rfq["id"]

        # list
        r = sa.get(f"{API}/rfqs")
        assert r.status_code == 200
        assert any(x["id"] == rfq_id for x in r.json())

        # patch
        r = sa.patch(f"{API}/rfqs/{rfq_id}", json={"priority": "high"})
        assert r.status_code == 200
        assert r.json()["priority"] == "high"

        # operator approval should NOT change status
        r = so.post(f"{API}/rfqs/{rfq_id}/approve", json={"decision": "approved"})
        assert r.status_code == 200
        assert r.json()["status"] != "feasibility_approved"

        # director approves -> status changes
        r = sd.post(f"{API}/rfqs/{rfq_id}/approve", json={"decision": "approved", "comments": "ok"})
        assert r.status_code == 200
        assert r.json()["status"] == "feasibility_approved"

        # approvals history
        r = sa.get(f"{API}/approvals/rfq/{rfq_id}")
        assert r.status_code == 200
        assert len(r.json()) >= 2


# --- Quotation, PO, Jobs ---
class TestQuotationPOJobs:
    def test_quotation_total_and_approve(self, admin_session, director_session):
        sa, _ = admin_session
        sd, _ = director_session
        body = {
            "customer": "TEST_C", "items": [{"qty": 10, "unit_price": 100}],
            "overheads": 100, "margin": 10, "tax_pct": 18
        }
        r = sa.post(f"{API}/quotations", json=body)
        assert r.status_code == 200
        q = r.json()
        # subtotal 1000 + 100 = 1100; *1.10 = 1210; *1.18 = 1427.8
        assert q["subtotal"] == 1000.0
        assert abs(q["total"] - 1427.8) < 0.5
        qid = q["id"]
        r = sd.post(f"{API}/quotations/{qid}/approve", json={"decision": "approved"})
        assert r.status_code == 200
        assert r.json()["status"] == "approved"

    def test_po_and_jobs(self, admin_session):
        s, _ = admin_session
        r = s.post(f"{API}/pos", json={"po_no": "TEST-PO-001", "customer": "TEST_C", "amount": 5000})
        assert r.status_code == 200
        po_id = r.json()["id"]
        r = s.post(f"{API}/jobs", json={"po_id": po_id, "customer": "TEST_C", "description": "x"})
        assert r.status_code == 200
        jid = r.json()["id"]
        r = s.patch(f"{API}/jobs/{jid}", json={"progress_pct": 50})
        assert r.status_code == 200
        assert r.json()["progress_pct"] == 50


# --- Procurement ---
class TestProcurement:
    def test_pr_vendor_vendorpo_grn(self, admin_session, director_session):
        sa, _ = admin_session
        sd, _ = director_session
        r = sa.post(f"{API}/purchase-requisitions", json={"items": [{"item": "TEST_x", "qty": 5}]})
        assert r.status_code == 200
        pr_id = r.json()["id"]
        r = sa.post(f"{API}/purchase-requisitions/{pr_id}/approve", json={"decision": "approved"})
        assert r.status_code == 200
        assert r.json()["status"] == "approved"

        r = sa.post(f"{API}/vendors", json={"name": "TEST_Vendor"})
        assert r.status_code == 200
        vendor_id = r.json()["id"]

        r = sa.post(f"{API}/vendor-pos", json={"pr_id": pr_id, "vendor_id": vendor_id, "amount": 1000})
        assert r.status_code == 200
        vpo_id = r.json()["id"]
        r = sd.post(f"{API}/vendor-pos/{vpo_id}/approve", json={"decision": "approved"})
        assert r.status_code == 200
        assert r.json()["status"] == "released"

        r = sa.post(f"{API}/grns", json={"vendor_po_id": vpo_id, "items": [{"item": "x", "qty": 5}]})
        assert r.status_code == 200


# --- Stores ---
class TestStores:
    def test_stock_and_movement(self, admin_session):
        s, _ = admin_session
        code = f"TEST_ITEM_{int(time.time())}"
        r = s.post(f"{API}/stock", json={"item_code": code, "name": "Test", "qty": 100, "uom": "kg"})
        assert r.status_code == 200
        # issue 20 -> 80
        r = s.post(f"{API}/stores-movements", json={"item_code": code, "qty": 20, "type": "issue"})
        assert r.status_code == 200
        r = s.get(f"{API}/stock")
        stock = next((x for x in r.json() if x["item_code"] == code), None)
        assert stock and stock["qty"] == 80
        # receive 30 -> 110
        r = s.post(f"{API}/stores-movements", json={"item_code": code, "qty": 30, "type": "receive"})
        assert r.status_code == 200
        r = s.get(f"{API}/stock")
        stock = next((x for x in r.json() if x["item_code"] == code), None)
        assert stock["qty"] == 110


# --- QC ---
class TestQC:
    def test_inspection_and_ncr(self, admin_session):
        s, _ = admin_session
        r = s.post(f"{API}/inspections", json={"type": "in_process", "target_type": "job", "target_id": "x"})
        assert r.status_code == 200
        iid = r.json()["id"]
        r = s.patch(f"{API}/inspections/{iid}", json={"status": "accepted"})
        assert r.status_code == 200
        assert r.json()["status"] == "accepted"
        r = s.post(f"{API}/ncrs", json={"description": "TEST defect", "severity": "minor"})
        assert r.status_code == 200


# --- Dispatch ---
class TestDispatch:
    def test_dispatch_approve(self, admin_session, director_session):
        sa, _ = admin_session
        sd, _ = director_session
        r = sa.post(f"{API}/dispatches", json={"customer": "TEST_C", "qc_clearance": True,
                                               "stores_clearance": True, "packing_verified": True})
        assert r.status_code == 200
        did = r.json()["id"]
        r = sd.post(f"{API}/dispatches/{did}/approve", json={"decision": "approved"})
        assert r.status_code == 200
        assert r.json()["status"] == "dispatched"


# --- HR / Payroll ---
class TestHR:
    def test_hr_full(self, admin_session, director_session):
        sa, _ = admin_session
        sd, _ = director_session
        r = sa.post(f"{API}/employees", json={"name": "TEST_Emp", "monthly_salary": 30000})
        assert r.status_code == 200
        eid = r.json()["id"]
        r = sa.post(f"{API}/attendance", json={"employee_id": eid, "hours": 8})
        assert r.status_code == 200
        r = sa.post(f"{API}/payroll", json={"employee_id": eid, "month": "2026-01",
                                             "basic": 30000, "ot_amount": 2000, "deductions": 1000})
        assert r.status_code == 200
        assert r.json()["net"] == 31000
        pid = r.json()["id"]
        r = sd.post(f"{API}/payroll/{pid}/approve", json={"decision": "approved"})
        assert r.status_code == 200
        assert r.json()["status"] == "approved"


# --- Accounts ---
class TestAccounts:
    def test_invoices_vendor_bills(self, admin_session):
        s, _ = admin_session
        r = s.post(f"{API}/invoices", json={"customer": "TEST_C", "amount": 1000})
        assert r.status_code == 200
        r = s.get(f"{API}/invoices")
        assert r.status_code == 200
        r = s.post(f"{API}/vendor-bills", json={"vendor_name": "TEST_V", "amount": 500})
        assert r.status_code == 200
        r = s.get(f"{API}/vendor-bills")
        assert r.status_code == 200


# --- Documents + Comments ---
class TestDocsComments:
    def test_documents_and_comments(self, admin_session):
        s, _ = admin_session
        r = s.post(f"{API}/documents", json={"name": "TEST_doc", "entity_type": "rfq", "entity_id": "xyz"})
        assert r.status_code == 200
        did = r.json()["id"]
        r = s.get(f"{API}/documents", params={"entity_type": "rfq", "entity_id": "xyz"})
        assert r.status_code == 200
        assert any(d["id"] == did for d in r.json())
        r = s.post(f"{API}/documents/{did}/approve", json={"decision": "approved"})
        assert r.status_code == 200

        r = s.post(f"{API}/comments", json={"entity_type": "rfq", "entity_id": "xyz", "text": "TEST"})
        assert r.status_code == 200
        r = s.get(f"{API}/comments", params={"entity_type": "rfq", "entity_id": "xyz"})
        assert r.status_code == 200
        assert len(r.json()) >= 1


# --- Audit logs ---
class TestAudit:
    def test_admin_can_read(self, admin_session):
        s, _ = admin_session
        r = s.get(f"{API}/audit-logs")
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_operator_forbidden(self, operator_session):
        s, _ = operator_session
        r = s.get(f"{API}/audit-logs")
        assert r.status_code == 403
