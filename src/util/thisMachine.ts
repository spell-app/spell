/**
 * Is a host this machine's?  The ONE check (it was four, each its own way):  the ingest's `readerOriginFor()`, the
 * AT Protocol sign-in on the page (`AtProtoSignIn`) and on the server (`AtProtoIdentity`), and spell-epic's side bar
 * (`isLoopback()`).
 * - GENERIC, imports nothing, and taken by file (`spell/util/thisMachine`), in no barrel:  no page pays for it.
 * - It reads a host name only, as `new URL(...).hostname` gives it:  lower case, an IPv6 one in brackets (`[::1]`).
 *   Which protocol, port or path an address may have is the caller's.
 */

/** Every name for this machine:  `127.0.0.1` (any `127.x`), `localhost`, `<name>.localhost`, `[::1]`. */
const THIS_MACHINE = /^(?:127(?:\.\d{1,3}){3}|(?:.+\.)?localhost|\[::1\])$/

/** Only the three loopback names themselves:  `127.0.0.1`, `localhost`, `[::1]`. */
const LOOPBACK_NAME = /^(?:127\.0\.0\.1|localhost|\[::1\])$/

/**
 * Whether `host` is this machine.
 * - any name for it, by default:  browsers and node resolve every `*.localhost` here, and all of `127.x`
 * - `exact`:  only `127.0.0.1`, `localhost` or `[::1]`, as the AT Protocol's development client takes:  a host
 *   allows it no other
 */
export function isThisMachine(host: string, { exact = false }: { exact?: boolean } = {}): boolean {
  return (exact ? LOOPBACK_NAME : THIS_MACHINE).test(host)
}
