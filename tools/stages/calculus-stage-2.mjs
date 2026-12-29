/** Independent numerical models for calculus stage 2.
 * Every row binds a full literal prompt to a calculation from its mathematical
 * hypotheses. This module never reads a curriculum file, stored answer or grader.
 * Exact threshold models solve the stated sufficient or necessary inequality;
 * analytic limits are evaluated through identities and theorems reviewed separately.
 */
export const numericModels = [];
numericModels.push({
  id: "numerical-graphical-and-algebraic-limits-01",
  prompt: "Evaluate $\\lim_{x\\to3}(x^2-9)/(x-3)$.",
  expected: 3 + 3,
});
numericModels.push({
  id: "numerical-graphical-and-algebraic-limits-03",
  prompt: "Evaluate $\\lim_{x\\to0}(\\sqrt{9+x}-3)/x$.",
  expected: 1 / (Math.sqrt(9) + 3),
});
numericModels.push({
  id: "numerical-graphical-and-algebraic-limits-04",
  prompt:
    "Evaluate $\\lim_{x\\to2}(x^3-8)/(x-2)$ using algebra rather than a differentiation rule.",
  expected: 2 ** 2 + 2 * 2 + 2 ** 2,
});
numericModels.push({
  id: "numerical-graphical-and-algebraic-limits-06",
  prompt:
    "Let $g(x)=2x$ for $x\\ne2$, with $g(2)=-1$. Return $[\\lim_{x\\to2^-}g(x),\\lim_{x\\to2^+}g(x),g(2)]$ in that order.",
  expected: [2 * 2, 2 * 2, -1],
});
numericModels.push({
  id: "numerical-graphical-and-algebraic-limits-07",
  prompt: "Evaluate $\\lim_{x\\to2}(x^2-4)/(x^2-x-2)$.",
  expected: (2 + 2) / (2 + 1),
});
numericModels.push({
  id: "numerical-graphical-and-algebraic-limits-08",
  prompt:
    "Choose the real parameter $a$ so that $\\lim_{x\\to2}(x^2+ax-6)/(x-2)$ is finite. Return $[a,\\text{the resulting limit}]$.",
  expected: (() => {
    const a = (6 - 2 ** 2) / 2;
    return [a, 2 + (a + 2)];
  })(),
});
numericModels.push({
  id: "numerical-graphical-and-algebraic-limits-09",
  prompt: "Evaluate the limit $\\lim_{x\\to4}(\\sqrt{x}-2)/(x-4)$.",
  expected: 1 / (Math.sqrt(4) + 2),
});
numericModels.push({
  id: "one-sided-and-infinite-limits-01",
  prompt:
    "For $f(x)=|x-2|/(x-2)$, return $[\\lim_{x\\to2^-}f(x),\\lim_{x\\to2^+}f(x)]$.",
  expected: [Math.abs(-1) / -1, Math.abs(1) / 1],
});
numericModels.push({
  id: "one-sided-and-infinite-limits-05",
  prompt: "Evaluate $\\lim_{x\\to-\\infty}(2x^3+5x)/(-4x^3+1)$.",
  expected: 2 / -4,
});
numericModels.push({
  id: "one-sided-and-infinite-limits-07",
  prompt:
    "Choose $\\delta=1/k$ with positive integer $k$. What is the smallest $k$ such that every $x$ with $0<|x-2|<\\delta$ satisfies $1/(x-2)^2>25$?",
  expected: Math.ceil(Math.sqrt(25)),
});
numericModels.push({
  id: "one-sided-and-infinite-limits-08",
  prompt:
    "What is the least nonnegative integer $R$ such that $|x/(x+1)-1|<1/100$ for every real $x>R$?",
  expected: 100 - 1,
});
numericModels.push({
  id: "one-sided-and-infinite-limits-10",
  prompt:
    "Evaluate $\\lim_{x\\to-\\infty}(\\sqrt{x^2+6x}+x)$, using the real domain on the sufficiently negative tail.",
  expected: -6 / (Math.sqrt(1) + 1),
});
numericModels.push({
  id: "limit-laws-and-squeeze-theorem-01",
  prompt:
    "As $x\\to a$, suppose $f(x)\\to2$ and $g(x)\\to-3$. Find $\\lim_{x\\to a}(3f(x)-2g(x))$.",
  expected: 3 * 2 - 2 * -3,
});
numericModels.push({
  id: "limit-laws-and-squeeze-theorem-02",
  prompt: "Evaluate $\\lim_{x\\to0}x^2\\cos(1/x)$.",
  expected: 0 ** 2,
});
numericModels.push({
  id: "limit-laws-and-squeeze-theorem-03",
  prompt: "Angles are in radians. Evaluate $\\lim_{x\\to0}\\sin(5x)/x$.",
  expected: 5 * 1,
});
numericModels.push({
  id: "limit-laws-and-squeeze-theorem-04",
  prompt: "Using radians, evaluate $\\lim_{x\\to0}(1-\\cos(2x))/x^2$.",
  expected: 2 * 1 ** 2,
});
numericModels.push({
  id: "limit-laws-and-squeeze-theorem-08",
  prompt:
    "Angles are in radians. Evaluate $\\lim_{x\\to0}\\sin(3x)/\\sin(2x)$.",
  expected: (3 * 1) / (2 * 1),
});
numericModels.push({
  id: "limit-laws-and-squeeze-theorem-09",
  prompt: "Using radians, evaluate $\\lim_{x\\to0}(\\sqrt{1+x}-1)/\\sin(2x)$.",
  expected: 1 / (2 * 1) / (Math.sqrt(1) + 1),
});
numericModels.push({
  id: "continuity-and-discontinuities-01",
  prompt:
    "Define $f(x)=(x^2-1)/(x-1)$ for $x\\ne1$, and $f(1)=k$. Which number $k$ makes $f$ continuous at $1$?",
  expected: 1 + 1,
});
numericModels.push({
  id: "continuity-and-discontinuities-02",
  prompt:
    "Let $F(x)=2x+a$ for $x<1$, $F(1)=5$, and $F(x)=bx+1$ for $x>1$. Return $[a,b]$ for continuity at $1$.",
  expected: [5 - 2 * 1, (5 - 1) / 1],
});
numericModels.push({
  id: "continuity-and-discontinuities-04",
  prompt:
    "For the original rational function $r(x)=(x^2-9)/((x-3)(x+1))$, return $[\\text{height of its removable hole},\\text{location of its pole}]$.",
  expected: [(3 + 3) / (3 + 1), -1],
});
numericModels.push({
  id: "continuity-and-discontinuities-07",
  prompt:
    "For the floor function $f(x)=\\lfloor x\\rfloor$, find the jump size $\\lim_{x\\to2^+}f(x)-\\lim_{x\\to2^-}f(x)$.",
  expected: Math.floor(2.25) - Math.floor(1.75),
});
numericModels.push({
  id: "continuity-and-discontinuities-09",
  prompt:
    "Angles are in radians. Define $p(x)=\\sin(7x)/x$ for $x\\ne0$ and $p(0)=k$. Find $k$ for continuity at $0$.",
  expected: 7 * 1,
});
numericModels.push({
  id: "intermediate-and-extreme-value-theorems-02",
  prompt:
    "Perform one bisection update for $f(x)=x^3-2$ on $[1,2]$. Return the retained bracket $[\\text{left},\\text{right}]$.",
  expected: (() => {
    const a = 1,
      b = 2,
      m = (a + b) / 2;
    const f = (x) => x ** 3 - 2;
    return f(a) * f(m) < 0 ? [a, m] : [m, b];
  })(),
});
numericModels.push({
  id: "intermediate-and-extreme-value-theorems-03",
  prompt:
    "For $p(x)=x^2-4x+7$ on $[0,5]$, return $[\\text{minimum value},\\text{maximum value}]$.",
  expected: (() => {
    const a = 0,
      b = 5,
      center = 4 / 2,
      base = 7 - center ** 2;
    const nearest = Math.min(b, Math.max(a, center));
    return [
      (nearest - center) ** 2 + base,
      Math.max((a - center) ** 2, (b - center) ** 2) + base,
    ];
  })(),
});
numericModels.push({
  id: "intermediate-and-extreme-value-theorems-05",
  prompt:
    "A bisection bracket starts with width $3$. Assuming no exact root is found, what is the smallest number $n$ of exact halvings that guarantees bracket width at most $1/32$?",
  expected: (() => {
    let n = 0;
    while (3 * 32 > 2 ** n) n++;
    return n;
  })(),
});
numericModels.push({
  id: "intermediate-and-extreme-value-theorems-08",
  prompt:
    "For $f(x)=|x-2|+|x+1|$ on $[-3,4]$, return $[\\text{minimum value},\\text{maximum value}]$.",
  expected: (() => {
    const f = (x) => Math.abs(x - 2) + Math.abs(x + 1);
    const values = [-3, -1, 2, 4].map(f);
    return [Math.min(...values), Math.max(...values)];
  })(),
});
numericModels.push({
  id: "intermediate-and-extreme-value-theorems-09",
  prompt:
    "A function $f$ is continuous on $[0,1]$, with $f(0)=-2$ and $f(1)=3$. How many distinct integer output levels are guaranteed to occur at some interior input in $(0,1)$ by the intermediate value theorem alone?",
  expected: (() => {
    let count = 0;
    for (let y = -2 + 1; y < 3; y++) count++;
    return count;
  })(),
});
numericModels.push({
  id: "epsilon-delta-intuition-01",
  prompt:
    "For $f(x)=3x-1$ at $a=2$, let $\\epsilon=0.06$ and restrict $\\delta=1/k$ with positive integer $k$. What is the smallest $k$ such that $0<|x-2|<\\delta$ always implies $|f(x)-5|<\\epsilon$?",
  expected: (3 * 100) / 6,
});
numericModels.push({
  id: "epsilon-delta-intuition-02",
  prompt:
    "For $0<|x-1|<0.05$, the identity $|(4x+2)-6|=4|x-1|$ yields $|(4x+2)-6|<C$ with $C=4(0.05)$. Compute $C$.",
  expected: 4 * (5 / 100),
});
numericModels.push({
  id: "epsilon-delta-intuition-04",
  prompt:
    "For $x^2$ at $2$, use only the sufficient certificate $|x^2-4|<5\\delta$ when $0<|x-2|<\\delta\\le1$. Let $\\epsilon=3/20$ and $\\delta=1/k$ for positive integer $k$. What is the smallest $k$ certified by the stated bound, requiring $5/k\\le3/20$? Do not optimize the actual quadratic error.",
  expected: Math.ceil((5 * 20) / 3),
});
numericModels.push({
  id: "epsilon-delta-intuition-07",
  prompt:
    "For $f(x)=1/x$ at $2$, use only the certificate $|1/x-1/2|<\\delta/2$ when $0<|x-2|<\\delta\\le1$. Let $\\epsilon=1/20$ and $\\delta=1/k$ for positive integer $k$. Find the smallest $k$ certified by $1/(2k)\\le1/20$, without optimizing the exact reciprocal error.",
  expected: Math.ceil(20 / 2),
});
numericModels.push({
  id: "epsilon-delta-intuition-09",
  prompt:
    "A nonnegative output error $E(x)$ obeys $E(x)\\le3|x-a|+|x-a|^2$. Use the cap $0<|x-a|<\\delta\\le1$ to certify $E(x)<4\\delta$. For $\\epsilon=1/50$ and $\\delta=1/k$ with positive integer $k$, find the smallest $k$ certified by $4/k\\le1/50$.",
  expected: 4 * 50,
});
