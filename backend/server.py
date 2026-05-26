from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import uuid
import logging
import secrets
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Dict, Any

import bcrypt
import jwt
from fastapi import FastAPI, APIRouter, HTTPException, Depends, Request, Response, Query, UploadFile, File
from fastapi.responses import FileResponse
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr, ConfigDict

# ---------------------------------------------------------------------------
# Setup
# ---------------------------------------------------------------------------
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

JWT_ALGORITHM = "HS256"
JWT_SECRET = os.environ["JWT_SECRET"]
FRONTEND_URL = os.environ.get("FRONTEND_URL", "http://localhost:3000")
UPLOAD_DIR = Path(os.environ.get("UPLOAD_DIR", str(ROOT_DIR.parent / "uploads")))
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
logger = logging.getLogger("sumek_erp")

app = FastAPI(title="S & U MEK Engineers ERP")
api = APIRouter(prefix="/api")

# ---------------------------------------------------------------------------
# Constants - roles & stages
# ---------------------------------------------------------------------------
ROLES = [
    "director", "admin", "ppc_owner", "design_owner", "production_owner",
    "qc_owner", "stores_owner", "procurement_owner", "accounts_owner",
    "hr_owner", "machine_operator", "inspector", "vendor",
]

DEPARTMENTS = [
    "Management", "PPC", "Design", "Production", "QC",
    "Stores", "Procurement", "Accounts", "HR", "Shopfloor",
]

WORKFLOW_STAGES = [
    "rfq", "feasibility", "costing", "quotation", "po_receipt",
    "dfm", "planning", "procurement", "inward", "stores",
    "maintenance", "production", "qc", "rework", "dispatch", "feedback",
]


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def create_access_token(user_id: str, email: str, role: str) -> str:
    payload = {
        "sub": user_id, "email": email, "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(hours=12),
        "type": "access",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def create_refresh_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
        "type": "refresh",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def set_auth_cookies(response: Response, access_token: str, refresh_token: str) -> None:
    response.set_cookie("access_token", access_token, httponly=True, secure=True,
                        samesite="none", max_age=12 * 3600, path="/")
    response.set_cookie("refresh_token", refresh_token, httponly=True, secure=True,
                        samesite="none", max_age=7 * 86400, path="/")


async def audit_log(user_id: Optional[str], action: str, entity: str,
                    entity_id: Optional[str] = None, meta: Optional[Dict[str, Any]] = None) -> None:
    await db.audit_logs.insert_one({
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "action": action,
        "entity": entity,
        "entity_id": entity_id,
        "meta": meta or {},
        "timestamp": now_iso(),
    })


def _strip_user(u: dict) -> dict:
    u = {k: v for k, v in u.items() if k != "_id" and k != "password_hash"}
    return u


async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "access":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
        if not user or not user.get("active", True):
            raise HTTPException(status_code=401, detail="User not found")
        return _strip_user(user)
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


def require_roles(*allowed: str):
    async def _checker(user: dict = Depends(get_current_user)) -> dict:
        if user.get("role") not in allowed and user.get("role") != "admin":
            raise HTTPException(status_code=403, detail="Forbidden: insufficient role")
        return user
    return _checker


def is_director_or_admin(user: dict) -> bool:
    return user.get("role") in ("director", "admin")


# ---------------------------------------------------------------------------
# Pydantic models
# ---------------------------------------------------------------------------
class UserOut(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str
    email: EmailStr
    name: str
    role: str
    department: Optional[str] = None
    active: bool = True
    created_at: str


class RegisterIn(BaseModel):
    email: EmailStr
    password: str
    name: str
    role: str = "machine_operator"
    department: Optional[str] = None


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class GenericId(BaseModel):
    id: str


def new_id() -> str:
    return str(uuid.uuid4())


# ---------------------------------------------------------------------------
# Auth endpoints
# ---------------------------------------------------------------------------
@api.post("/auth/register")
async def register(payload: RegisterIn, response: Response,
                   _admin: dict = Depends(require_roles("admin", "director", "hr_owner"))):
    email = payload.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email already registered")
    role = payload.role if payload.role in ROLES else "machine_operator"
    user = {
        "id": new_id(),
        "email": email,
        "password_hash": hash_password(payload.password),
        "name": payload.name,
        "role": role,
        "department": payload.department,
        "active": True,
        "created_at": now_iso(),
    }
    await db.users.insert_one(user)
    await audit_log(_admin["id"], "user.create", "user", user["id"], {"role": role})
    return _strip_user(user)


@api.post("/auth/login")
async def login(payload: LoginIn, response: Response, request: Request):
    email = payload.email.lower()
    # Behind k8s ingress request.client.host rotates across pods; prefer XFF first IP,
    # but fall back to email-only so brute-force lockout works regardless of network shape.
    xff = request.headers.get("x-forwarded-for", "")
    ip = xff.split(",")[0].strip() if xff else (request.client.host if request.client else "unknown")
    identifier = f"email:{email}"  # email-keyed: brute force targets a single account anyway
    _ = ip  # retained for future per-IP throttling

    attempts_doc = await db.login_attempts.find_one({"identifier": identifier})
    if attempts_doc:
        if attempts_doc.get("count", 0) >= 5:
            locked_until = attempts_doc.get("locked_until")
            if locked_until and datetime.fromisoformat(locked_until) > datetime.now(timezone.utc):
                raise HTTPException(status_code=429, detail="Too many failed attempts. Try later.")

    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password_hash"]):
        await db.login_attempts.update_one(
            {"identifier": identifier},
            {"$inc": {"count": 1},
             "$set": {"locked_until": (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()}},
            upsert=True,
        )
        raise HTTPException(status_code=401, detail="Invalid email or password")

    await db.login_attempts.delete_one({"identifier": identifier})

    access = create_access_token(user["id"], user["email"], user["role"])
    refresh = create_refresh_token(user["id"])
    set_auth_cookies(response, access, refresh)
    await audit_log(user["id"], "auth.login", "user", user["id"])
    return _strip_user(user) | {"access_token": access}


@api.post("/auth/logout")
async def logout(response: Response, user: dict = Depends(get_current_user)):
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    await audit_log(user["id"], "auth.logout", "user", user["id"])
    return {"ok": True}


@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user


@api.post("/auth/refresh")
async def refresh_token(request: Request, response: Response):
    token = request.cookies.get("refresh_token")
    if not token:
        raise HTTPException(status_code=401, detail="No refresh token")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        if payload.get("type") != "refresh":
            raise HTTPException(status_code=401, detail="Invalid token type")
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        access = create_access_token(user["id"], user["email"], user["role"])
        response.set_cookie("access_token", access, httponly=True, secure=True,
                            samesite="none", max_age=12 * 3600, path="/")
        return {"ok": True}
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


# ---------------------------------------------------------------------------
# Users / Roles / Departments admin
# ---------------------------------------------------------------------------
@api.get("/users")
async def list_users(user: dict = Depends(get_current_user)):
    users = await db.users.find({}, {"_id": 0, "password_hash": 0}).to_list(500)
    return users


@api.patch("/users/{user_id}")
async def update_user(user_id: str, body: dict,
                      admin: dict = Depends(require_roles("admin", "director", "hr_owner"))):
    allowed = {k: v for k, v in body.items() if k in ("name", "role", "department", "active")}
    if "role" in allowed and allowed["role"] not in ROLES:
        raise HTTPException(status_code=400, detail="Invalid role")
    if "password" in body:
        allowed["password_hash"] = hash_password(body["password"])
    await db.users.update_one({"id": user_id}, {"$set": allowed})
    await audit_log(admin["id"], "user.update", "user", user_id, allowed)
    user = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    return user


@api.get("/roles")
async def list_roles(user: dict = Depends(get_current_user)):
    return [{"key": r, "label": r.replace("_", " ").title()} for r in ROLES]


@api.get("/departments")
async def list_departments(user: dict = Depends(get_current_user)):
    return DEPARTMENTS


# ---------------------------------------------------------------------------
# Generic helpers for list / create / patch / get on a collection
# ---------------------------------------------------------------------------
async def coll_create(coll: str, doc: dict, user: dict, entity: str) -> dict:
    doc.setdefault("id", new_id())
    doc.setdefault("created_at", now_iso())
    doc["created_by"] = user["id"]
    doc["updated_at"] = now_iso()
    await db[coll].insert_one(doc)
    out = {k: v for k, v in doc.items() if k != "_id"}
    await audit_log(user["id"], f"{entity}.create", entity, doc["id"])
    return out


async def coll_list(coll: str, query: Optional[dict] = None, sort_field: str = "created_at",
                    limit: int = 500) -> List[dict]:
    q = query or {}
    cursor = db[coll].find(q, {"_id": 0}).sort(sort_field, -1).limit(limit)
    return await cursor.to_list(limit)


async def coll_get(coll: str, item_id: str) -> dict:
    doc = await db[coll].find_one({"id": item_id}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail=f"{coll} not found")
    return doc


async def coll_patch(coll: str, item_id: str, patch: dict, user: dict, entity: str) -> dict:
    patch = {k: v for k, v in patch.items() if k not in ("id", "_id", "created_at", "created_by")}
    patch["updated_at"] = now_iso()
    await db[coll].update_one({"id": item_id}, {"$set": patch})
    await audit_log(user["id"], f"{entity}.update", entity, item_id, patch)
    return await coll_get(coll, item_id)


# ---------------------------------------------------------------------------
# Approvals helper (generic sign-off)
# ---------------------------------------------------------------------------
async def add_approval(entity: str, entity_id: str, decision: str, user: dict, comments: str = ""):
    approval = {
        "id": new_id(),
        "entity": entity,
        "entity_id": entity_id,
        "approver_id": user["id"],
        "approver_name": user["name"],
        "approver_role": user["role"],
        "decision": decision,  # approved | rejected | signed_off
        "comments": comments,
        "timestamp": now_iso(),
    }
    await db.approvals.insert_one(approval)
    await audit_log(user["id"], f"{entity}.{decision}", entity, entity_id, {"comments": comments})
    return approval


@api.get("/approvals/{entity}/{entity_id}")
async def list_approvals(entity: str, entity_id: str, user: dict = Depends(get_current_user)):
    return await db.approvals.find({"entity": entity, "entity_id": entity_id}, {"_id": 0})\
        .sort("timestamp", 1).to_list(200)


# ---------------------------------------------------------------------------
# Module 1: RFQ
# ---------------------------------------------------------------------------
@api.post("/rfqs")
async def create_rfq(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "rfq_no": body.get("rfq_no") or f"RFQ-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "customer": body.get("customer", ""),
        "customer_contact": body.get("customer_contact", ""),
        "requirement_summary": body.get("requirement_summary", ""),
        "drawing_refs": body.get("drawing_refs", []),
        "missing_info": body.get("missing_info", []),
        "owner_role": body.get("owner_role", "ppc_owner"),
        "status": body.get("status", "pending_feasibility"),
        "priority": body.get("priority", "normal"),
        "due_date": body.get("due_date"),
    }
    return await coll_create("rfqs", doc, user, "rfq")


@api.get("/rfqs")
async def list_rfqs(user: dict = Depends(get_current_user), status: Optional[str] = None):
    q = {"status": status} if status else {}
    return await coll_list("rfqs", q)


@api.get("/rfqs/{rfq_id}")
async def get_rfq(rfq_id: str, user: dict = Depends(get_current_user)):
    return await coll_get("rfqs", rfq_id)


@api.patch("/rfqs/{rfq_id}")
async def patch_rfq(rfq_id: str, body: dict, user: dict = Depends(get_current_user)):
    return await coll_patch("rfqs", rfq_id, body, user, "rfq")


@api.post("/rfqs/{rfq_id}/approve")
async def approve_rfq(rfq_id: str, body: dict, user: dict = Depends(get_current_user)):
    await add_approval("rfq", rfq_id, body.get("decision", "approved"), user, body.get("comments", ""))
    if body.get("decision", "approved") == "approved" and is_director_or_admin(user):
        await db.rfqs.update_one({"id": rfq_id}, {"$set": {"status": "feasibility_approved", "updated_at": now_iso()}})
    return await coll_get("rfqs", rfq_id)


# ---------------------------------------------------------------------------
# Module 2 & 3: Feasibility + Costing
# ---------------------------------------------------------------------------
@api.post("/feasibility")
async def create_feasibility(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "rfq_id": body.get("rfq_id"),
        "drawing_review": body.get("drawing_review", ""),
        "critical_dimensions": body.get("critical_dimensions", []),
        "machine_capability": body.get("machine_capability", ""),
        "tooling_fixtures": body.get("tooling_fixtures", ""),
        "special_processes": body.get("special_processes", []),
        "risks": body.get("risks", []),
        "conclusion": body.get("conclusion", "feasible"),
        "status": body.get("status", "draft"),
    }
    return await coll_create("feasibility", doc, user, "feasibility")


@api.get("/feasibility")
async def list_feasibility(rfq_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"rfq_id": rfq_id} if rfq_id else {}
    return await coll_list("feasibility", q)


@api.patch("/feasibility/{fid}")
async def patch_feasibility(fid: str, body: dict, user: dict = Depends(get_current_user)):
    return await coll_patch("feasibility", fid, body, user, "feasibility")


@api.post("/costings")
async def create_costing(body: dict, user: dict = Depends(get_current_user)):
    bom = body.get("bom", [])
    bom_cost = sum(float(i.get("qty", 0)) * float(i.get("unit_cost", 0)) for i in bom)
    doc = {
        "id": new_id(),
        "rfq_id": body.get("rfq_id"),
        "bom": bom,
        "bom_cost": round(bom_cost, 2),
        "machining_cost": float(body.get("machining_cost", 0)),
        "tooling_cost": float(body.get("tooling_cost", 0)),
        "special_process_cost": float(body.get("special_process_cost", 0)),
        "packing_logistics_cost": float(body.get("packing_logistics_cost", 0)),
        "overhead_pct": float(body.get("overhead_pct", 10)),
        "margin_pct": float(body.get("margin_pct", 15)),
        "status": body.get("status", "draft"),
    }
    sub = doc["bom_cost"] + doc["machining_cost"] + doc["tooling_cost"] + \
          doc["special_process_cost"] + doc["packing_logistics_cost"]
    with_overhead = sub * (1 + doc["overhead_pct"] / 100)
    total = with_overhead * (1 + doc["margin_pct"] / 100)
    doc["total"] = round(total, 2)
    return await coll_create("costings", doc, user, "costing")


@api.get("/costings")
async def list_costings(rfq_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"rfq_id": rfq_id} if rfq_id else {}
    return await coll_list("costings", q)


# ---------------------------------------------------------------------------
# Module 4: Quotation
# ---------------------------------------------------------------------------
@api.post("/quotations")
async def create_quotation(body: dict, user: dict = Depends(get_current_user)):
    items = body.get("items", [])
    subtotal = sum(float(i.get("qty", 0)) * float(i.get("unit_price", 0)) for i in items)
    doc = {
        "id": new_id(),
        "quote_no": body.get("quote_no") or f"QUO-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "rfq_id": body.get("rfq_id"),
        "customer": body.get("customer", ""),
        "items": items,
        "subtotal": round(subtotal, 2),
        "overheads": float(body.get("overheads", 0)),
        "margin": float(body.get("margin", 0)),
        "tax_pct": float(body.get("tax_pct", 18)),
        "delivery_days": int(body.get("delivery_days", 30)),
        "terms": body.get("terms", ""),
        "exclusions": body.get("exclusions", []),
        "status": body.get("status", "pending_approval"),
    }
    total = (subtotal + doc["overheads"]) * (1 + doc["margin"] / 100)
    doc["total"] = round(total * (1 + doc["tax_pct"] / 100), 2)
    return await coll_create("quotations", doc, user, "quotation")


@api.get("/quotations")
async def list_quotations(status: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"status": status} if status else {}
    return await coll_list("quotations", q)


@api.patch("/quotations/{qid}")
async def patch_quotation(qid: str, body: dict, user: dict = Depends(get_current_user)):
    return await coll_patch("quotations", qid, body, user, "quotation")


@api.post("/quotations/{qid}/approve")
async def approve_quotation(qid: str, body: dict, user: dict = Depends(get_current_user)):
    decision = body.get("decision", "approved")
    await add_approval("quotation", qid, decision, user, body.get("comments", ""))
    if decision == "approved" and is_director_or_admin(user):
        await db.quotations.update_one({"id": qid}, {"$set": {"status": "approved", "updated_at": now_iso()}})
    elif decision == "rejected":
        await db.quotations.update_one({"id": qid}, {"$set": {"status": "rejected", "updated_at": now_iso()}})
    return await coll_get("quotations", qid)


# ---------------------------------------------------------------------------
# Module 5: PO Receipt & Project (Jobs)
# ---------------------------------------------------------------------------
@api.post("/pos")
async def create_po(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "po_no": body.get("po_no", ""),
        "quotation_id": body.get("quotation_id"),
        "customer": body.get("customer", ""),
        "amount": float(body.get("amount", 0)),
        "items": body.get("items", []),
        "delivery_date": body.get("delivery_date"),
        "status": body.get("status", "received"),
        "comparison_notes": body.get("comparison_notes", ""),
    }
    return await coll_create("pos", doc, user, "po")


@api.get("/pos")
async def list_pos(user: dict = Depends(get_current_user)):
    return await coll_list("pos")


@api.post("/jobs")
async def create_job(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "job_no": body.get("job_no") or f"JOB-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "po_id": body.get("po_id"),
        "customer": body.get("customer", ""),
        "description": body.get("description", ""),
        "owner_role": body.get("owner_role", "production_owner"),
        "assigned_to": body.get("assigned_to"),
        "start_date": body.get("start_date"),
        "due_date": body.get("due_date"),
        "status": body.get("status", "planning"),
        "priority": body.get("priority", "normal"),
        "progress_pct": int(body.get("progress_pct", 0)),
    }
    return await coll_create("jobs", doc, user, "job")


@api.get("/jobs")
async def list_jobs(status: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"status": status} if status else {}
    return await coll_list("jobs", q)


@api.get("/jobs/{job_id}")
async def get_job(job_id: str, user: dict = Depends(get_current_user)):
    return await coll_get("jobs", job_id)


@api.patch("/jobs/{job_id}")
async def patch_job(job_id: str, body: dict, user: dict = Depends(get_current_user)):
    return await coll_patch("jobs", job_id, body, user, "job")


# ---------------------------------------------------------------------------
# Module 6: DFM Pack
# ---------------------------------------------------------------------------
@api.post("/dfm")
async def create_dfm(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "job_id": body.get("job_id"),
        "operation_drawings": body.get("operation_drawings", []),
        "cnc_programs": body.get("cnc_programs", []),
        "fixtures": body.get("fixtures", []),
        "setup_sheets": body.get("setup_sheets", []),
        "process_sheets": body.get("process_sheets", []),
        "qc_plan": body.get("qc_plan", []),
        "revision": body.get("revision", "R0"),
        "status": body.get("status", "draft"),
    }
    return await coll_create("dfm", doc, user, "dfm")


@api.get("/dfm")
async def list_dfm(job_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"job_id": job_id} if job_id else {}
    return await coll_list("dfm", q)


@api.post("/dfm/{did}/approve")
async def approve_dfm(did: str, body: dict, user: dict = Depends(get_current_user)):
    await add_approval("dfm", did, body.get("decision", "approved"), user, body.get("comments", ""))
    if body.get("decision", "approved") == "approved" and is_director_or_admin(user):
        await db.dfm.update_one({"id": did}, {"$set": {"status": "approved", "updated_at": now_iso()}})
    return await coll_get("dfm", did)


# ---------------------------------------------------------------------------
# Module 8: Procurement
# ---------------------------------------------------------------------------
@api.post("/purchase-requisitions")
async def create_pr(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "pr_no": body.get("pr_no") or f"PR-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "job_id": body.get("job_id"),
        "requester_role": body.get("requester_role", user["role"]),
        "items": body.get("items", []),
        "urgency": body.get("urgency", "normal"),
        "status": body.get("status", "pending_approval"),
    }
    return await coll_create("purchase_requisitions", doc, user, "pr")


@api.get("/purchase-requisitions")
async def list_pr(status: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"status": status} if status else {}
    return await coll_list("purchase_requisitions", q)


@api.post("/purchase-requisitions/{pid}/approve")
async def approve_pr(pid: str, body: dict, user: dict = Depends(get_current_user)):
    await add_approval("pr", pid, body.get("decision", "approved"), user, body.get("comments", ""))
    if body.get("decision", "approved") == "approved":
        await db.purchase_requisitions.update_one({"id": pid}, {"$set": {"status": "approved", "updated_at": now_iso()}})
    return await coll_get("purchase_requisitions", pid)


@api.post("/vendors")
async def create_vendor(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "name": body.get("name", ""),
        "contact_person": body.get("contact_person", ""),
        "email": body.get("email", ""),
        "phone": body.get("phone", ""),
        "category": body.get("category", "raw_material"),
        "performance_score": float(body.get("performance_score", 0)),
        "is_active": bool(body.get("is_active", True)),
    }
    return await coll_create("vendors", doc, user, "vendor")


@api.get("/vendors")
async def list_vendors(user: dict = Depends(get_current_user)):
    return await coll_list("vendors")


@api.post("/vendor-pos")
async def create_vendor_po(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "po_no": body.get("po_no") or f"VPO-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "pr_id": body.get("pr_id"),
        "vendor_id": body.get("vendor_id"),
        "vendor_name": body.get("vendor_name", ""),
        "items": body.get("items", []),
        "amount": float(body.get("amount", 0)),
        "delivery_date": body.get("delivery_date"),
        "status": body.get("status", "pending_approval"),
    }
    return await coll_create("vendor_pos", doc, user, "vendor_po")


@api.get("/vendor-pos")
async def list_vendor_pos(user: dict = Depends(get_current_user)):
    return await coll_list("vendor_pos")


@api.post("/vendor-pos/{vid}/approve")
async def approve_vendor_po(vid: str, body: dict, user: dict = Depends(get_current_user)):
    await add_approval("vendor_po", vid, body.get("decision", "approved"), user, body.get("comments", ""))
    if body.get("decision", "approved") == "approved" and is_director_or_admin(user):
        await db.vendor_pos.update_one({"id": vid}, {"$set": {"status": "released", "updated_at": now_iso()}})
    return await coll_get("vendor_pos", vid)


# ---------------------------------------------------------------------------
# Module 9: GRN / Incoming Inspection
# ---------------------------------------------------------------------------
@api.post("/grns")
async def create_grn(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "grn_no": body.get("grn_no") or f"GRN-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "vendor_po_id": body.get("vendor_po_id"),
        "vendor_name": body.get("vendor_name", ""),
        "items": body.get("items", []),
        "mtc_refs": body.get("mtc_refs", []),
        "traceability_tag": body.get("traceability_tag", ""),
        "qr_code": body.get("qr_code", ""),
        "status": body.get("status", "pending_inspection"),
    }
    return await coll_create("grns", doc, user, "grn")


@api.get("/grns")
async def list_grns(user: dict = Depends(get_current_user)):
    return await coll_list("grns")


# ---------------------------------------------------------------------------
# Module 10: Stores & Inventory
# ---------------------------------------------------------------------------
@api.post("/stock")
async def upsert_stock(body: dict, user: dict = Depends(get_current_user)):
    item_code = body["item_code"]
    existing = await db.stock.find_one({"item_code": item_code})
    if existing:
        await db.stock.update_one({"item_code": item_code}, {"$set": {
            "name": body.get("name", existing.get("name")),
            "qty": float(body.get("qty", existing.get("qty", 0))),
            "min_stock": float(body.get("min_stock", existing.get("min_stock", 0))),
            "location": body.get("location", existing.get("location", "")),
            "uom": body.get("uom", existing.get("uom", "pcs")),
            "updated_at": now_iso(),
        }})
        return await db.stock.find_one({"item_code": item_code}, {"_id": 0})
    doc = {
        "id": new_id(),
        "item_code": item_code,
        "name": body.get("name", ""),
        "qty": float(body.get("qty", 0)),
        "min_stock": float(body.get("min_stock", 0)),
        "location": body.get("location", ""),
        "uom": body.get("uom", "pcs"),
    }
    return await coll_create("stock", doc, user, "stock")


@api.get("/stock")
async def list_stock(user: dict = Depends(get_current_user)):
    return await coll_list("stock", sort_field="item_code")


@api.post("/stores-movements")
async def create_movement(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "item_code": body.get("item_code"),
        "qty": float(body.get("qty", 0)),
        "type": body.get("type", "issue"),  # issue | return | receive
        "ref_type": body.get("ref_type", ""),
        "ref_id": body.get("ref_id", ""),
        "notes": body.get("notes", ""),
    }
    delta = -doc["qty"] if doc["type"] == "issue" else doc["qty"]
    await db.stock.update_one({"item_code": doc["item_code"]}, {"$inc": {"qty": delta}}, upsert=True)
    return await coll_create("stores_movements", doc, user, "stores_movement")


@api.get("/stores-movements")
async def list_movements(user: dict = Depends(get_current_user)):
    return await coll_list("stores_movements")


# ---------------------------------------------------------------------------
# Module 11: Machines & Calibration
# ---------------------------------------------------------------------------
@api.post("/machines")
async def create_machine(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "name": body.get("name", ""),
        "type": body.get("type", "CNC"),
        "status": body.get("status", "available"),
        "last_maintenance": body.get("last_maintenance"),
        "next_maintenance": body.get("next_maintenance"),
        "utilization_pct": float(body.get("utilization_pct", 0)),
    }
    return await coll_create("machines", doc, user, "machine")


@api.get("/machines")
async def list_machines(user: dict = Depends(get_current_user)):
    return await coll_list("machines")


@api.post("/calibrations")
async def create_calibration(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "instrument": body.get("instrument", ""),
        "instrument_no": body.get("instrument_no", ""),
        "last_cal_date": body.get("last_cal_date"),
        "next_due_date": body.get("next_due_date"),
        "certificate_ref": body.get("certificate_ref", ""),
        "status": body.get("status", "active"),
    }
    return await coll_create("calibrations", doc, user, "calibration")


@api.get("/calibrations")
async def list_calibrations(user: dict = Depends(get_current_user)):
    return await coll_list("calibrations")


# ---------------------------------------------------------------------------
# Module 12 & 13: Production + QC
# ---------------------------------------------------------------------------
@api.post("/production-jobs")
async def create_prod_job(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "job_id": body.get("job_id"),
        "route_card": body.get("route_card", []),
        "operations": body.get("operations", []),
        "operator_id": body.get("operator_id"),
        "machine_id": body.get("machine_id"),
        "status": body.get("status", "in_progress"),
        "deviation_notes": body.get("deviation_notes", ""),
    }
    return await coll_create("production_jobs", doc, user, "production_job")


@api.get("/production-jobs")
async def list_prod_jobs(user: dict = Depends(get_current_user)):
    return await coll_list("production_jobs")


@api.post("/inspections")
async def create_inspection(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "inspection_no": body.get("inspection_no") or f"INS-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "type": body.get("type", "in_process"),  # incoming | in_process | final
        "target_type": body.get("target_type", "job"),
        "target_id": body.get("target_id"),
        "inspector_id": body.get("inspector_id"),
        "results": body.get("results", []),
        "status": body.get("status", "pending"),  # pending | accepted | rejected
        "remarks": body.get("remarks", ""),
        "qr_code": body.get("qr_code", ""),
    }
    return await coll_create("inspections", doc, user, "inspection")


@api.get("/inspections")
async def list_inspections(status: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"status": status} if status else {}
    return await coll_list("inspections", q)


@api.patch("/inspections/{iid}")
async def patch_inspection(iid: str, body: dict, user: dict = Depends(get_current_user)):
    return await coll_patch("inspections", iid, body, user, "inspection")


@api.post("/ncrs")
async def create_ncr(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "ncr_no": body.get("ncr_no") or f"NCR-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "job_id": body.get("job_id"),
        "inspection_id": body.get("inspection_id"),
        "description": body.get("description", ""),
        "severity": body.get("severity", "minor"),
        "root_cause": body.get("root_cause", ""),
        "capa": body.get("capa", ""),
        "status": body.get("status", "open"),
    }
    return await coll_create("ncrs", doc, user, "ncr")


@api.get("/ncrs")
async def list_ncrs(status: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"status": status} if status else {}
    return await coll_list("ncrs", q)


@api.patch("/ncrs/{nid}")
async def patch_ncr(nid: str, body: dict, user: dict = Depends(get_current_user)):
    return await coll_patch("ncrs", nid, body, user, "ncr")


# ---------------------------------------------------------------------------
# Module 15: Dispatch
# ---------------------------------------------------------------------------
@api.post("/dispatches")
async def create_dispatch(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "dispatch_no": body.get("dispatch_no") or f"DSP-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "job_id": body.get("job_id"),
        "customer": body.get("customer", ""),
        "items": body.get("items", []),
        "qc_clearance": bool(body.get("qc_clearance", False)),
        "stores_clearance": bool(body.get("stores_clearance", False)),
        "packing_verified": bool(body.get("packing_verified", False)),
        "docs_checklist": body.get("docs_checklist", []),
        "status": body.get("status", "pending_approval"),
        "qr_code": body.get("qr_code", ""),
    }
    return await coll_create("dispatches", doc, user, "dispatch")


@api.get("/dispatches")
async def list_dispatches(status: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"status": status} if status else {}
    return await coll_list("dispatches", q)


@api.post("/dispatches/{did}/approve")
async def approve_dispatch(did: str, body: dict, user: dict = Depends(get_current_user)):
    await add_approval("dispatch", did, body.get("decision", "approved"), user, body.get("comments", ""))
    if body.get("decision", "approved") == "approved" and is_director_or_admin(user):
        await db.dispatches.update_one({"id": did}, {"$set": {"status": "dispatched", "updated_at": now_iso()}})
    return await coll_get("dispatches", did)


# ---------------------------------------------------------------------------
# Module 16: Customer Feedback
# ---------------------------------------------------------------------------
@api.post("/feedbacks")
async def create_feedback(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "customer": body.get("customer", ""),
        "job_id": body.get("job_id"),
        "rating": int(body.get("rating", 5)),
        "delivery_perf": int(body.get("delivery_perf", 5)),
        "quality_perf": int(body.get("quality_perf", 5)),
        "comments": body.get("comments", ""),
        "capa_ref": body.get("capa_ref", ""),
    }
    return await coll_create("feedbacks", doc, user, "feedback")


@api.get("/feedbacks")
async def list_feedbacks(user: dict = Depends(get_current_user)):
    return await coll_list("feedbacks")


# ---------------------------------------------------------------------------
# HR + Payroll
# ---------------------------------------------------------------------------
@api.post("/employees")
async def create_employee(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "emp_no": body.get("emp_no") or f"EMP-{datetime.now().strftime('%y%m%d%H%M')}",
        "name": body.get("name", ""),
        "role": body.get("role", "machine_operator"),
        "department": body.get("department", "Shopfloor"),
        "joining_date": body.get("joining_date"),
        "monthly_salary": float(body.get("monthly_salary", 0)),
        "shift": body.get("shift", "Day"),
        "active": True,
    }
    return await coll_create("employees", doc, user, "employee")


@api.get("/employees")
async def list_employees(user: dict = Depends(get_current_user)):
    return await coll_list("employees")


@api.post("/attendance")
async def add_attendance(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "employee_id": body.get("employee_id"),
        "date": body.get("date") or datetime.now().strftime("%Y-%m-%d"),
        "in_time": body.get("in_time", "09:00"),
        "out_time": body.get("out_time", "18:00"),
        "hours": float(body.get("hours", 8)),
        "overtime_hours": float(body.get("overtime_hours", 0)),
        "status": body.get("status", "present"),
    }
    return await coll_create("attendance", doc, user, "attendance")


@api.get("/attendance")
async def list_attendance(employee_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"employee_id": employee_id} if employee_id else {}
    return await coll_list("attendance", q, sort_field="date")


@api.post("/payroll")
async def create_payroll(body: dict, user: dict = Depends(get_current_user)):
    basic = float(body.get("basic", 0))
    ot = float(body.get("ot_amount", 0))
    deductions = float(body.get("deductions", 0))
    doc = {
        "id": new_id(),
        "employee_id": body.get("employee_id"),
        "month": body.get("month"),
        "days_worked": int(body.get("days_worked", 0)),
        "basic": basic,
        "ot_amount": ot,
        "deductions": deductions,
        "net": round(basic + ot - deductions, 2),
        "status": body.get("status", "pending_approval"),
    }
    return await coll_create("payroll", doc, user, "payroll")


@api.get("/payroll")
async def list_payroll(user: dict = Depends(get_current_user)):
    return await coll_list("payroll", sort_field="month")


@api.post("/payroll/{pid}/approve")
async def approve_payroll(pid: str, body: dict, user: dict = Depends(get_current_user)):
    await add_approval("payroll", pid, body.get("decision", "approved"), user, body.get("comments", ""))
    if body.get("decision", "approved") == "approved" and is_director_or_admin(user):
        await db.payroll.update_one({"id": pid}, {"$set": {"status": "approved", "updated_at": now_iso()}})
    return await coll_get("payroll", pid)


# ---------------------------------------------------------------------------
# Accounts
# ---------------------------------------------------------------------------
@api.post("/invoices")
async def create_invoice(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "invoice_no": body.get("invoice_no") or f"INV-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "customer": body.get("customer", ""),
        "po_id": body.get("po_id"),
        "amount": float(body.get("amount", 0)),
        "due_date": body.get("due_date"),
        "status": body.get("status", "outstanding"),
        "paid_amount": float(body.get("paid_amount", 0)),
    }
    return await coll_create("invoices", doc, user, "invoice")


@api.get("/invoices")
async def list_invoices(user: dict = Depends(get_current_user)):
    return await coll_list("invoices")


@api.post("/vendor-bills")
async def create_vendor_bill(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "bill_no": body.get("bill_no") or f"VB-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "vendor_name": body.get("vendor_name", ""),
        "vendor_po_id": body.get("vendor_po_id"),
        "amount": float(body.get("amount", 0)),
        "due_date": body.get("due_date"),
        "status": body.get("status", "pending_approval"),
    }
    return await coll_create("vendor_bills", doc, user, "vendor_bill")


@api.get("/vendor-bills")
async def list_vendor_bills(user: dict = Depends(get_current_user)):
    return await coll_list("vendor_bills")


# ---------------------------------------------------------------------------
# Documents + Comments (generic for any entity)
# ---------------------------------------------------------------------------
@api.post("/documents")
async def create_document(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "name": body.get("name", ""),
        "doc_type": body.get("doc_type", "drawing"),
        "entity_type": body.get("entity_type"),
        "entity_id": body.get("entity_id"),
        "revision": body.get("revision", "R0"),
        "file_ref": body.get("file_ref", ""),
        "uploaded_by": user["id"],
        "uploaded_by_name": user["name"],
        "status": body.get("status", "draft"),
    }
    return await coll_create("documents", doc, user, "document")


@api.get("/documents")
async def list_documents(entity_type: Optional[str] = None, entity_id: Optional[str] = None,
                         user: dict = Depends(get_current_user)):
    q = {}
    if entity_type:
        q["entity_type"] = entity_type
    if entity_id:
        q["entity_id"] = entity_id
    return await coll_list("documents", q)


@api.post("/documents/{doc_id}/approve")
async def approve_document(doc_id: str, body: dict, user: dict = Depends(get_current_user)):
    await add_approval("document", doc_id, body.get("decision", "approved"), user, body.get("comments", ""))
    if body.get("decision", "approved") == "approved":
        await db.documents.update_one({"id": doc_id},
                                      {"$set": {"status": "approved", "locked": True, "updated_at": now_iso()}})
    return await coll_get("documents", doc_id)


@api.post("/documents/{doc_id}/new-revision")
async def new_doc_revision(doc_id: str, body: dict, user: dict = Depends(get_current_user)):
    """Locked / approved documents cannot be edited — only superseded by a new revision."""
    orig = await coll_get("documents", doc_id)
    next_rev_num = int(''.join(filter(str.isdigit, orig.get("revision", "R0"))) or 0) + 1
    new_doc = {
        "id": new_id(),
        "name": orig.get("name"),
        "doc_type": orig.get("doc_type"),
        "entity_type": orig.get("entity_type"),
        "entity_id": orig.get("entity_id"),
        "revision": f"R{next_rev_num}",
        "supersedes_id": doc_id,
        "file_ref": body.get("file_ref") or orig.get("file_ref"),
        "uploaded_by": user["id"],
        "uploaded_by_name": user["name"],
        "status": "draft",
        "locked": False,
        "created_at": now_iso(),
        "updated_at": now_iso(),
        "created_by": user["id"],
    }
    await db.documents.insert_one(new_doc)
    await db.documents.update_one({"id": doc_id}, {"$set": {"superseded_by": new_doc["id"]}})
    await audit_log(user["id"], "document.new_revision", "document", new_doc["id"], {"from": doc_id})
    return {k: v for k, v in new_doc.items() if k != "_id"}


@api.post("/comments")
async def create_comment(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "entity_type": body.get("entity_type"),
        "entity_id": body.get("entity_id"),
        "text": body.get("text", ""),
        "author_id": user["id"],
        "author_name": user["name"],
        "author_role": user["role"],
    }
    return await coll_create("comments", doc, user, "comment")


@api.get("/comments")
async def list_comments(entity_type: str, entity_id: str, user: dict = Depends(get_current_user)):
    return await db.comments.find({"entity_type": entity_type, "entity_id": entity_id},
                                  {"_id": 0}).sort("created_at", 1).to_list(500)


# ---------------------------------------------------------------------------
# Audit logs
# ---------------------------------------------------------------------------
@api.get("/audit-logs")
async def get_audit_logs(limit: int = 200, user: dict = Depends(get_current_user)):
    if user.get("role") not in ("director", "admin"):
        raise HTTPException(status_code=403, detail="Forbidden")
    return await db.audit_logs.find({}, {"_id": 0}).sort("timestamp", -1).limit(limit).to_list(limit)


# ---------------------------------------------------------------------------
# Dashboard stats
# ---------------------------------------------------------------------------
@api.get("/dashboard/stats")
async def dashboard_stats(user: dict = Depends(get_current_user)):
    today = datetime.now(timezone.utc).date().isoformat()

    rfqs_pending = await db.rfqs.count_documents({"status": {"$nin": ["closed", "rejected", "feasibility_approved"]}})
    quotations_pending = await db.quotations.count_documents({"status": "pending_approval"})
    active_projects = await db.jobs.count_documents({"status": {"$nin": ["completed", "cancelled"]}})

    # delayed: due_date < today and status active
    jobs = await db.jobs.find({"status": {"$nin": ["completed", "cancelled"]}}, {"_id": 0}).to_list(1000)
    jobs_delayed = sum(1 for j in jobs if j.get("due_date") and j["due_date"] < today)

    procurement_pending = await db.purchase_requisitions.count_documents({"status": "pending_approval"})
    procurement_pending += await db.vendor_pos.count_documents({"status": "pending_approval"})

    production_bottlenecks = await db.production_jobs.count_documents({"status": "blocked"})

    qc_pending = await db.inspections.count_documents({"status": "pending"})
    dispatch_pending = await db.dispatches.count_documents({"status": "pending_approval"})
    ncr_open = await db.ncrs.count_documents({"status": {"$ne": "closed"}})

    # Director approvals pending: anything in pending_approval state across approvable entities
    director_pending = (
        await db.quotations.count_documents({"status": "pending_approval"})
        + await db.vendor_pos.count_documents({"status": "pending_approval"})
        + await db.dispatches.count_documents({"status": "pending_approval"})
        + await db.payroll.count_documents({"status": "pending_approval"})
    )

    # Phase 3 KPIs
    today_iso = datetime.now(timezone.utc).date().isoformat()
    soon = (datetime.now(timezone.utc) + timedelta(days=30)).date().isoformat()
    calibration_due = await db.calibrations.count_documents({
        "next_due_date": {"$lte": soon, "$ne": None},
        "status": {"$ne": "retired"},
    })
    lots_on_hold = await db.lots.count_documents({"qc_hold": True})
    capa_open = await db.capa.count_documents({"status": {"$nin": ["closed", "verified"]}})
    fair_pending = await db.fair.count_documents({"status": "pending_approval"})

    return {
        "rfqs_pending": rfqs_pending,
        "quotations_pending": quotations_pending,
        "active_projects": active_projects,
        "jobs_delayed": jobs_delayed,
        "procurement_pending": procurement_pending,
        "production_bottlenecks": production_bottlenecks,
        "qc_pending": qc_pending,
        "dispatch_pending": dispatch_pending,
        "ncr_open": ncr_open,
        "director_approvals_pending": director_pending,
        "calibration_due": calibration_due,
        "lots_on_hold": lots_on_hold,
        "capa_open": capa_open,
        "fair_pending": fair_pending,
    }


@api.get("/health")
async def health():
    return {"ok": True, "service": "S & U MEK ERP", "time": now_iso()}


# ---------------------------------------------------------------------------
# File upload (internal-server-friendly local storage)
# ---------------------------------------------------------------------------
@api.post("/files/upload")
async def upload_file(file: UploadFile = File(...), user: dict = Depends(get_current_user)):
    file_id = new_id()
    ext = Path(file.filename or "").suffix
    safe_name = f"{file_id}{ext}"
    dest = UPLOAD_DIR / safe_name
    content = await file.read()
    with open(dest, "wb") as f:
        f.write(content)
    doc = {
        "id": file_id,
        "original_name": file.filename,
        "stored_name": safe_name,
        "size": len(content),
        "content_type": file.content_type,
        "uploaded_by": user["id"],
        "uploaded_by_name": user["name"],
        "uploaded_at": now_iso(),
    }
    await db.files.insert_one(doc)
    await audit_log(user["id"], "file.upload", "file", file_id, {"name": file.filename, "size": len(content)})
    return {k: v for k, v in doc.items() if k != "_id"}


@api.get("/files/{file_id}")
async def download_file(file_id: str, user: dict = Depends(get_current_user)):
    meta = await db.files.find_one({"id": file_id}, {"_id": 0})
    if not meta:
        raise HTTPException(status_code=404, detail="File not found")
    path = UPLOAD_DIR / meta["stored_name"]
    if not path.exists():
        raise HTTPException(status_code=404, detail="File missing on disk")
    return FileResponse(path, filename=meta.get("original_name") or meta["stored_name"],
                        media_type=meta.get("content_type") or "application/octet-stream")


# ---------------------------------------------------------------------------
# Vendor self-service portal
# ---------------------------------------------------------------------------
async def _require_vendor(user: dict) -> str:
    """Return the vendor_id for the current user (must be a vendor)."""
    if user.get("role") != "vendor" or not user.get("vendor_id"):
        raise HTTPException(status_code=403, detail="Vendor account required")
    return user["vendor_id"]


@api.post("/vendors/{vendor_id}/create-login")
async def create_vendor_login(vendor_id: str, body: dict,
                              admin: dict = Depends(require_roles("admin", "director", "procurement_owner"))):
    vendor = await db.vendors.find_one({"id": vendor_id}, {"_id": 0})
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor not found")
    email = (body.get("email") or vendor.get("email") or "").lower()
    if not email:
        raise HTTPException(status_code=400, detail="Email required")
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="A user with this email already exists")
    password = body.get("password") or "Vendor@12345"
    user = {
        "id": new_id(),
        "email": email,
        "password_hash": hash_password(password),
        "name": body.get("name") or vendor.get("contact_person") or vendor.get("name") or email,
        "role": "vendor",
        "department": "External",
        "vendor_id": vendor_id,
        "active": True,
        "created_at": now_iso(),
    }
    await db.users.insert_one(user)
    await audit_log(admin["id"], "vendor.create_login", "user", user["id"], {"vendor_id": vendor_id})
    return {"user": _strip_user(user), "initial_password": password}


@api.get("/vendor-portal/pos")
async def vendor_my_pos(user: dict = Depends(get_current_user)):
    vendor_id = await _require_vendor(user)
    return await coll_list("vendor_pos", {"vendor_id": vendor_id})


@api.post("/vendor-portal/pos/{vpo_id}/acknowledge")
async def vendor_ack_po(vpo_id: str, body: dict, user: dict = Depends(get_current_user)):
    vendor_id = await _require_vendor(user)
    vpo = await db.vendor_pos.find_one({"id": vpo_id, "vendor_id": vendor_id}, {"_id": 0})
    if not vpo:
        raise HTTPException(status_code=404, detail="PO not found")
    await db.vendor_pos.update_one({"id": vpo_id}, {"$set": {
        "vendor_ack": True,
        "vendor_ack_at": now_iso(),
        "vendor_ack_notes": body.get("notes", ""),
        "updated_at": now_iso(),
    }})
    await add_approval("vendor_po", vpo_id, "acknowledged", user, body.get("notes", ""))
    return await coll_get("vendor_pos", vpo_id)


@api.post("/vendor-portal/pos/{vpo_id}/notify-dispatch")
async def vendor_notify_dispatch(vpo_id: str, body: dict, user: dict = Depends(get_current_user)):
    vendor_id = await _require_vendor(user)
    vpo = await db.vendor_pos.find_one({"id": vpo_id, "vendor_id": vendor_id}, {"_id": 0})
    if not vpo:
        raise HTTPException(status_code=404, detail="PO not found")
    await db.vendor_pos.update_one({"id": vpo_id}, {"$set": {
        "vendor_dispatched": True,
        "vendor_dispatch_date": body.get("dispatch_date") or datetime.now().date().isoformat(),
        "vendor_courier": body.get("courier", ""),
        "vendor_tracking": body.get("tracking", ""),
        "updated_at": now_iso(),
    }})
    await audit_log(user["id"], "vendor_po.dispatched_by_vendor", "vendor_po", vpo_id, body)
    return await coll_get("vendor_pos", vpo_id)


@api.post("/vendor-portal/pos/{vpo_id}/upload-certificate")
async def vendor_upload_cert(vpo_id: str, body: dict, user: dict = Depends(get_current_user)):
    """Body: { file_id, doc_type, name }. File must already be uploaded via /api/files/upload."""
    vendor_id = await _require_vendor(user)
    vpo = await db.vendor_pos.find_one({"id": vpo_id, "vendor_id": vendor_id}, {"_id": 0})
    if not vpo:
        raise HTTPException(status_code=404, detail="PO not found")
    file_meta = await db.files.find_one({"id": body.get("file_id")}, {"_id": 0})
    if not file_meta:
        raise HTTPException(status_code=404, detail="File not found")
    doc = {
        "id": new_id(),
        "name": body.get("name") or file_meta.get("original_name") or "Certificate",
        "doc_type": body.get("doc_type", "certificate"),
        "entity_type": "vendor_po",
        "entity_id": vpo_id,
        "revision": "R0",
        "file_ref": body.get("file_id"),
        "uploaded_by": user["id"],
        "uploaded_by_name": user["name"],
        "status": "pending_approval",
        "created_at": now_iso(),
        "updated_at": now_iso(),
        "created_by": user["id"],
    }
    await db.documents.insert_one(doc)
    await audit_log(user["id"], "vendor.upload_certificate", "document", doc["id"], {"vendor_po_id": vpo_id})
    return {k: v for k, v in doc.items() if k != "_id"}


@api.get("/vendor-portal/me")
async def vendor_me(user: dict = Depends(get_current_user)):
    vendor_id = await _require_vendor(user)
    vendor = await db.vendors.find_one({"id": vendor_id}, {"_id": 0})
    if not vendor:
        raise HTTPException(status_code=404, detail="Vendor record not found")
    return {"user": user, "vendor": vendor}


# ---------------------------------------------------------------------------
# Phase 3 — Aerospace Depth: Lots, Genealogy, Route Cards, Operation Logs,
#                            FAIR, CAPA, Approval Rules, QC Hold/Release
# ---------------------------------------------------------------------------

# -------- Lots & Genealogy --------
@api.post("/lots")
async def create_lot(body: dict, user: dict = Depends(get_current_user)):
    """Create a lot. parent_lot_ids[] enables forward/backward genealogy.
    source_type: 'grn' | 'production' | 'manual'. status: 'available' | 'consumed' | 'qc_hold' | 'rejected'."""
    doc = {
        "id": new_id(),
        "lot_no": body.get("lot_no") or f"LOT-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "item_code": body.get("item_code", ""),
        "item_name": body.get("item_name", ""),
        "qty": float(body.get("qty", 0)),
        "uom": body.get("uom", "pcs"),
        "source_type": body.get("source_type", "manual"),
        "source_ref_id": body.get("source_ref_id"),
        "vendor_id": body.get("vendor_id"),
        "mtc_file_ref": body.get("mtc_file_ref"),
        "parent_lot_ids": body.get("parent_lot_ids", []),
        "job_id": body.get("job_id"),
        "operation_no": body.get("operation_no"),
        "location": body.get("location", ""),
        "shelf_life_end": body.get("shelf_life_end"),
        "qc_hold": bool(body.get("qc_hold", False)),
        "status": body.get("status", "available"),
        "qr_code": body.get("qr_code", ""),
    }
    return await coll_create("lots", doc, user, "lot")


@api.get("/lots")
async def list_lots(status: Optional[str] = None, item_code: Optional[str] = None,
                    qc_hold: Optional[bool] = None, user: dict = Depends(get_current_user)):
    q = {}
    if status: q["status"] = status
    if item_code: q["item_code"] = item_code
    if qc_hold is not None: q["qc_hold"] = qc_hold
    return await coll_list("lots", q)


@api.post("/lots/{lot_id}/hold")
async def hold_lot(lot_id: str, body: dict, user: dict = Depends(get_current_user)):
    await db.lots.update_one({"id": lot_id}, {"$set": {"qc_hold": True, "status": "qc_hold",
                                                       "hold_reason": body.get("reason", ""),
                                                       "updated_at": now_iso()}})
    await audit_log(user["id"], "lot.hold", "lot", lot_id, body)
    return await coll_get("lots", lot_id)


@api.post("/lots/{lot_id}/release")
async def release_lot(lot_id: str, body: dict, user: dict = Depends(get_current_user)):
    if user.get("role") not in ("qc_owner", "director", "admin", "inspector"):
        raise HTTPException(status_code=403, detail="Only QC/Inspector/Director can release a lot")
    await db.lots.update_one({"id": lot_id}, {"$set": {"qc_hold": False, "status": "available",
                                                       "release_notes": body.get("notes", ""),
                                                       "updated_at": now_iso()}})
    await add_approval("lot", lot_id, "released", user, body.get("notes", ""))
    return await coll_get("lots", lot_id)


@api.post("/lots/{lot_id}/reject")
async def reject_lot(lot_id: str, body: dict, user: dict = Depends(get_current_user)):
    await db.lots.update_one({"id": lot_id}, {"$set": {"status": "rejected",
                                                       "reject_reason": body.get("reason", ""),
                                                       "updated_at": now_iso()}})
    await audit_log(user["id"], "lot.reject", "lot", lot_id, body)
    return await coll_get("lots", lot_id)


@api.post("/lot-movements")
async def create_lot_movement(body: dict, user: dict = Depends(get_current_user)):
    """type: consume | produce | transfer. Updates lot qty and creates a movement record."""
    doc = {
        "id": new_id(),
        "lot_id": body.get("lot_id"),
        "to_lot_id": body.get("to_lot_id"),
        "type": body.get("type", "consume"),
        "qty": float(body.get("qty", 0)),
        "job_id": body.get("job_id"),
        "operation_no": body.get("operation_no"),
        "machine_id": body.get("machine_id"),
        "operator_id": body.get("operator_id"),
        "notes": body.get("notes", ""),
    }
    if doc["type"] == "consume" and doc["lot_id"]:
        await db.lots.update_one({"id": doc["lot_id"]}, {"$inc": {"qty": -doc["qty"]}})
        # if to_lot present (this is a production output) link parent
        if doc["to_lot_id"]:
            await db.lots.update_one({"id": doc["to_lot_id"]},
                                     {"$addToSet": {"parent_lot_ids": doc["lot_id"]}})
    elif doc["type"] == "produce" and doc["to_lot_id"]:
        await db.lots.update_one({"id": doc["to_lot_id"]}, {"$inc": {"qty": doc["qty"]}})
    elif doc["type"] == "transfer" and doc["lot_id"]:
        if body.get("location"):
            await db.lots.update_one({"id": doc["lot_id"]}, {"$set": {"location": body["location"]}})
    return await coll_create("lot_movements", doc, user, "lot_movement")


@api.get("/lot-movements")
async def list_lot_movements(lot_id: Optional[str] = None, job_id: Optional[str] = None,
                              user: dict = Depends(get_current_user)):
    q = {}
    if lot_id:
        q["$or"] = [{"lot_id": lot_id}, {"to_lot_id": lot_id}]
    if job_id:
        q["job_id"] = job_id
    return await coll_list("lot_movements", q)


@api.get("/lots/{lot_id}/genealogy")
async def lot_genealogy(lot_id: str, user: dict = Depends(get_current_user)):
    """Returns ancestors (backward) and descendants (forward) of a lot."""
    lot = await coll_get("lots", lot_id)

    async def collect_parents(lid: str, depth: int = 0, seen: set = None):
        seen = seen or set()
        if lid in seen or depth > 8:
            return []
        seen.add(lid)
        l = await db.lots.find_one({"id": lid}, {"_id": 0})
        if not l:
            return []
        parents = []
        for pid in (l.get("parent_lot_ids") or []):
            p = await db.lots.find_one({"id": pid}, {"_id": 0})
            if p:
                p["ancestors"] = await collect_parents(pid, depth + 1, seen)
                parents.append(p)
        return parents

    async def collect_children(lid: str, depth: int = 0, seen: set = None):
        seen = seen or set()
        if lid in seen or depth > 8:
            return []
        seen.add(lid)
        children = await db.lots.find({"parent_lot_ids": lid}, {"_id": 0}).to_list(200)
        for c in children:
            c["descendants"] = await collect_children(c["id"], depth + 1, seen)
        return children

    ancestors = await collect_parents(lot_id)
    descendants = await collect_children(lot_id)
    movements = await list_lot_movements(lot_id=lot_id, user=user)
    return {"lot": lot, "ancestors": ancestors, "descendants": descendants, "movements": movements}


# -------- Route Cards + Operation Logs --------
@api.post("/route-cards")
async def create_route_card(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "job_id": body.get("job_id"),
        "card_no": body.get("card_no") or f"RC-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "part_no": body.get("part_no", ""),
        "qty_order": float(body.get("qty_order", 0)),
        "operations": body.get("operations", []),  # [{op_no, operation, machine, std_time, setup_time, inspection_after, status}]
        "revision": body.get("revision", "R0"),
        "status": body.get("status", "draft"),
    }
    return await coll_create("route_cards", doc, user, "route_card")


@api.get("/route-cards")
async def list_route_cards(job_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"job_id": job_id} if job_id else {}
    return await coll_list("route_cards", q)


@api.patch("/route-cards/{rc_id}")
async def patch_route_card(rc_id: str, body: dict, user: dict = Depends(get_current_user)):
    return await coll_patch("route_cards", rc_id, body, user, "route_card")


@api.post("/route-cards/{rc_id}/release")
async def release_route_card(rc_id: str, body: dict, user: dict = Depends(get_current_user)):
    """Production release approval — director + design + qc sign off needed in real life."""
    await add_approval("route_card", rc_id, body.get("decision", "approved"), user, body.get("comments", ""))
    if body.get("decision", "approved") == "approved" and is_director_or_admin(user):
        await db.route_cards.update_one({"id": rc_id}, {"$set": {"status": "released", "updated_at": now_iso()}})
    return await coll_get("route_cards", rc_id)


@api.post("/operation-logs")
async def create_op_log(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "route_card_id": body.get("route_card_id"),
        "job_id": body.get("job_id"),
        "op_no": int(body.get("op_no", 0)),
        "operation": body.get("operation", ""),
        "machine_id": body.get("machine_id"),
        "operator_id": body.get("operator_id"),
        "start_ts": body.get("start_ts") or now_iso(),
        "end_ts": body.get("end_ts"),
        "qty_ok": float(body.get("qty_ok", 0)),
        "qty_rej": float(body.get("qty_rej", 0)),
        "deviation": body.get("deviation", ""),
        "status": body.get("status", "in_progress"),  # in_progress | completed | blocked
    }
    return await coll_create("operation_logs", doc, user, "operation_log")


@api.get("/operation-logs")
async def list_op_logs(route_card_id: Optional[str] = None, job_id: Optional[str] = None,
                       user: dict = Depends(get_current_user)):
    q = {}
    if route_card_id: q["route_card_id"] = route_card_id
    if job_id: q["job_id"] = job_id
    return await coll_list("operation_logs", q)


@api.patch("/operation-logs/{ol_id}")
async def patch_op_log(ol_id: str, body: dict, user: dict = Depends(get_current_user)):
    return await coll_patch("operation_logs", ol_id, body, user, "operation_log")


# -------- FAIR (First Article Inspection Report) --------
@api.post("/fair")
async def create_fair(body: dict, user: dict = Depends(get_current_user)):
    chars = body.get("characteristics", [])
    for c in chars:
        try:
            nom = float(c.get("nominal", 0))
            measured = float(c.get("measured", 0))
            tol_plus = float(c.get("tol_plus", 0))
            tol_minus = float(c.get("tol_minus", 0))
            c["result"] = "OK" if (nom - tol_minus) <= measured <= (nom + tol_plus) else "NOK"
        except Exception:
            c["result"] = c.get("result", "PENDING")
    overall = "OK" if chars and all(c.get("result") == "OK" for c in chars) else ("NOK" if any(c.get("result") == "NOK" for c in chars) else "PENDING")
    doc = {
        "id": new_id(),
        "fair_no": body.get("fair_no") or f"FAIR-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "job_id": body.get("job_id"),
        "part_no": body.get("part_no", ""),
        "drawing_ref": body.get("drawing_ref", ""),
        "balloon_drawing_file": body.get("balloon_drawing_file"),
        "characteristics": chars,
        "overall_result": overall,
        "inspector_id": body.get("inspector_id"),
        "notes": body.get("notes", ""),
        "status": body.get("status", "pending_approval"),
    }
    return await coll_create("fair", doc, user, "fair")


@api.get("/fair")
async def list_fair(job_id: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"job_id": job_id} if job_id else {}
    return await coll_list("fair", q)


@api.patch("/fair/{fid}")
async def patch_fair(fid: str, body: dict, user: dict = Depends(get_current_user)):
    return await coll_patch("fair", fid, body, user, "fair")


@api.post("/fair/{fid}/approve")
async def approve_fair(fid: str, body: dict, user: dict = Depends(get_current_user)):
    await add_approval("fair", fid, body.get("decision", "approved"), user, body.get("comments", ""))
    if body.get("decision", "approved") == "approved" and user.get("role") in ("qc_owner", "director", "admin"):
        await db.fair.update_one({"id": fid}, {"$set": {"status": "approved", "updated_at": now_iso()}})
    return await coll_get("fair", fid)


# -------- CAPA --------
@api.post("/capa")
async def create_capa(body: dict, user: dict = Depends(get_current_user)):
    doc = {
        "id": new_id(),
        "capa_no": body.get("capa_no") or f"CAPA-{datetime.now().strftime('%Y%m%d-%H%M%S')}",
        "trigger": body.get("trigger", "ncr"),  # ncr | complaint | audit | internal
        "trigger_ref_id": body.get("trigger_ref_id"),
        "title": body.get("title", ""),
        "description": body.get("description", ""),
        "root_cause": body.get("root_cause", ""),
        "corrective_action": body.get("corrective_action", ""),
        "preventive_action": body.get("preventive_action", ""),
        "owner_role": body.get("owner_role", "qc_owner"),
        "owner_id": body.get("owner_id"),
        "due_date": body.get("due_date"),
        "effectiveness_review": body.get("effectiveness_review", ""),
        "status": body.get("status", "open"),  # open | in_progress | verified | closed
    }
    return await coll_create("capa", doc, user, "capa")


@api.get("/capa")
async def list_capa(status: Optional[str] = None, user: dict = Depends(get_current_user)):
    q = {"status": status} if status else {}
    return await coll_list("capa", q)


@api.patch("/capa/{cid}")
async def patch_capa(cid: str, body: dict, user: dict = Depends(get_current_user)):
    return await coll_patch("capa", cid, body, user, "capa")


# -------- Approval Rules (configurable) --------
@api.post("/approval-rules")
async def create_approval_rule(body: dict, admin: dict = Depends(require_roles("admin", "director"))):
    doc = {
        "id": new_id(),
        "entity_type": body.get("entity_type"),
        "stage": body.get("stage", "release"),
        "required_roles": body.get("required_roles", []),
        "min_approvers": int(body.get("min_approvers", 1)),
        "sequence": body.get("sequence", "any-order"),
        "active": bool(body.get("active", True)),
    }
    return await coll_create("approval_rules", doc, admin, "approval_rule")


@api.get("/approval-rules")
async def list_approval_rules(user: dict = Depends(get_current_user)):
    return await coll_list("approval_rules")


@api.patch("/approval-rules/{rid}")
async def patch_approval_rule(rid: str, body: dict,
                               admin: dict = Depends(require_roles("admin", "director"))):
    return await coll_patch("approval_rules", rid, body, admin, "approval_rule")


@api.delete("/approval-rules/{rid}")
async def delete_approval_rule(rid: str, admin: dict = Depends(require_roles("admin", "director"))):
    await db.approval_rules.delete_one({"id": rid})
    await audit_log(admin["id"], "approval_rule.delete", "approval_rule", rid)
    return {"ok": True}


# ---------------------------------------------------------------------------
# Startup: indexes + admin seed + demo seed
# ---------------------------------------------------------------------------
@app.on_event("startup")
async def on_startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id", unique=True)
    await db.rfqs.create_index("id", unique=True)
    await db.jobs.create_index("id", unique=True)
    await db.audit_logs.create_index([("timestamp", -1)])
    await db.login_attempts.create_index("identifier")
    await db.stock.create_index("item_code", unique=True)

    # Admin seed
    admin_email = os.environ.get("ADMIN_EMAIL", "admin@sumek.com").lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "Admin@12345")
    existing = await db.users.find_one({"email": admin_email})
    if not existing:
        await db.users.insert_one({
            "id": new_id(),
            "email": admin_email,
            "password_hash": hash_password(admin_password),
            "name": "System Admin",
            "role": "admin",
            "department": "Management",
            "active": True,
            "created_at": now_iso(),
        })
        logger.info("Seeded admin user %s", admin_email)
    elif not verify_password(admin_password, existing["password_hash"]):
        await db.users.update_one({"email": admin_email},
                                  {"$set": {"password_hash": hash_password(admin_password)}})

    # Demo users (idempotent)
    demo_users = [
        ("director@sumek.com", "Director One", "director", "Management"),
        ("ppc@sumek.com", "PPC Owner", "ppc_owner", "PPC"),
        ("design@sumek.com", "Design Owner", "design_owner", "Design"),
        ("prod@sumek.com", "Production Owner", "production_owner", "Production"),
        ("qc@sumek.com", "QC Owner", "qc_owner", "QC"),
        ("stores@sumek.com", "Stores Owner", "stores_owner", "Stores"),
        ("procurement@sumek.com", "Procurement Owner", "procurement_owner", "Procurement"),
        ("accounts@sumek.com", "Accounts Owner", "accounts_owner", "Accounts"),
        ("hr@sumek.com", "HR Owner", "hr_owner", "HR"),
        ("operator@sumek.com", "Operator 01", "machine_operator", "Shopfloor"),
        ("inspector@sumek.com", "Inspector 01", "inspector", "QC"),
    ]
    for email, name, role, dept in demo_users:
        if not await db.users.find_one({"email": email}):
            await db.users.insert_one({
                "id": new_id(),
                "email": email,
                "password_hash": hash_password("Sumek@12345"),
                "name": name,
                "role": role,
                "department": dept,
                "active": True,
                "created_at": now_iso(),
            })

    # Demo seed data (only if empty)
    if await db.rfqs.count_documents({}) == 0:
        sample_user = await db.users.find_one({"email": admin_email})
        uid = sample_user["id"]

        rfq1 = {
            "id": new_id(), "rfq_no": "RFQ-2024-0001",
            "customer": "Hindustan Aeronautics Ltd.", "customer_contact": "Mr. Rao",
            "requirement_summary": "Aerospace bracket — Titanium Gr5, qty 50, tolerance ±0.02mm",
            "drawing_refs": ["HAL-BR-2024-A1"], "missing_info": [],
            "owner_role": "ppc_owner", "status": "pending_feasibility",
            "priority": "high", "due_date": (datetime.now() + timedelta(days=15)).date().isoformat(),
            "created_by": uid, "created_at": now_iso(), "updated_at": now_iso(),
        }
        rfq2 = {
            "id": new_id(), "rfq_no": "RFQ-2024-0002",
            "customer": "DRDO – ADA", "customer_contact": "Dr. Iyer",
            "requirement_summary": "Defense component housing — SS316L, qty 25",
            "drawing_refs": ["DRDO-HSG-2024-X3"], "missing_info": ["Surface finish spec"],
            "owner_role": "ppc_owner", "status": "pending_feasibility",
            "priority": "normal", "due_date": (datetime.now() + timedelta(days=22)).date().isoformat(),
            "created_by": uid, "created_at": now_iso(), "updated_at": now_iso(),
        }
        await db.rfqs.insert_many([rfq1, rfq2])

        await db.quotations.insert_one({
            "id": new_id(), "quote_no": "QUO-2024-0001", "rfq_id": rfq1["id"],
            "customer": rfq1["customer"], "items": [
                {"description": "Ti Gr5 Bracket", "qty": 50, "unit_price": 8500}
            ], "subtotal": 425000, "overheads": 25000, "margin": 15, "tax_pct": 18,
            "delivery_days": 45, "terms": "50% advance, 50% on dispatch",
            "exclusions": ["Freight", "Insurance"], "total": 611100,
            "status": "pending_approval",
            "created_by": uid, "created_at": now_iso(), "updated_at": now_iso(),
        })

        job1 = {
            "id": new_id(), "job_no": "JOB-2024-0101", "po_id": None,
            "customer": "Tata Advanced Systems",
            "description": "Landing gear lug — Al7075-T6, qty 100",
            "owner_role": "production_owner", "assigned_to": None,
            "start_date": (datetime.now() - timedelta(days=5)).date().isoformat(),
            "due_date": (datetime.now() + timedelta(days=10)).date().isoformat(),
            "status": "in_progress", "priority": "high", "progress_pct": 45,
            "created_by": uid, "created_at": now_iso(), "updated_at": now_iso(),
        }
        job2 = {
            "id": new_id(), "job_no": "JOB-2024-0099", "po_id": None,
            "customer": "BEL", "description": "Radar enclosure — Al6061, qty 20",
            "owner_role": "production_owner", "assigned_to": None,
            "start_date": (datetime.now() - timedelta(days=12)).date().isoformat(),
            "due_date": (datetime.now() - timedelta(days=2)).date().isoformat(),  # delayed
            "status": "in_progress", "priority": "high", "progress_pct": 70,
            "created_by": uid, "created_at": now_iso(), "updated_at": now_iso(),
        }
        await db.jobs.insert_many([job1, job2])

        await db.purchase_requisitions.insert_one({
            "id": new_id(), "pr_no": "PR-2024-0033", "job_id": job1["id"],
            "requester_role": "stores_owner",
            "items": [{"item": "Al7075-T6 Bar Ø50", "qty": 30, "uom": "kg"}],
            "urgency": "high", "status": "pending_approval",
            "created_by": uid, "created_at": now_iso(), "updated_at": now_iso(),
        })

        await db.vendors.insert_many([
            {"id": new_id(), "name": "Aluminium India Pvt Ltd", "contact_person": "K. Menon",
             "email": "sales@aluindia.in", "phone": "+91-9876500001", "category": "raw_material",
             "performance_score": 4.4, "is_active": True,
             "created_by": uid, "created_at": now_iso(), "updated_at": now_iso()},
            {"id": new_id(), "name": "Bharat Heat Treat Ltd", "contact_person": "S. Kulkarni",
             "email": "ops@bharatht.in", "phone": "+91-9876500002", "category": "special_process",
             "performance_score": 4.7, "is_active": True,
             "created_by": uid, "created_at": now_iso(), "updated_at": now_iso()},
        ])

        await db.inspections.insert_one({
            "id": new_id(), "inspection_no": "INS-2024-0010", "type": "in_process",
            "target_type": "job", "target_id": job1["id"], "inspector_id": None,
            "results": [], "status": "pending", "remarks": "Stage 2 inspection due",
            "qr_code": "", "created_by": uid, "created_at": now_iso(), "updated_at": now_iso(),
        })

        await db.ncrs.insert_one({
            "id": new_id(), "ncr_no": "NCR-2024-0004", "job_id": job2["id"],
            "inspection_id": None, "description": "Surface roughness out of spec on 3 pieces",
            "severity": "major", "root_cause": "Worn cutting tool",
            "capa": "Replace tool, re-validate setup", "status": "open",
            "created_by": uid, "created_at": now_iso(), "updated_at": now_iso(),
        })

        await db.dispatches.insert_one({
            "id": new_id(), "dispatch_no": "DSP-2024-0007", "job_id": None,
            "customer": "BEL", "items": [{"description": "Test parts", "qty": 5}],
            "qc_clearance": True, "stores_clearance": True, "packing_verified": True,
            "docs_checklist": ["Test Cert", "Inspection Report"], "status": "pending_approval",
            "qr_code": "", "created_by": uid, "created_at": now_iso(), "updated_at": now_iso(),
        })

        await db.stock.insert_many([
            {"id": new_id(), "item_code": "AL7075-50", "name": "Al7075-T6 Bar Ø50",
             "qty": 12, "min_stock": 20, "location": "Rack A1", "uom": "kg",
             "created_by": uid, "created_at": now_iso(), "updated_at": now_iso()},
            {"id": new_id(), "item_code": "TI-GR5-30", "name": "Ti Gr5 Bar Ø30",
             "qty": 8, "min_stock": 10, "location": "Rack A2", "uom": "kg",
             "created_by": uid, "created_at": now_iso(), "updated_at": now_iso()},
        ])

        await db.machines.insert_many([
            {"id": new_id(), "name": "CNC-VMC-01", "type": "VMC", "status": "running",
             "last_maintenance": "2024-12-01", "next_maintenance": "2025-03-01",
             "utilization_pct": 82, "created_by": uid, "created_at": now_iso(), "updated_at": now_iso()},
            {"id": new_id(), "name": "CNC-HMC-01", "type": "HMC", "status": "available",
             "last_maintenance": "2024-11-15", "next_maintenance": "2025-02-15",
             "utilization_pct": 65, "created_by": uid, "created_at": now_iso(), "updated_at": now_iso()},
        ])

        logger.info("Seeded demo data")

    # Phase 3 seed: default approval rules (idempotent)
    default_rules = [
        ("rfq", "feasibility", ["ppc_owner", "director"], 2),
        ("quotation", "release", ["accounts_owner", "director"], 2),
        ("vendor_po", "release", ["procurement_owner", "director"], 2),
        ("route_card", "release", ["design_owner", "qc_owner", "director"], 3),
        ("dispatch", "release", ["qc_owner", "stores_owner", "director"], 3),
        ("fair", "release", ["qc_owner", "director"], 2),
        ("payroll", "release", ["hr_owner", "director"], 2),
        ("document", "release", ["design_owner", "director"], 2),
        ("capa", "close", ["qc_owner", "director"], 2),
        ("lot", "release", ["qc_owner"], 1),
    ]
    for entity_type, stage, roles, min_a in default_rules:
        if not await db.approval_rules.find_one({"entity_type": entity_type, "stage": stage}):
            await db.approval_rules.insert_one({
                "id": new_id(),
                "entity_type": entity_type,
                "stage": stage,
                "required_roles": roles,
                "min_approvers": min_a,
                "sequence": "any-order",
                "active": True,
                "created_at": now_iso(),
                "updated_at": now_iso(),
            })

    # Phase 3 seed: demo lots + route card (idempotent)
    if await db.lots.count_documents({}) == 0:
        admin_doc = await db.users.find_one({"email": admin_email}, {"_id": 0})
        first_job = await db.jobs.find_one({}, {"_id": 0})
        if admin_doc:
            parent_lot = {
                "id": new_id(), "lot_no": "LOT-RAW-AL7075-001",
                "item_code": "AL7075-50", "item_name": "Al7075-T6 Bar Ø50",
                "qty": 30, "uom": "kg", "source_type": "grn",
                "parent_lot_ids": [], "location": "Rack A1",
                "qc_hold": False, "status": "available",
                "created_by": admin_doc["id"], "created_at": now_iso(), "updated_at": now_iso(),
            }
            child_lot = {
                "id": new_id(), "lot_no": "LOT-WIP-JOB101-001",
                "item_code": "LDG-LUG", "item_name": "Landing gear lug",
                "qty": 50, "uom": "pcs", "source_type": "production",
                "parent_lot_ids": [parent_lot["id"]],
                "job_id": first_job["id"] if first_job else None,
                "operation_no": 30, "location": "WIP Bin",
                "qc_hold": True, "status": "qc_hold",
                "hold_reason": "Awaiting in-process inspection",
                "created_by": admin_doc["id"], "created_at": now_iso(), "updated_at": now_iso(),
            }
            await db.lots.insert_many([parent_lot, child_lot])
            await db.lot_movements.insert_one({
                "id": new_id(), "lot_id": parent_lot["id"], "to_lot_id": child_lot["id"],
                "type": "consume", "qty": 15, "job_id": child_lot["job_id"],
                "operation_no": 30, "notes": "Material issued to Op-30",
                "created_by": admin_doc["id"], "created_at": now_iso(), "updated_at": now_iso(),
            })
            if first_job:
                await db.route_cards.insert_one({
                    "id": new_id(), "job_id": first_job["id"], "card_no": "RC-2024-0101",
                    "part_no": "LDG-LUG-A", "qty_order": 100,
                    "operations": [
                        {"op_no": 10, "operation": "Saw cut", "machine": "BANDSAW-01", "std_time_min": 5, "status": "completed"},
                        {"op_no": 20, "operation": "Rough turn", "machine": "CNC-VMC-01", "std_time_min": 22, "status": "completed"},
                        {"op_no": 30, "operation": "Finish mill", "machine": "CNC-VMC-01", "std_time_min": 35, "status": "in_progress"},
                        {"op_no": 40, "operation": "Drilling", "machine": "CNC-HMC-01", "std_time_min": 12, "status": "pending"},
                        {"op_no": 50, "operation": "Deburr", "machine": "MANUAL", "std_time_min": 8, "status": "pending"},
                        {"op_no": 60, "operation": "Final Inspection", "machine": "CMM-01", "std_time_min": 15, "status": "pending"},
                    ],
                    "revision": "R0", "status": "released",
                    "created_by": admin_doc["id"], "created_at": now_iso(), "updated_at": now_iso(),
                })
            # Calibration with near-due date (for dashboard alert)
            await db.calibrations.insert_one({
                "id": new_id(), "instrument": "Mitutoyo Micrometer 0-25mm",
                "instrument_no": "MIC-001",
                "last_cal_date": (datetime.now() - timedelta(days=320)).date().isoformat(),
                "next_due_date": (datetime.now() + timedelta(days=15)).date().isoformat(),
                "certificate_ref": "CAL-2024-001", "status": "active",
                "created_by": admin_doc["id"], "created_at": now_iso(), "updated_at": now_iso(),
            })

    # Write test credentials
    creds_path = Path("/app/memory")
    creds_path.mkdir(parents=True, exist_ok=True)
    (creds_path / "test_credentials.md").write_text(
        "# Test credentials – S & U MEK ERP\n\n"
        f"- Admin: {admin_email} / {admin_password}  (role: admin)\n"
        "- Director: director@sumek.com / Sumek@12345  (role: director)\n"
        "- PPC: ppc@sumek.com / Sumek@12345  (role: ppc_owner)\n"
        "- Design: design@sumek.com / Sumek@12345\n"
        "- Production: prod@sumek.com / Sumek@12345\n"
        "- QC: qc@sumek.com / Sumek@12345\n"
        "- Stores: stores@sumek.com / Sumek@12345\n"
        "- Procurement: procurement@sumek.com / Sumek@12345\n"
        "- Accounts: accounts@sumek.com / Sumek@12345\n"
        "- HR: hr@sumek.com / Sumek@12345\n"
        "- Operator: operator@sumek.com / Sumek@12345\n"
        "- Inspector: inspector@sumek.com / Sumek@12345\n"
        "- Vendor: vendor@aluindia.in / Vendor@12345  (role: vendor, vendor portal)\n\n"
        "Auth endpoints: /api/auth/login, /api/auth/logout, /api/auth/me, /api/auth/refresh\n"
    )


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()


app.include_router(api)

# CORS — must allow credentials; explicit origin
_origins = [FRONTEND_URL, "http://localhost:3000"]
app.add_middleware(
    CORSMiddleware,
    allow_origins=_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
