import type { NotebookAttempt, ProofDetails } from "@/lib/curriculum";

export function comparisonAttempt(overrides: Partial<NotebookAttempt> = {}): NotebookAttempt {
  return {
    attempt_id: 20,
    session_id: "saved-owned-session",
    mode: "practice",
    created_at: "2026-11-12T10:30:00Z",
    correct: false,
    hints_used: 0,
    assistance: "independent",
    prompt: "Solve $2c=1$.",
    concept: "Coefficients",
    submitted_answer: " 2\n",
    expected_answer: "1/2",
    solution: "Saved explanation: divide both sides by two.",
    ...overrides,
  };
}
export function comparisonProof(): ProofDetails {
  return {
    submitted_steps: [
      { step: 2, text: "Conclude first." },
      { step: 1, text: "Establish the premise.", justification: "Saved premise justification." },
    ],
    expected_steps: [
      { step: 1, text: "Establish the premise.", justification: "Saved premise justification." },
      { step: 2, text: "Conclude first." },
    ],
    first_divergence: 1,
    correct_prefix_length: 0,
    total_steps: 2,
    explanation: "Saved proof feedback: the premise must come before the conclusion.",
    violated_dependencies: [{ step: 2, requires: 1 }],
  };
}
