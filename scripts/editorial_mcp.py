# /// script
# requires-python = ">=3.11"
# dependencies = ["mcp==1.29.0"]
# ///
"""Local stdio tools for Fanzeno editorial checks."""

import asyncio
from pathlib import Path

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parents[1]
server = FastMCP("Fanzeno editorial checks")


class CheckResult(BaseModel):
    passed: bool
    report: str


async def run_check(*args: str) -> CheckResult:
    process = await asyncio.create_subprocess_exec(
        "node", *args, cwd=ROOT,
        stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.PIPE,
    )
    try:
        stdout, stderr = await asyncio.wait_for(process.communicate(), timeout=120)
    except (TimeoutError, asyncio.CancelledError):
        if process.returncode is None:
            process.kill()
            await process.wait()
        raise
    report = (stdout + stderr).decode(errors="replace").strip()
    return CheckResult(passed=process.returncode == 0, report=report[:12000])


@server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
async def audit_question_bank() -> CheckResult:
    """Check local seed answer consistency and source-link presence across editorial releases."""
    return await run_check("scripts/audit-question-content.mjs")


@server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=True))
async def check_drogba_scoring() -> CheckResult:
    """Check the live public scorer for both Drogba spellings across two grids, including France negative controls."""
    return await run_check("--env-file=.env", "scripts/check-reviewed-football-grid.mjs")


@server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
async def audit_score_school() -> CheckResult:
    """Run local scoring, saved-round and missed-drill regression checks for all three sports."""
    return await run_check("--test", "tests/offlineDrills.test.mjs")


@server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=True))
async def check_offline_publication() -> CheckResult:
    """Compare published practice games, scripts and styles with this checkout."""
    return await run_check("scripts/check-offline-publication.mjs")


@server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
async def audit_training_and_account_reliability() -> CheckResult:
    """Run deterministic training, preferences and membership regressions; does not access accounts or publish content."""
    return await run_check("--experimental-strip-types", "--test", "tests/trainingForm.test.mjs", "tests/accountReliability.test.mjs")


if __name__ == "__main__":
    server.run(transport="stdio")
