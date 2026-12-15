# /// script
# requires-python = ">=3.11"
# dependencies = ["mcp==1.29.0"]
# ///
"""Local stdio tools for Fanzeno editorial checks."""

import asyncio
import json
from pathlib import Path

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations
from pydantic import BaseModel, Field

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


class DraftPreflight(BaseModel):
    readyForHumanReview: bool
    issues: list[str]
    warnings: list[str]


class DraftInput(BaseModel):
    draft_json: str = Field(max_length=24000)


@server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
async def preflight_question_draft(draft: DraftInput) -> DraftPreflight:
    """Check one LLM/editor draft before human review; no sources are fetched."""
    return await _preflight(draft, False)


@server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
async def preflight_question_batch(draft: DraftInput) -> DraftPreflight:
    """Check up to 20 drafts for duplicates and conflicting answer keys before human review; no publication."""
    return await _preflight(draft, True)


async def _preflight(draft: DraftInput, batch: bool) -> DraftPreflight:
    process = await asyncio.create_subprocess_exec(
        "node", "--experimental-strip-types", "scripts/preflight-question-draft.mjs",
        *(["--batch"] if batch else []), cwd=ROOT, stdin=asyncio.subprocess.PIPE, stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.PIPE,
    )
    try:
        stdout, _ = await asyncio.wait_for(process.communicate(draft.draft_json.encode("utf-8")), timeout=15)
    except (TimeoutError, asyncio.CancelledError):
        if process.returncode is None:
            process.kill()
            await process.wait()
        raise
    if process.returncode != 0:
        raise RuntimeError("Draft preflight could not run")
    return DraftPreflight.model_validate(json.loads(stdout))


@server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
async def audit_competitive_hub() -> CheckResult:
    """Run local ranking, competition-date, invitation and rematch setup regression tests. No account or score is modified."""
    return await run_check("--experimental-strip-types", "--test", "tests/competitiveHub.test.mjs", "tests/competitivePaging.test.mjs")


@server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
async def audit_private_progression() -> CheckResult:
    """Check local progression and authentication-aware standings rules; no player data is read or written."""
    return await run_check("--experimental-strip-types", "--test", "tests/privateProgression.test.mjs")


@server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
async def audit_practice_reliability() -> CheckResult:
    """Run local grid retry, practice clock and editorial decision tests; never modify player scores."""
    return await run_check("--experimental-strip-types", "--test", "tests/gridBattleRetry.test.mjs", "tests/practiceSession.test.mjs")


@server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
async def audit_duel_and_answer_integrity() -> CheckResult:
    """Run deterministic answer matching, candidate tactical duel, local race and share privacy regressions; never write live scores."""
    return await run_check("--experimental-strip-types", "--test", "tests/answerMatching.test.mjs", "tests/tacticalDuel.test.mjs", "tests/localRaceRules.test.mjs", "tests/dailyGridShare.test.mjs")


@server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
async def audit_private_tactical_arena() -> CheckResult:
    """Check local boards, private invitations, group race, simultaneous grid, unanimous rematch and rivalry response contracts and editorial preflight without live writes."""
    return await run_check("--experimental-strip-types", "--test", "tests/tacticalRooms.test.mjs", "tests/localTactical.test.mjs", "tests/tacticalBoard.test.mjs", "tests/editorialDraft.test.mjs", "tests/inviteQr.test.mjs", "tests/localRaceRules.test.mjs", "tests/groupRace.test.mjs", "tests/privateSocial.test.mjs", "tests/friendChallenges.test.mjs", "tests/friendChallengePolicy.test.mjs", "tests/clubPolicy.test.mjs", "tests/privateClubs.test.mjs", "tests/competitionPlan.test.mjs", "tests/roomInviteLease.test.mjs")


@server.tool(annotations=ToolAnnotations(readOnlyHint=True, openWorldHint=False))
async def audit_competition_and_partner_contracts() -> CheckResult:
    """Check draft fixture planning, knockout result projection, and tenant-bound event privacy locally. Never publish, send events, or read player accounts."""
    return await run_check("--experimental-strip-types", "--test", "tests/competitionPlan.test.mjs", "tests/knockoutResults.test.mjs", "tests/partnerResultPolicy.test.mjs", "tests/partnerWebhook.test.mjs", "tests/privateLeagues.test.mjs", "tests/connectPlayer.test.mjs", "tests/connectDelivery.test.mjs", "tests/playerJourney.test.mjs", "tests/gameExperience.test.mjs", "tests/gridSessionSafety.test.mjs", "tests/arcadeControls.test.mjs", "tests/localTacticalSeries.test.mjs", "tests/arcadeEntryOptions.test.mjs", "tests/higherLower.test.mjs", "tests/localRaceSession.test.mjs", "tests/crosswordCheckpoint.test.mjs", "tests/localMastermind.test.mjs", "tests/comparisonSession.test.mjs", "tests/connectionsSession.test.mjs", "tests/boardSession.test.mjs")


if __name__ == "__main__":
    server.run(transport="stdio")
