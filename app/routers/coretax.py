"""Coretax API — e-Bupot XML in DJP's import format, checks, error decoding, retry queue."""

import logging
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func

from app.core.database import get_db
from app.core.security import get_current_user, get_current_consultant
from app.models.user import User
from app.models.client import Client
from app.models.audit_log import AuditLog
from app.models.coretax_submission import CoretaxSubmission, SubmissionStatus
from app.services.coretax import CHECKS, generate, suggest_fix, validate_xml
from app.services.coretax.ebupot import MAX_RECORDS, MAX_XML_CHARS
from app.services.coretax.retry_queue import (
    queue_submission,
    get_pending_submissions,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/coretax", tags=["coretax"])


# ──────────────────────────────────────────
# XML generation and checks
# ──────────────────────────────────────────

class EbupotRequest(BaseModel):
    jenis: Literal["bppu", "bp21"]
    bukti_potong: list[dict] = Field(max_length=MAX_RECORDS)
    pemotong_npwp: str
    masa: int
    tahun: int


@router.post("/xml/ebupot")
def xml_ebupot(data: EbupotRequest):
    """Build the import file. Returns 422 with the list of problems if any row has errors."""
    xml, result = generate(data.jenis, data.bukti_potong, data.pemotong_npwp, data.masa, data.tahun)
    if xml is None:
        return JSONResponse(result.to_dict(), status_code=422)
    return Response(
        content=xml,
        media_type="application/xml",
        headers={
            "Content-Disposition": f"attachment; filename={data.jenis}_{data.tahun}{data.masa:02d}.xml",
        },
    )


@router.post("/check/ebupot")
def check_ebupot(data: EbupotRequest):
    """Check rows without building the file. Includes the XML when there are no errors."""
    xml, result = generate(data.jenis, data.bukti_potong, data.pemotong_npwp, data.masa, data.tahun)
    return {**result.to_dict(), "xml": xml}


class ValidateRequest(BaseModel):
    xml_content: str = Field(max_length=MAX_XML_CHARS)


@router.post("/validate")
def validate(data: ValidateRequest):
    """Check an existing BPPU or BP21 import file."""
    return validate_xml(data.xml_content).to_dict()


# ──────────────────────────────────────────
# Error Decoder
# ──────────────────────────────────────────

class ErrorDecodeRequest(BaseModel):
    error_message: str = Field(max_length=2000)


@router.post("/decode-error")
async def decode_error(data: ErrorDecodeRequest):
    """Paste a Coretax error message, get the explanation and fix."""
    return suggest_fix(data.error_message)


@router.get("/known-errors")
def list_checks():
    """Every check run on an e-Bupot file, with the fix for each."""
    return {
        "total": len(CHECKS),
        "errors": [{"code": code, "label": label, "fix": fix} for code, (label, fix) in CHECKS.items()],
    }


# ──────────────────────────────────────────
# Retry Queue
# ──────────────────────────────────────────

class QueueSubmissionRequest(BaseModel):
    submission_type: str
    xml_content: str
    masa: int
    tahun: int
    client_id: str | None = None


@router.post("/queue")
async def queue_for_upload(
    data: QueueSubmissionRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Queue an XML submission to be uploaded to Coretax (with auto-retry)."""
    submission = await queue_submission(
        db=db,
        user_id=user.id,
        submission_type=data.submission_type,
        xml_content=data.xml_content,
        masa=data.masa,
        tahun=data.tahun,
        client_id=data.client_id,
    )

    db.add(AuditLog(
        user_id=user.id, action="queue_coretax_submission",
        resource_type="coretax_submission", resource_id=submission.id,
        detail=f"{data.submission_type} for {data.masa}/{data.tahun}",
    ))
    await db.commit()

    return {
        "id": submission.id,
        "status": submission.status.value,
        "queued_at": str(submission.created_at),
        "next_retry_at": str(submission.next_retry_at) if submission.next_retry_at else None,
    }


@router.get("/queue")
async def list_queue(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    status: str = Query(""),
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """List all Coretax submissions for the current user."""
    query = select(CoretaxSubmission).where(CoretaxSubmission.user_id == user.id)

    if status:
        try:
            query = query.where(CoretaxSubmission.status == SubmissionStatus(status))
        except ValueError:
            raise HTTPException(400, f"Invalid status: {status}")

    count_q = select(func.count()).select_from(query.subquery())
    total = (await db.execute(count_q)).scalar() or 0

    offset = (page - 1) * page_size
    result = await db.execute(
        query.order_by(CoretaxSubmission.created_at.desc()).offset(offset).limit(page_size)
    )
    subs = result.scalars().all()

    return {
        "items": [
            {
                "id": s.id,
                "submission_type": s.submission_type,
                "status": s.status.value,
                "masa": s.masa,
                "tahun": s.tahun,
                "retry_count": s.retry_count,
                "next_retry_at": str(s.next_retry_at) if s.next_retry_at else None,
                "last_error": s.last_error,
                "coretax_reference": s.coretax_reference,
                "created_at": str(s.created_at),
                "completed_at": str(s.completed_at) if s.completed_at else None,
            }
            for s in subs
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": (total + page_size - 1) // page_size,
    }


@router.get("/queue/stats")
async def queue_stats(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Stats for Coretax submission queue."""
    result = await db.execute(
        select(CoretaxSubmission.status, func.count())
        .where(CoretaxSubmission.user_id == user.id)
        .group_by(CoretaxSubmission.status)
    )
    counts = {s.value: c for s, c in result.all()}

    return {
        "queued": counts.get("queued", 0),
        "uploading": counts.get("uploading", 0),
        "retrying": counts.get("retrying", 0),
        "succeeded": counts.get("succeeded", 0),
        "failed": counts.get("failed", 0),
        "total": sum(counts.values()),
    }


@router.delete("/queue/{submission_id}")
async def cancel_submission(
    submission_id: str,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Cancel a queued Coretax submission."""
    result = await db.execute(
        select(CoretaxSubmission).where(
            CoretaxSubmission.id == submission_id,
            CoretaxSubmission.user_id == user.id,
        )
    )
    sub = result.scalar_one_or_none()
    if not sub:
        raise HTTPException(404, "Submission not found")

    sub.status = SubmissionStatus.CANCELLED
    sub.next_retry_at = None
    await db.commit()

    return {"id": submission_id, "status": "cancelled"}


# ──────────────────────────────────────────
# Coretax Status (for browser extension)
# ──────────────────────────────────────────

@router.get("/status")
async def coretax_status():
    """We do not monitor Coretax yet, so never claim that it is up."""
    return {
        "status": "unknown",
        "last_checked": None,
        "known_maintenance": [],
        "message": "Pajakia belum memantau status Coretax.",
    }
