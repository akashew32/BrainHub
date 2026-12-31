import { learningRoadmaps } from "@/lib/roadmaps";
import { buildRoadmapSearchIndex, type TopicSearchItem } from "@/lib/roadmap-search";

type Definition = {
  id: string;
  subject: string;
  title: string;
  notation: string;
  meaning: string;
  conditions: string;
  example: string;
  topic: string;
  aliases: string;
};
const definitions: Definition[] = [
  {
    id: "probability-space",
    subject: "probability",
    title: "Sample space and event algebra",
    notation: "$\\Omega,\\;\\mathcal F,\\;P$",
    meaning:
      "Outcomes belong to the sample space. Events belong to the chosen sigma-algebra, and probability assigns them a normalized countably additive mass.",
    conditions:
      "A sigma-algebra contains the whole space and is closed under complements and countable unions. It need not contain every subset of an infinite space.",
    example:
      "On $\\Omega=\\{a,b,c\\}$, the event family $\\{\\varnothing,\\{a\\},\\{b,c\\},\\Omega\\}$ cannot distinguish b from c.",
    topic: "sample-spaces-and-sigma-algebra-intuition",
    aliases: "sigma σ event measurable outcome",
  },
  {
    id: "probability-union",
    subject: "probability",
    title: "Union and overlap",
    notation: "$P(A\\cup B)=P(A)+P(B)-P(A\\cap B)$",
    meaning:
      "Adding the two event probabilities counts their shared outcomes twice, so subtract the overlap once.",
    conditions:
      "The two events must belong to the same probability space. Adding probabilities without subtraction requires disjoint events.",
    example: "If $P(A)=2/5$, $P(B)=1/2$ and $P(A\\cap B)=1/10$, then $P(A\\cup B)=4/5$.",
    topic: "event-algebra-and-continuity",
    aliases: "inclusion exclusion intersection disjoint",
  },
  {
    id: "probability-conditional",
    subject: "probability",
    title: "Conditional probability",
    notation: "$P(A\\mid B)=P(A\\cap B)/P(B)$",
    meaning: "Restrict attention to the conditioning event, then normalize its probability to one.",
    conditions:
      "This elementary ratio requires $P(B)>0$. Reversing A and B changes the conditioning population.",
    example: "If $P(A\\cap B)=3/20$ and $P(B)=3/5$, then $P(A\\mid B)=1/4$.",
    topic: "conditional-probability",
    aliases: "given Bayes denominator",
  },
  {
    id: "probability-independent",
    subject: "probability",
    title: "Independence",
    notation: "$P(A\\cap B)=P(A)P(B)$",
    meaning:
      "The joint mass factors into the two marginal probabilities. Independence is different from disjointness.",
    conditions:
      "The product definition also works when an event has probability zero. Pairwise independence of several events does not imply mutual independence.",
    example:
      "Two disjoint events each of probability $1/3$ have joint probability zero, rather than $1/9$, so they are dependent.",
    topic: "independence-and-conditional-independence",
    aliases: "joint marginal pairwise mutual",
  },
  {
    id: "probability-pmf",
    subject: "probability",
    title: "Probability mass function",
    notation: "$p_X(x)=P(X=x),\\qquad\\sum_xp_X(x)=1$",
    meaning:
      "The PMF groups all outcomes giving the same numerical value and records their combined probability.",
    conditions:
      "Masses are nonnegative on a finite or countable support. A zero-mass listed value is not positive-mass support.",
    example:
      "Values $-2$ and $3$ with probabilities $3/5$ and $2/5$ have mean zero, even though zero is not in their support.",
    topic: "pmfs-and-cdfs",
    aliases: "discrete support mass normalization",
  },
  {
    id: "probability-cdf",
    subject: "probability",
    title: "CDF and lower quantile",
    notation: "$F_X(t)=P(X\\le t)$",
    meaning:
      "The CDF includes probability at the threshold. A lower quantile is the first level reached by this cumulative probability, interpreted using an infimum in general.",
    conditions:
      "For $0<u<1$, use $\\inf\\{t:F_X(t)\\ge u\\}$. A finite nonempty support also gives a finite lower quantile at u=1; arbitrary unbounded laws need not.",
    example: "For $P(X=0)=1/3$ and $P(X=4)=2/3$, $F_X(0)=1/3$ and the lower quantile at $u=1/3$ is zero.",
    topic: "pmfs-and-cdfs",
    aliases: "inclusive cumulative inverse quantile percentile",
  },
  {
    id: "probability-moments",
    subject: "probability",
    title: "Expectation and variance",
    notation: "$\\operatorname{Var}(X)=E[X^2]-(E[X])^2$",
    meaning:
      "Expectation weights values by their probabilities. Variance measures mean squared distance from the mean.",
    conditions:
      "The displayed finite variance identity assumes a finite second moment. An arbitrary signed infinite sum cannot be regrouped without an integrability justification.",
    example:
      "A variable taking $-1$ and $5$ with equal probabilities has mean 2, second moment 13 and variance 9.",
    topic: "variance-covariance-and-correlation",
    aliases: "mean moment spread second square integrable",
  },
  {
    id: "probability-pgf",
    subject: "probability",
    title: "Generating functions and factorial moments",
    notation: "$G(z)=E[z^N],\\qquad G''(1)=E[N(N-1)]$",
    meaning:
      "The coefficients encode integer-count probabilities. Derivatives at one give factorial moments, not ordinary powers directly.",
    conditions:
      "For a finite nonnegative integer-valued law G is a polynomial and these derivatives are justified termwise. Infinite laws require convergence and moment conditions at the evaluation point.",
    example:
      "For $G(z)=1/4+3z^2/4$, the mean is $3/2$, the second factorial moment is $3/2$, and $E[N^2]=3$.",
    topic: "probability-generating-functions",
    aliases: "PGF polynomial count factorial derivative",
  },
  {
    id: "linear-span",
    subject: "linear-algebra",
    title: "Span and coefficient relations",
    notation: "$\\operatorname{span}(v_1,\\ldots,v_k)=\\{\\sum_i c_iv_i:c_i\\in\\mathbb R\\}$",
    meaning:
      "A span contains all real linear combinations. Relations are coefficient vectors that produce the zero ambient vector.",
    conditions:
      "The ambient vector space and scalar field must be specified. An empty family spans the zero subspace; a family containing a zero vector is dependent.",
    example: "For $v_1=(1,2)$ and $v_2=(3,6)$, the coefficient relation $(-3,1)$ gives $-3v_1+v_2=0$.",
    topic: "span-and-linear-independence",
    aliases: "linear combination independent dependent null coefficients",
  },
  {
    id: "linear-dot",
    subject: "linear-algebra",
    title: "Dot product and Euclidean norm",
    notation: "$u\\cdot v=\\sum_i u_iv_i,\\qquad\\|u\\|=\\sqrt{u\\cdot u}$",
    meaning: "The real dot product measures alignment; its induced norm measures length.",
    conditions:
      "Vectors need the same dimension. An angle formula dividing by both norms requires both vectors to be nonzero.",
    example: "For $u=(2,-1)$ and $v=(1,2)$, the dot product is zero and both vectors have length $\\sqrt5$.",
    topic: "dot-products-norms-and-angles",
    aliases: "inner product length orthogonal angle",
  },
  {
    id: "linear-composition",
    subject: "linear-algebra",
    title: "Matrix composition order",
    notation: "$[T\\circ S]=[T][S]$",
    meaning: "With column coordinates, the rightmost matrix acts first.",
    conditions:
      "The intermediate dimensions and the coordinate bases must match. Matrix multiplication is generally not commutative.",
    example: "Let $S(x,y)=(x,0)$ and $T(x,y)=(y,x)$. Then $T(S(2,7))=(0,2)$ while $S(T(2,7))=(7,0)$.",
    topic: "linear-transformations-in-coordinates",
    aliases: "matrix multiply column coordinates order",
  },
  {
    id: "linear-basis",
    subject: "linear-algebra",
    title: "Basis and coordinates",
    notation: "$v=\\sum_i [v]_{B,i}b_i$",
    meaning:
      "A basis spans the space and is linearly independent, so every vector has one coefficient list in that ordered basis.",
    conditions:
      "Coordinate entries depend on the order and choice of basis. Coordinates in coefficient space are not automatically ambient coordinates.",
    example: "In $B=((1,1),(1,-1))$, the vector $(6,2)$ has coordinates $[v]_B=(4,2)$.",
    topic: "bases-and-dimension",
    aliases: "ordered basis dimension unique representation",
  },
  {
    id: "linear-null",
    subject: "linear-algebra",
    title: "Kernel and affine solution family",
    notation: "$\\ker A=\\{x:Ax=0\\},\\qquad Ax=b\\Rightarrow x=x_p+z$",
    meaning: "Once one particular solution exists, every other solution differs from it by a kernel vector.",
    conditions:
      "Here $z\\in\\ker A$. If the nonhomogeneous system is inconsistent there is no particular solution and no such affine family.",
    example: "For $x+2y=7$, all solutions are $(7,0)+t(-2,1)$ with $t\\in\\mathbb R$.",
    topic: "homogeneous-and-nonhomogeneous-systems",
    aliases: "nullspace particular free affine homogeneous",
  },
  {
    id: "linear-rank-nullity",
    subject: "linear-algebra",
    title: "Rank–nullity",
    notation: "$\\dim V=\\dim\\ker T+\\dim\\operatorname{im}T$",
    meaning:
      "For a finite-dimensional domain, independent kernel directions and independent image directions account for all domain coordinates.",
    conditions:
      "T must be linear and V finite-dimensional for this ordinary integer dimension formula. Count coefficient columns, not an augmented right-hand-side column.",
    example:
      "A linear map from $\\mathbb R^7$ with rank 4 has kernel dimension 3, regardless of the target dimension once such a rank is possible.",
    topic: "rank-nullity-theorem",
    aliases: "rank nullity dimension domain image",
  },
  {
    id: "linear-direct",
    subject: "linear-algebra",
    title: "Direct sum",
    notation: "$U\\oplus W,\\qquad U\\cap W=\\{0\\}$",
    meaning:
      "A sum of two subspaces is direct exactly when the decomposition into one vector from each is unique.",
    conditions:
      "Directness of U+W does not itself say the sum fills a larger ambient space. Coefficients in redundant spanning families can still be nonunique.",
    example:
      "In $\\mathbb R^3$, the x-axis and y-axis have a direct sum, but their sum is only the xy-plane.",
    topic: "direct-sums-and-quotient-spaces",
    aliases: "intersection unique decomposition ambient",
  },
  {
    id: "linear-quotient",
    subject: "linear-algebra",
    title: "Quotient vector space",
    notation: "$v+U=\\{v+u:u\\in U\\}$",
    meaning: "A quotient identifies two vectors when their difference lies in the chosen subspace.",
    conditions:
      "The identified set U must be a subspace. A coset generally has many representatives; choosing one requires an additional rule.",
    example:
      "Modulo the x-axis in $\\mathbb R^2$, $(2,5)$ and $(-4,5)$ represent the same coset because their difference lies on that axis.",
    topic: "direct-sums-and-quotient-spaces",
    aliases: "coset equivalence representative modulo",
  },
  {
    id: "calculus-compose",
    subject: "calculus",
    title: "Composition and inverse",
    notation: "$(f\\circ g)(x)=f(g(x))$",
    meaning:
      "Composition first applies the inner function. A two-sided inverse reverses the function on its stated domain and codomain.",
    conditions:
      "The output of the inner function must lie in the outer domain. An inverse requires bijectivity after any stated restriction.",
    example:
      "The square function on the reals has no inverse function; restricted to $[0,\\infty)$ with that codomain, its inverse is the principal square root.",
    topic: "function-composition-and-inverses",
    aliases: "domain codomain restriction bijection",
  },
  {
    id: "calculus-sided",
    subject: "calculus",
    title: "One-sided and two-sided limits",
    notation: "$\\lim_{x\\to a^-}f(x),\\quad\\lim_{x\\to a^+}f(x)$",
    meaning:
      "A side specifies the permitted approach direction. For a full neighborhood domain, a finite two-sided limit exists exactly when both finite one-sided limits agree.",
    conditions:
      "An isolated point value does not determine a punctured-neighborhood limit. A side with no domain points approaching a needs separate domain treatment.",
    example:
      "For $f(x)=|x|/x$ on nonzero real inputs, the limits at zero are -1 from the left and 1 from the right, so there is no two-sided limit.",
    topic: "one-sided-and-infinite-limits",
    aliases: "left right punctured neighborhood",
  },
  {
    id: "calculus-epsilon",
    subject: "calculus",
    title: "Epsilon–delta order",
    notation: "$\\forall\\epsilon>0\\;\\exists\\delta>0\\;\\forall x$",
    meaning:
      "Each output tolerance gets one input radius that must work for every permitted input inside that radius.",
    conditions:
      "For a limit at a, the implication uses $0<|x-a|<\\delta$. The radius may depend on epsilon and the fixed function/point, but not on the subsequently quantified x.",
    example:
      "For $f(x)=5x$ at a, $\\delta=\\epsilon/5$ guarantees $|f(x)-f(a)|<\\epsilon$ whenever $|x-a|<\\delta$.",
    topic: "epsilon-delta-intuition",
    aliases: "ε δ tolerance radius quantifier",
  },
  {
    id: "calculus-derivative",
    subject: "calculus",
    title: "Derivative from secants",
    notation: "$f'(a)=\\lim_{h\\to0}\\frac{f(a+h)-f(a)}h$",
    meaning: "The derivative is a limit of difference quotients, rather than one sampled finite increment.",
    conditions:
      "The quotient uses h nonzero, and the required two-sided finite limit must exist. A function can be continuous at a without being differentiable there.",
    example:
      "For $f(x)=x^2$ at $a=-2$, the secant is $-4+h$ and its limit is -4. The finite secant at h=1/2 is -7/2.",
    topic: "derivative-from-first-principles",
    aliases: "slope secant tangent differentiable",
  },
  {
    id: "calculus-chain",
    subject: "calculus",
    title: "Chain rule",
    notation: "$(f\\circ g)'(a)=f'(g(a))g'(a)$",
    meaning: "Local rates multiply through a composition.",
    conditions:
      "The inner function must be differentiable at a and the outer function differentiable at g(a). A formula at a nonsmooth executed branch does not establish these hypotheses.",
    example: "For $h(x)=(2x^2+3)^3$, $h'(x)=12x(2x^2+3)^2$.",
    topic: "product-quotient-and-chain-rules",
    aliases: "composition product local rates",
  },
  {
    id: "calculus-implicit",
    subject: "calculus",
    title: "Implicit derivative",
    notation: "$y'=-F_x/F_y$",
    meaning:
      "Differentiate the identity F(x,y(x))=0 and solve for the derivative of the locally represented function.",
    conditions:
      "The usual local implicit-function guarantee assumes F is continuously differentiable near the point and $F_y\\ne0$ there. If F_y=0 this formula gives no conclusion by itself.",
    example: "For $x^2+2y^2=9$ at $(1,2)$, the derivative is $-x/(2y)=-1/4$.",
    topic: "implicit-and-logarithmic-differentiation",
    aliases: "partial derivative implicit function neighborhood",
  },
  {
    id: "calculus-taylor",
    subject: "calculus",
    title: "Taylor coefficient versus derivative",
    notation: "$T_n(a+h)=\\sum_{j=0}^n\\frac{f^{(j)}(a)}{j!}h^j$",
    meaning: "The coefficient of h^j is the jth derivative divided by j factorial.",
    conditions:
      "A finite Taylor polynomial does not alone prove equality with the function or convergence of an infinite series. A remainder claim needs its own hypotheses and bound.",
    example: "For $f(x)=x^3$ at a=2, $f(2+h)=8+12h+6h^2+h^3$, so $f''(2)=12$, rather than 6.",
    topic: "higher-derivatives-and-taylor-polynomials",
    aliases: "factorial jet local polynomial remainder",
  },
  {
    id: "calculus-ad",
    subject: "calculus",
    title: "Automatic differentiation seed",
    notation: "$(v,\\dot v),\\qquad\\varepsilon^2=0$",
    meaning: "A forward pair propagates a value and a first-order response through a specified computation.",
    conditions:
      "A scalar input seeded with s gives output tangent s times the ordinary derivative at a valid differentiable input. Zero tangent from zero seed does not imply zero derivative.",
    example:
      "For $f(x)=x^2$ at x=3 with seed -2, the pair output is $(9,-12)$ while the ordinary derivative is 6.",
    topic: "automatic-differentiation-intuition",
    aliases: "dual tangent seed forward graph",
  },
  {
    id: "analysis-negation",
    subject: "real-analysis",
    title: "Negating nested quantifiers",
    notation: "$\\neg(\\forall x\\;\\exists y\\;P)=\\exists x\\;\\forall y\\;\\neg P$",
    meaning:
      "Negation switches each universal and existential quantifier and negates the final predicate, while retaining the order of variables.",
    conditions:
      "Every variable retains its stated domain. Reordering the quantifiers generally changes the claim.",
    example:
      "The negation of every real x having an integer n>x is: there exists a real x for which every integer n satisfies n≤x.",
    topic: "propositions-quantifiers-and-negation",
    aliases: "forall exists logic not quantifiers",
  },
  {
    id: "analysis-supremum",
    subject: "real-analysis",
    title: "Supremum versus maximum",
    notation: "$s=\\sup A$",
    meaning: "A supremum is the least upper bound. A maximum is an upper bound that also belongs to the set.",
    conditions:
      "The real least-upper-bound theorem applies to nonempty real sets bounded above. Membership is an extra requirement for a maximum.",
    example:
      "For $A=(1,4)$, the supremum is 4 but no maximum exists. The infimum is 1 and no minimum exists.",
    topic: "suprema-infima-and-order",
    aliases: "least upper bound max attained infimum",
  },
  {
    id: "analysis-completeness",
    subject: "real-analysis",
    title: "Completeness of the reals",
    notation: "$A\\ne\\varnothing,\\ A\\text{ bounded above}\\Rightarrow\\sup A\\in\\mathbb R$",
    meaning: "Every nonempty bounded-above set of real numbers has a real least upper bound.",
    conditions:
      "Boundedness and nonemptiness matter. The corresponding statement fails in the rationals even when the set has rational upper bounds.",
    example:
      "The positive rational numbers q satisfying $q^2<3$ have real supremum $\\sqrt3$, which is not rational.",
    topic: "completeness-axiom",
    aliases: "least upper bound rational gap",
  },
  {
    id: "analysis-archimedean",
    subject: "real-analysis",
    title: "Archimedean property",
    notation: "$\\forall x\\in\\mathbb R\\;\\exists n\\in\\mathbb N:\ n>x$",
    meaning:
      "The positive integers have no finite real upper bound; reciprocal integer steps can therefore be made smaller than any positive real tolerance.",
    conditions:
      "For $1/n<\\epsilon$, epsilon must be positive and n a positive integer. A least admissible n may depend on a strict boundary.",
    example: "For $1/n<2/9$, n=5 works, while n=4 fails.",
    topic: "archimedean-property",
    aliases: "natural integer reciprocal strict epsilon",
  },
  {
    id: "analysis-density",
    subject: "real-analysis",
    title: "Density between endpoints",
    notation: "$a<b\\Rightarrow\\exists q\\in\\mathbb Q:\ a<q<b$",
    meaning:
      "Every nonempty real open interval contains a rational number; it also contains an irrational number.",
    conditions:
      "Strictly distinct endpoints are essential. Density is not the same as countability or completeness.",
    example: "Between 1 and 3/2 lie the rational 5/4 and the irrational $\\sqrt2$.",
    topic: "density-of-rationals-and-irrationals",
    aliases: "rational irrational interval dense",
  },
  {
    id: "analysis-cauchy",
    subject: "real-analysis",
    title: "Cauchy tail quantifiers",
    notation: "$\\forall\\epsilon>0\\;\\exists N\\;\\forall m,n\\ge N:\ |a_m-a_n|<\\epsilon$",
    meaning: "Every pair of sufficiently late terms must be close, without first specifying a limit.",
    conditions:
      "Small consecutive increments alone are insufficient. A real Cauchy sequence converges by completeness; a rational Cauchy sequence need not converge to a rational value.",
    example:
      "For $a_n=1/n$, every finite pair m,n≥10 has distance strictly below 1/10, although the tail-distance supremum is 1/10.",
    topic: "monotone-and-cauchy-sequences",
    aliases: "pairwise two index completeness tail",
  },
  {
    id: "analysis-limsup",
    subject: "real-analysis",
    title: "Limsup and liminf",
    notation: "$\\limsup a_n=\\lim_{N\\to\\infty}\\sup_{n\\ge N}a_n$",
    meaning: "Take an extremum over each entire infinite tail, then a limit of those tail extrema.",
    conditions:
      "For bounded real sequences these are finite. A maximum of a displayed finite prefix is not the supremum of an infinite tail.",
    example:
      "For $a_n=(-1)^n+2/n$, the limsup is 1 and the liminf is -1, even though some early values exceed 1.",
    topic: "limsup-and-liminf",
    aliases: "subsequence cluster tail supremum infimum",
  },
  {
    id: "analysis-absolute",
    subject: "real-analysis",
    title: "Absolute and conditional convergence",
    notation: "$\\sum |a_n|<\\infty$",
    meaning:
      "Absolute convergence implies convergence. Conditional convergence means the ordinary series converges while its absolute-value series diverges.",
    conditions:
      "The terms tending to zero is necessary, not sufficient. Cesaro or Abel assignments are separate notions from the ordinary partial-sum limit.",
    example:
      "The alternating harmonic series is conditional. The series $1-1+1-1+\\cdots$ has no ordinary sum, although its Cesaro means tend to 1/2.",
    topic: "series-and-absolute-convergence",
    aliases: "series rearrangement summability Cesaro Abel",
  },
  {
    id: "discrete-subsets",
    subject: "discrete-math",
    title: "Subset and power set",
    notation: "$A\\subseteq B,\\qquad\\mathcal P(A)=\\{S:S\\subseteq A\\}$",
    meaning: "Subset inclusion compares membership. The power set contains subsets as its elements.",
    conditions:
      "An element of A and a subset of A are different object types. For finite |A|=n, the power set has size 2^n.",
    example: "For $A=\\{p,q\\}$, the power set is $\\{\\varnothing,\\{p\\},\\{q\\},\\{p,q\\}\\}$.",
    topic: "cartesian-products-and-power-sets",
    aliases: "membership inclusion empty cardinality",
  },
  {
    id: "discrete-preimage",
    subject: "discrete-math",
    title: "Image and preimage",
    notation: "$f^{-1}(B)=\\{x:f(x)\\in B\\}$",
    meaning:
      "A preimage collects all domain elements whose outputs land in a target set. This notation does not require an inverse function.",
    conditions:
      "For a map f:X→Y, B is a subset of Y and its preimage is a subset of X. A preimage can be empty or contain multiple elements.",
    example: "For $f(x)=x^2$ on the reals, $f^{-1}(\\{9\\})=\\{-3,3\\}$ even though f is not one-to-one.",
    topic: "injective-surjective-and-bijective-maps",
    aliases: "inverse function injective surjective domain codomain",
  },
  {
    id: "discrete-equivalence",
    subject: "discrete-math",
    title: "Equivalence relation and class",
    notation: "$[x]=\\{y:y\\sim x\\}$",
    meaning:
      "A reflexive, symmetric and transitive relation partitions its domain into disjoint nonempty classes.",
    conditions:
      "Two classes are either identical or disjoint. A class is a set of elements, distinct from a chosen representative.",
    example:
      "Under congruence modulo 4 on the integers, 1 and 9 lie in the same class, while 1 and 3 do not.",
    topic: "equivalence-relations-and-partitions",
    aliases: "reflexive symmetric transitive partition representative",
  },
  {
    id: "discrete-order",
    subject: "discrete-math",
    title: "Partial order and cover",
    notation: "$x<y,\\qquad x\\prec y$",
    meaning:
      "A partial order is reflexive, antisymmetric and transitive. A cover has no strictly intermediate element in that order.",
    conditions:
      "The cover notation varies by author; here it means x<y with no z satisfying x<z<y. A minimal element need not be least, and incomparable elements may coexist.",
    example:
      "Under divisibility on $\\{1,2,3,6\\}$, 1 is covered by 2 and 3; 1 is below 6 but is not covered by 6.",
    topic: "partial-orders-and-hasse-diagrams",
    aliases: "poset Hasse antisymmetric minimal least incomparable",
  },
  {
    id: "discrete-closure",
    subject: "discrete-math",
    title: "Positive reachability and reflexive closure",
    notation: "$R^+=\\bigcup_{k\\ge1}R^k,\\qquad R^*=I\\cup R^+$",
    meaning:
      "Positive transitive closure allows paths with at least one edge. Reflexive transitive closure additionally allows zero-length paths.",
    conditions:
      "A positive cycle can put (x,x) into R+ even without an original loop. Reflexivity and symmetry are separate relation properties.",
    example: "With edges a→b and b→a, positive closure includes a→a and b→b through two-edge paths.",
    topic: "closures-and-transitive-reduction",
    aliases: "path transitive reachability reflexive cycle",
  },
  {
    id: "discrete-binomial",
    subject: "discrete-math",
    title: "Binomial coefficient",
    notation: "$\\binom nk=\\frac{n!}{k!(n-k)!}$",
    meaning:
      "For integer 0≤k≤n, the binomial coefficient counts unordered k-element subsets of n distinct labels.",
    conditions:
      "Order, labels and repetition rules matter. Ordered selections and repeated-symbol words describe different object sets.",
    example:
      "There are $\\binom52=10$ pairs of distinct labels chosen from five, and 20 ordered pairs without repetition.",
    topic: "permutations-combinations-and-multinomials",
    aliases: "choose subset factorial permutation ordered",
  },
  {
    id: "discrete-inclusion",
    subject: "discrete-math",
    title: "Finite inclusion–exclusion",
    notation: "$|A\\cup B|=|A|+|B|-|A\\cap B|$",
    meaning: "Alternating intersection counts correct multiple membership in a union.",
    conditions:
      "The ordinary cardinal subtraction formula here uses finite sets. Exactly-two membership is different from the sum of pair intersections when triple membership exists.",
    example:
      "For three finite sets with pair-intersection sum 14 and triple intersection size 3, the number in exactly two sets is $14-3(3)=5$.",
    topic: "inclusion-exclusion",
    aliases: "union overlap triple finite Bonferroni",
  },
  {
    id: "discrete-incidence",
    subject: "discrete-math",
    title: "Incidences and sharp pigeonhole bounds",
    notation: "$\\sum_v\\deg(v)=2|E|$",
    meaning:
      "Count the same finite incidence objects from two directions. A forcing threshold needs a universal argument; sharpness additionally needs a permitted smaller counterexample.",
    conditions:
      "The graph identity uses finite undirected simple graphs, with endpoint incidences counted consistently. Category thresholds depend on the allowed placements and capacities.",
    example:
      "For categories of capacities 3 and 5, nine objects force a violation when all placements are allowed; loads (3,5) show that eight do not.",
    topic: "double-counting",
    aliases: "handshaking degree pigeonhole capacity attained sharp",
  },
];
const topics = new Map(buildRoadmapSearchIndex().map((topic) => [topic.key, topic]));
export type ReferenceEntry = Omit<Definition, "topic"> & { context: TopicSearchItem };
export const REFERENCE_URL = "/roadmaps/reference";
export const REFERENCE_QUERY_LIMIT = 160;
const normalize = (text: string) =>
  text
    .normalize("NFKD")
    .replace(/\p{Mark}+/gu, "")
    .toLocaleLowerCase("en-US")
    .replace(/[^\p{Letter}\p{Number}]+/gu, " ")
    .trim();
export function referenceEntries(): ReferenceEntry[] {
  return definitions.map(({ topic, ...entry }) => {
    const context = topics.get(`${entry.subject}:${topic}`);
    if (!context) throw new Error("A reference definition has no canonical curriculum context.");
    return { ...entry, context: { ...context } };
  });
}
export function referenceFilters(source: unknown) {
  const values =
    source !== null && typeof source === "object" && !Array.isArray(source)
      ? (source as Record<string, unknown>)
      : {};
  const own = (key: string) => (Object.hasOwn(values, key) ? values[key] : undefined);
  const notices: string[] = [];
  const rawQuery = own("q"),
    rawSubject = own("subject");
  let q = "",
    subject = "all";
  if (rawQuery !== undefined) {
    if (
      typeof rawQuery !== "string" ||
      rawQuery.length > REFERENCE_QUERY_LIMIT ||
      /[\u0000-\u001f\u007f\p{Surrogate}]/u.test(rawQuery) ||
      Boolean(rawQuery.trim() && !normalize(rawQuery))
    )
      notices.push(
        "The keyword filter was ignored. Use one text value with at most 160 characters and a searchable word or number.",
      );
    else q = rawQuery.trim().replace(/\s+/g, " ");
  }
  if (rawSubject !== undefined) {
    if (
      typeof rawSubject === "string" &&
      (rawSubject === "all" || learningRoadmaps.some((item) => item.slug === rawSubject))
    )
      subject = rawSubject;
    else notices.push("The subject filter was ignored. Choose a listed subject.");
  }
  return { q, subject, notices };
}
export function filteredReferences(source: unknown) {
  const filters = referenceFilters(source),
    tokens = normalize(filters.q).split(" ").filter(Boolean);
  return {
    ...filters,
    entries: referenceEntries().filter(
      (entry) =>
        (filters.subject === "all" || entry.subject === filters.subject) &&
        tokens.every((token) =>
          normalize(
            [
              entry.title,
              entry.notation,
              entry.meaning,
              entry.conditions,
              entry.example,
              entry.aliases,
              entry.context.topicTitle,
              entry.context.stageTitle,
            ].join(" "),
          ).includes(token),
        ),
    ),
  };
}
