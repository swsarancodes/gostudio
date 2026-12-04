# TypeScript checker artifact

`typescript-5.9.3.js` is the unmodified `lib/typescript.js` of the npm package
`typescript@5.9.3` (the version `apps/native/js/v4` pins); `LICENSE.txt` is its
Apache-2.0 license. `lib.es2022.d.ts` is `lib.es2022.d.ts` and every lib file it
references from the same package, concatenated with their `/// <reference>`
lines removed (the checker runs with `noLib` and this one file).

`host.js` is ours: it runs TypeScript's checker in strict mode over that lib,
a run's `gs` declarations and one agent script, inside V8 (`src/checker.rs`).

- typescript.js SHA-256: `e240e551edce3c2871821be5a51331ce0eb491473446396c57940f769b982167`
