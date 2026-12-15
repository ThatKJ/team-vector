import { NextResponse } from "next/server";
import { getInterviewHistory, getSession } from "@/db/sessions";
import { CandidateKnowledgeState } from "@/core/types";

/**
 * Returns the persisted state needed to safely restore an interview after a
 * page reload or a browser restart. This route does not generate questions or
 * mutate the session, so it is safe to call repeatedly.
 */
export async function GET(_request: Request, props: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await props.params;
    const session = await getSession(id);

    if (!session) {
      return NextResponse.json(
        { error: "Session not found.", code: "SESSION_NOT_FOUND" },
        { status: 404 }
      );
    }

    const turns = await getInterviewHistory(id);
    const state = (session.assessment_state || {}) as CandidateKnowledgeState;
    const lastTrajectory = state.trajectory?.[state.trajectory.length - 1];
    const fingerprint = lastTrajectory?.fingerprint;

    return NextResponse.json({
      sessionId: session.id,
      candidateId: session.candidate_id,
      status: session.status,
      startedAt: session.started_at,
      currentTurn: session.current_turn,
      turns: turns.map((turn) => ({
        id: turn.id,
        role: turn.role,
        content: turn.content,
        turnNumber: turn.turn_number,
        topic: turn.target_competency || undefined,
        questionType: turn.question_type || undefined,
        difficulty: turn.difficulty || undefined,
      })),
      telemetry: lastTrajectory
        ? {
            knowledgeState: {
              competencies: state.competencies || {},
              uncertainty:
                fingerprint?.competency && state.competencies?.[fingerprint.competency]
                  ? state.competencies[fingerprint.competency].uncertainty
                  : 1,
              trajectory: state.trajectory || [],
            },
            decision: {
              turn: session.current_turn,
              strategy: lastTrajectory.strategy,
              targetCompetency: fingerprint?.competency || session.current_competency || "General",
              rationale: lastTrajectory.decision,
              whyNow: "",
              expectedEvidence: fingerprint?.expectedEvidence || [],
              nextDifficulty: fingerprint?.difficulty || 1,
            },
          }
        : undefined,
    });
  } catch (error) {
    console.error("Failed to restore interview session:", error);
    return NextResponse.json(
      { error: "Unable to restore interview session.", code: "INTERNAL_ERROR" },
      { status: 500 }
    );
  }
}
