import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSession, getInterviewHistory } = vi.hoisted(() => ({
  getSession: vi.fn(),
  getInterviewHistory: vi.fn(),
}));

vi.mock("../../src/db/sessions", () => ({
  getSession,
  getInterviewHistory,
}));

import { GET } from "../../src/app/api/interviews/[id]/route";

const request = new Request("http://localhost/api/interviews/session-1");
const props = { params: Promise.resolve({ id: "session-1" }) };

describe("GET /api/interviews/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns a persisted transcript and the latest adaptive context", async () => {
    getSession.mockResolvedValue({
      id: "session-1",
      candidate_id: "candidate-1",
      status: "ASSESSING",
      started_at: "2026-01-01T12:00:00.000Z",
      current_turn: 1,
      current_competency: "RAG Architecture",
      assessment_state: {
        competencies: {
          "RAG Architecture": { uncertainty: 0.35 },
        },
        trajectory: [
          {
            strategy: "PROBE_DEPTH",
            decision: "Test production trade-offs.",
            fingerprint: {
              competency: "RAG Architecture",
              expectedEvidence: ["Explain retrieval trade-offs"],
              difficulty: 4,
            },
          },
        ],
      },
    });
    getInterviewHistory.mockResolvedValue([
      {
        id: "question-1",
        role: "interviewer",
        content: "How would you design retrieval?",
        turn_number: 1,
        target_competency: "RAG Architecture",
        question_type: "system_design",
        difficulty: 4,
      },
      {
        id: "answer-1",
        role: "candidate",
        content: "I would begin with chunking.",
        turn_number: 2,
      },
    ]);

    const response = await GET(request, props);

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      sessionId: "session-1",
      candidateId: "candidate-1",
      status: "ASSESSING",
      turns: [
        { id: "question-1", role: "interviewer", topic: "RAG Architecture" },
        { id: "answer-1", role: "candidate" },
      ],
      telemetry: {
        knowledgeState: { uncertainty: 0.35 },
        decision: {
          strategy: "PROBE_DEPTH",
          targetCompetency: "RAG Architecture",
          nextDifficulty: 4,
        },
      },
    });
  });

  it("returns 404 without querying transcript data for an unknown session", async () => {
    getSession.mockResolvedValue(null);

    const response = await GET(request, props);

    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({
      error: "Session not found.",
      code: "SESSION_NOT_FOUND",
    });
    expect(getInterviewHistory).not.toHaveBeenCalled();
  });
});
