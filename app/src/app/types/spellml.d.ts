/**
 * A `.spell` file the editor imports:  its project's compiled javascript, as text (`compiledSpell()`, `vite.shared.ts`);
 * a property editors file's (`SitePage.editor.spell`), its own text.
 */
declare module "*.spell" {
  const compiled: string
  export default compiled
}
