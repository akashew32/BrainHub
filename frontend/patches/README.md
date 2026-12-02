# jsdom MathML computed styles

`jsdom@25.0.1.patch` fixes a test-runtime crash when accessible descriptions traverse real KaTeX MathML. MathML and XML elements do not implement the inline-style interface in jsdom 25, but its style reader iterates that missing interface unconditionally. The patch treats absent inline declarations as empty while retaining stylesheet rules, inherited styles, MathML markup, and the normal accessibility computation.

The upstream project documents the same defect as fixed in [jsdom 30.1.2](https://github.com/jsdom/jsdom/releases/tag/30.1.2). This managed pnpm patch keeps the existing test-runtime version and dependency versions stable. A future jsdom upgrade that includes the upstream fix can remove the patch after verifying the MathML accessibility and learning-flow tests. No product code or accessibility assertions are bypassed.
