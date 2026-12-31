import { DERIVATIVE_TOPIC_MODES } from "@/lib/roadmap-exploration-connections";

export const DERIVATIVE_MODES = ["secants", "forward", "taylor"] as const;
export type DerivativeMode = (typeof DERIVATIVE_MODES)[number];
export const DERIVATIVE_MODE_TITLES: Record<DerivativeMode, string> = {
  secants: "Secants and the exact local derivative",
  forward: "Forward pairs through a computation",
  taylor: "Taylor coefficients and a remainder bound",
};
export function derivativeModeForTopic(topic: unknown): DerivativeMode {
  return DERIVATIVE_TOPIC_MODES.find((item) => item.topic === topic)?.mode ?? "secants";
}
