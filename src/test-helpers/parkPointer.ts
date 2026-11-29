import { afterAll, afterEach } from "vite-plus/test"
import { commands } from "vite-plus/test/browser"

/**
 * A Vitest `setupFiles` entry for a browser project:  the mouse is moved off the page after every test, and after
 * every file, so a test never starts with the pointer resting over what it draws.
 * - A pointer left where a test's last click or hover put it hovers whatever the next test draws there,
 *   as soon as the page lays out again, though that test never moved the mouse:
 *   the next test in the file, or the first of the next file on the same page.
 *   - Why, and how it's measured:  the kit's `browserMode()`, its `parkPointer()` command.
 * - Spell UI's setup file loads it, so every project that starts with Spell UI's core has it:  Spell UI's own, the
 *   epics', the app's (`spell/ui/test-helpers/setup.ts`);  the kit's `element` project lists it itself.
 * - Not before each test:  a file's `beforeAll` may draw, and a pointer resting over that would hover it.
 * - SIDE EFFECT:  registers an `afterEach` and an `afterAll` in every test file.
 * - The command needs the kit's `browserMode()` in the project's `browser` block:  every browser project has it.
 */
afterEach(parkPointer)
afterAll(parkPointer)

/** The command `browserMode()` adds;  typed here, since an augmentation reaches only one copy of Vitest's types. */
interface ParkingCommands {
  parkPointer(): Promise<void>
}

/** Move the mouse off the page. */
function parkPointer(): Promise<void> {
  return (commands as unknown as ParkingCommands).parkPointer()
}
