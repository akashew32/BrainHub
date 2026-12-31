# Subspace and Basis Lab review

The public exploration at `/roadmaps/explore/linear-algebra/subspaces` connects the six canonical third-stage linear algebra topics without changing teaching publication or learning credit. Its matrices contain rational coordinates, and their generated subspaces are considered over the real numbers. It supports one through four ambient coordinates and zero through four generators in each of two families.

## Mathematical contract

- The first family A generates U. Rank determines dimension, while an ordered basis is selected from the actual original pivot columns. Reduced columns are never substituted as if they were the original ambient vectors.
- Coefficient nullity is `generator count − rank`. Its displayed basis uses one free coefficient equal to one and the remaining free coefficients zero. These relation vectors live in coefficient space, distinct from the ambient space containing U.
- Membership uses an exact coefficient witness with free coefficients zero. All other representations are that witness plus a coefficient relation. Nonmembership returns a real linear functional y annihilating every generator, normalized so its value on the target is exactly one.
- The reducer tracks invertible row combinations and applies them to the target too. It pivots only in generator columns. The output trace is a complete augmented certificate, including zero-column cases.
- The second family B generates W. A basis of the kernel of `[A, −B]` supplies candidate common vectors with coefficient witnesses on both sides. A second independent-column selection removes zero or redundant images to construct an actual intersection basis. A dimension identity is a consistency check, not a substitute for that construction.
- The sum basis is selected from original A/B generators. Zero intersection determines directness; filling the entire ambient space is a separate condition. A target in the sum receives vectors u and w with their generator coefficients. Directness makes the vector pair unique even if coefficients within a dependent generator family are not unique.
- Empty generator lists span the zero subspace and are independent. A nonempty list containing the zero vector is dependent. The quotient dimension is displayed as the finite codimension; no canonical quotient representative is claimed.

Seven presets cover redundancy, separating obstructions, overlapping planes, nonterminating rational coordinates, zero vectors, empty spans and a four-coordinate example with a common line. These are original public learning examples. They contain no question identities or private assessment data.

## Bounded implementation and interaction review

Input accepts complete signed integers or fractions, with at most six decimal digits in each integer, and at most 24 raw characters per entry. It rejects empty/partial entries, zero denominators, expressions, decimals and scientific notation. Reduced exact fractions are capped at 256 bits. Arithmetic operations are counted per analysis with a fixed 6,000-operation ceiling; dimension/generator loops and all output sizes are bounded. No mutable arithmetic state survives between analyses.

Raw strings are never normalized into the editor. Fixed hidden-cell storage retains partial fractions and blanks when dimensions or family counts shrink and grow; only visible cells are analysed. Explicit presets/reset replace inputs. Edits invalidate results and both predictions; learner reflection is retained during changes. A failed analysis focuses and describes the invalid field without replacing its text. Hiding analysis restores focus to the live Reveal button. The exact table has a named keyboard-scroll region, and details use native disclosure semantics. Native controls have a minimum 44px target.

The component's state is visit-local. Its model and handlers call no API, browser storage, cookies, grading, progress, mastery or time functions. Static canonical curriculum links describe topic context and explicitly retain the authored-lesson versus outline distinction. Route selection uses a pure public preset mapper and ignores arrays or unknown topic strings. Directory metadata does not import the arithmetic model. Both previous linear-algebra lab URLs and all other existing lab URLs remain present.

## Verification

All 72 new cases pass: 38 model cases, twenty UI/hydration cases and fourteen route/discovery cases. Independent model oracles check:

- All 729 two-dimensional integer systems over entries −1, 0, 1, using determinants and line collinearity.
- All 512 three-dimensional binary two-generator/target cases, using cross products and scalar triple products.
- All 64 pairs of coordinate subspaces in three dimensions, using ordinary set intersection and union.
- Thirty-two four-dimensional invertible systems using independent determinant expansion and Cramer's rule.
- Original basis reconstruction, complete relation directions, left-null annihilation, membership/separation values, intersection witnesses, sum decompositions and every displayed full augmented row operation.

All seven presets undergo actual server rendering, hydration and post-hydration reveal/edit/error interactions with no recoverable or console error. Tests verify retained hidden raw cells, incorrect predictions, exact fractions, empty/zero families, original-generator bases, intersection witnesses, focus, labelled controls and absence of network/storage/cookie writes. A valid-input arithmetic-overflow case is refused without mutating its raw fractions.

The broader related run passes 190 cases across eight suites, including the existing row-reduction, relations and foundation linear-algebra routes. Full TypeScript, scoped zero-warning ESLint, Prettier and `git diff --check` pass. An initial test helper used Playwright's `exact` option with Testing Library; removing that unsupported test option fixed typechecking. ESLint's const declarations and one formatting issue were corrected. No feature failure remains.

No full-frontend, production-build, browser or remote result is claimed in this isolated authoring worktree. Root will update cumulative directory/subject counts and the older exact two-linear-lab discovery expectation after merging the additional labs, then run integration gates. No existing count test is weakened here.
