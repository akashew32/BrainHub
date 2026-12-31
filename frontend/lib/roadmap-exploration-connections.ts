/** Public curriculum connections only. Keep discovery independent of lab arithmetic models. */
export const SUBSPACE_LAB_TOPICS = [
  "vector-space-axioms",
  "span-and-linear-independence",
  "bases-and-dimension",
  "column-row-null-and-left-null-spaces",
  "rank-nullity-theorem",
  "direct-sums-and-quotient-spaces",
] as const;

export const RELATIONS_LAB_TOPICS = [
  "set-operations-and-identities",
  "cartesian-products-and-power-sets",
  "injective-surjective-and-bijective-maps",
  "equivalence-relations-and-partitions",
  "partial-orders-and-hasse-diagrams",
  "closures-and-transitive-reduction",
] as const;

export const ROW_REDUCTION_TOPICS = [
  "gaussian-and-gauss-jordan-elimination",
  "row-echelon-and-reduced-row-echelon-form",
  "pivot-and-free-variables",
  "homogeneous-and-nonhomogeneous-systems",
  "rank-and-consistency",
] as const;

export const LIMIT_TOPIC_MODES = [
  { topic: "numerical-graphical-and-algebraic-limits", mode: "one-sided" },
  { topic: "one-sided-and-infinite-limits", mode: "one-sided" },
  { topic: "limit-laws-and-squeeze-theorem", mode: "one-sided" },
  { topic: "continuity-and-discontinuities", mode: "one-sided" },
  { topic: "intermediate-and-extreme-value-theorems", mode: "bisection" },
  { topic: "epsilon-delta-intuition", mode: "epsilon-delta" },
] as const;

export const DISTRIBUTIONS_LAB_TOPICS = [
  "pmfs-and-cdfs",
  "bernoulli-binomial-geometric-and-poisson-laws",
  "expectation-and-tail-sum-formulas",
  "variance-covariance-and-correlation",
  "indicators-and-linearity-of-expectation",
  "probability-generating-functions",
] as const;

export const DERIVATIVE_TOPIC_MODES = [
  { topic: "derivative-from-first-principles", mode: "secants" },
  { topic: "product-quotient-and-chain-rules", mode: "forward" },
  { topic: "higher-derivatives-and-taylor-polynomials", mode: "taylor" },
  { topic: "automatic-differentiation-intuition", mode: "forward" },
] as const;

export const SEQUENCE_LAB_TOPICS = [
  "epsilon-definition-of-sequence-limits",
  "monotone-and-cauchy-sequences",
  "subsequences-and-bolzano-weierstrass",
  "limsup-and-liminf",
  "series-and-absolute-convergence",
  "rearrangements-and-summability",
] as const;

export const CONSTRAINED_COUNTING_TOPIC_MODES = [
  { topic: "sum-product-division-and-bijection-principles", mode: "incidences" },
  { topic: "permutations-combinations-and-multinomials", mode: "incidences" },
  { topic: "stars-and-bars", mode: "compositions" },
  { topic: "inclusion-exclusion", mode: "compositions" },
  { topic: "double-counting", mode: "incidences" },
  { topic: "pigeonhole-and-ramsey-style-arguments", mode: "pigeonhole" },
] as const;
