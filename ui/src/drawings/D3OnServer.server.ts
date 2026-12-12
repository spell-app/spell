import { textHash } from "spell/util/hash"
import { D3Engine } from "spell/ui/components/ui-chart/D3Engine"

/****************
 * ### `D3OnServer`
 * d3's SERVER HALF (epic `ui-chart` P6):  a `<ui-chart engine="d3" draw="./bars.js" render="server">` drawn ahead in
 * the page server's own process, by the SAME engine the page uses (`D3Engine`), as `ChartsOnServer`'s engine `d3`.
 * - Its module is read through the page server itself (`ChartsOnServer`'s reader):  only a JavaScript file the page
 *   server serves is ever run (`ServerCharts.isRunnable()`), never one from elsewhere on the web.
 * - Run from its text, as a `data:` module:  so it imports nothing of its own (d3 is handed to it), and the server
 *   runs what the page would.
 * - Each text is imported ONCE (`modules`, by its hash):  node keeps every module it imported, so a changed file is a
 *   new import, the same one never twice.
 * - Draws in the drawer's server-side document (linkedom):  a module that measures text (`getBBox()`) can't, and the
 *   page draws that chart itself, saying why.
 * - Node only.
 ****************/
export class D3OnServer {
  /** d3's engine, its modules read with `read`:  the page server's own read of an address on it. */
  static engineFor(read: (address: string) => Promise<string>): D3Engine {
    return new D3Engine(async (address) => D3OnServer.moduleOf(await read(address)))
  }

  /** The module in `text`, imported once however many charts draw with it. */
  private static moduleOf(text: string): Promise<unknown> {
    const key = textHash(text)
    let module = D3OnServer.modules.get(key)
    if (!module) {
      module = import(/* @vite-ignore */ `data:text/javascript;base64,${Buffer.from(text).toString("base64")}`)
      // a module that doesn't load is read again next time:  it may be fixed by then
      module.catch(() => D3OnServer.modules.delete(key))
      D3OnServer.modules.set(key, module)
    }
    return module
  }

  /** Each module's import, by its text's hash. */
  private static readonly modules = new Map<string, Promise<unknown>>()
}
