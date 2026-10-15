"""Driver documents / job photos (multipart + base64) and the authenticated file endpoint."""
from core import *  # noqa: F401,F403 — shared db, auth deps, models and helpers

router = APIRouter(prefix="/api")


@router.post("/uploads/driver-doc")
async def upload_driver_doc(docType: str = Form(...), file: UploadFile = File(...), expiresAt: str = Form(""),
                            driver: dict = Depends(get_current_driver)):
    rec = await _store_upload(file, "driver", driver["id"], verification.normalise_doc_type(docType))
    await _record_driver_doc(driver, _doc_entry(docType, rec, expiresAt))
    return {"fileId": rec["id"], "docType": verification.normalise_doc_type(docType), "status": "submitted"}


@router.post("/uploads/job-photo")
async def upload_job_photo(file: UploadFile = File(...)):
    ext = file.filename.rsplit(".", 1)[-1].lower() if file.filename and "." in file.filename else ""
    if ext not in {"jpg", "jpeg", "png", "webp", "heic"}:
        raise HTTPException(status_code=400, detail="Photos must be JPG, PNG, WEBP or HEIC.")
    rec = await _store_upload(file, "job", "unassigned", "job-photo")
    return {"fileId": rec["id"]}


@router.post("/uploads/driver-doc-base64")
async def upload_driver_doc_base64(data: DocBase64Input, driver: dict = Depends(get_current_driver)):
    key = verification.normalise_doc_type(data.docType)
    rec = await _store_bytes(_decode_data_url(data.dataUrl), data.filename, "driver", driver["id"], key)
    await _record_driver_doc(driver, _doc_entry(data.docType, rec, data.expiresAt))
    return {"fileId": rec["id"], "docType": key, "status": "submitted"}


@router.post("/uploads/job-photo-base64")
async def upload_job_photo_base64(data: PhotoBase64Input):
    rec = await _store_bytes(_decode_data_url(data.dataUrl), data.filename, "job", "unassigned", "job-photo")
    return {"fileId": rec["id"]}


@router.get("/files/{file_id}")
async def serve_file(file_id: str, authorization: Optional[str] = Header(None), token: Optional[str] = Query(None),
                     jobToken: Optional[str] = Query(None)):
    rec = await db.files.find_one({"id": file_id, "is_deleted": False})
    if not rec:
        raise HTTPException(status_code=404, detail="File not found")
    bearer = token or (authorization[7:] if authorization and authorization.startswith("Bearer ") else None)
    role, viewer = await _resolve_viewer(bearer)
    if rec["ownerType"] == "driver":
        # Identity / licence / insurance documents: the driver themself or staff ONLY.
        allowed = role == "staff" or (role == "driver" and viewer and viewer.get("id") == rec["ownerId"])
    elif rec.get("docType") == "job-pod":
        # Proof of delivery: staff, the assigned driver, or the customer via their job token.
        job = await db.jobs.find_one({"id": rec["ownerId"]}, {"_id": 0, "assignedDriverId": 1, "customerToken": 1})
        allowed = role == "staff" or (role == "driver" and viewer and job and viewer.get("id") == job.get("assignedDriverId")) \
            or bool(jobToken and job and job.get("customerToken") == jobToken)
    else:  # job photo — staff or any verified driver
        allowed = role == "staff" or (role == "driver" and viewer and viewer.get("status") == "verified")
    if not allowed:
        raise HTTPException(status_code=403, detail="Not authorized to view this file")
    content, ctype = get_object(rec["storage_path"])
    return Response(content=content, media_type=rec.get("content_type", ctype))
