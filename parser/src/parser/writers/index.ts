/**
 * Barrel for `writers/` -- what turns a spell tree (`P.ASTNode`s) into a target's code, or another view of it.
 * - `Writer` is the base:  one method per kind of node.
 *   - `ProgramWriter`:  what every writer of a program shares, whatever its language
 *   - `JSWriter` writes javascript;  `TSWriter`, on it, TypeScript, and `LibraryWriter`, on that, a library
 *     - and `ReactWriter`, on `TSWriter` too:  a project as React, in an app's own files (epic `back2react`)
 *     - NOT here:  import those three by their files (`spell/parser/parser/writers/TSWriter`), as the `ts/solid` and
 *       `ts/lib` targets load them on first use (`SP.loadTarget()`, epic `solid-2-final` P19).
 *       Through this barrel, every bundle that parses would carry them:  the editor's language worker, 8 KB brotli.
 *   - Python's writers are `spell/parser/py`'s (`PY.PyWriter`, on `ProgramWriter`)
 *   - `TreeWriter`:  boxes for a diagram
 * - `jsText` stays a namespace (`P.jsText.InParens`):
 *   its generic names (`Block`, `SPACE` ...) would collide flattened.
 * - `jsShapes`, the shapes every program writer reads (`P.jsShapes.unwrapped()`):
 *   a namespace too, for `spell/parser/py`'s.
 */

export * from "./writers.types"
export * from "./Writer"
export * from "./SourceMarks"
export * from "./SourceMapLines"
export * from "./ProgramWriter"
export * from "./JSWriter"
export * from "./WriterProject"
export * from "./DebugSteps"
export * from "./ReadGathering"
export * from "./Naming"
export * from "./TreeWriter"
export * as jsText from "./jsText"
export * as jsShapes from "./jsShapes"
