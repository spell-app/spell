/**
 * The environment every node test project runs in, so the git repos and commits tests make are never SIGNED.
 * - Vitest's `test.env`:  every repo's node projects spread it in (the kit's `vitest.config.ts`, each big folder's).
 *   - The worker's `process.env` gets it, so every `git` a test or the code under test runs inherits it.
 * - Why:  a person's own git settings may sign every commit (`commit.gpgsign`), through a password manager.
 *   A throwaway test commit then asks it, and fails when it says no:  14 epic test files once failed so.
 * - Git's own way to add settings by the environment (`GIT_CONFIG_COUNT`, `GIT_CONFIG_KEY_<n>`, `GIT_CONFIG_VALUE_<n>`):
 *   above the person's settings, below a command's own `-c`.
 * - `commit.gpgsign` is key 0 ON PURPOSE:  a test that sets its own `GIT_CONFIG_COUNT: "1"` with that same key 0
 *   keeps it.
 * - NEVER for real commits:  only test runs read this.
 */
export const UNSIGNED_GIT = {
  GIT_CONFIG_COUNT: "2",
  GIT_CONFIG_KEY_0: "commit.gpgsign",
  GIT_CONFIG_VALUE_0: "false",
  GIT_CONFIG_KEY_1: "tag.gpgsign",
  GIT_CONFIG_VALUE_1: "false"
} as const
