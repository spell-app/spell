import { proto } from "spell/util"
import { P } from "spell/parser/parser"
import { isInDrawing, noteLoopItem } from "spell/parser/spell/rules/places/places.shared"
import { Priority } from "spell/parser/spell/rules/rules.types"
import { KindName } from "spell/parser/spell/rules/types"
// Through the folder:  read only when parsing
import { EveryThingWhere } from "spell/parser/spell/rules/classes"
// Import directly to avoid circular import
import { SpellStatement } from "spell/parser/spell/rules/Statement"
import {
  isAcross,
  itemsAcrossAST,
  itemsAcrossDatatype,
  itemsAcrossOf,
  type ItemsAcross,
  type MethodBody,
  type ItemVariableData
} from "./lists.shared"
import { type EachItemWhere } from "./EachItemWhere"
import { ListFilter } from "./ListFilter"
import { ListItemsIn } from "./ListItemsIn"

/**
 * `list_iteration` rule:  generic `for each` list iteration:
 * e.g. `for each card in deck:`, `for item, index in my-list:`.
 * - Optional `{position}` (`for item, index in ...`) adds a numeric index arg alongside `{item}`.
 * - Both a `statement` and an `expression`:  usable inline or as a block.
 * - Body runs as nested block or inline statement;  `{item}`'s value is also aliased from `it`.
 * - Of a list of lists, its item's word naming THEIR items:  every list's items, in the lists' order
 *   (epic `language` I152) -- `for each card in the columns` => `core.map(core.mergeLists(core.everyThing(Column)), ...)`;
 *   `for each pile in the columns` is each column.
 * - The item may be named for a value kind of several words (`kind_name`, epic `spanish` P22):
 *   `for each card rank in card ranks`, then `card rank` in the body -- see `itemName()`.
 * - Builds `core.map(list, (item, position?) => { ... })`,
 *   one by one if its body waits, which the writers work out -- see `WriterProject.findWaiting()`.
 * - A read of saved things goes round a copy, outside a drawing (epic `data` I64):
 *   `core.map(core.duplicateList(<the read>), ...)`.
 *   The read's own list follows its place, so `remove one from the favourites` in the body would skip the next one.
 * - How javascript writes it (`JSWriter`):
 *   - as the list's own method, where it knows the value is a list
 *   - as a `for...of` loop, when its body waits
 * TODO: can work for object enumeration as well (maybe with 'of'?)
 * TODO: return values e.g. array.map() ???
 */
export class ListIteration extends SpellStatement<"item|position?|list|body?"> {
  /** A loop:  a markup line in its body draws, in a drawing -- see `SpellStatement.loops`. */
  @proto static loops = true
  @proto static alias = ["statement", "expression"]

  /**
   * Not over `the columns where ...` (`every_thing_where`) when the item's word names the columns' items, `card`:
   * that condition is each card's, `list_iteration_where`'s (epic `language` I153);  it tested each column.
   */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match || this instanceof ListIterationWhere) return match
    const { list } = match.groups
    if (list?.is(EveryThingWhere) && isAcross(itemsAcrossOf(scope, this.itemOf(match), list))) return undefined
    return match
  }

  /**
   * Nested scope for body -- `{item}` (and optional numeric `{position}`) vars, `it` aliased to `{item}`.
   * - `{item}` and `it` are what the list holds, e.g. `Card` for `for each card in the deck`.
   * - Looked up now, while parsing:  a body parses in this scope.
   */
  getNestedScopeForMatch(match: P.MatchFor<this>): P.MethodScope {
    const { position, list } = match.groups
    const item = this.itemOf(match)
    // of a list of lists, the item's word naming THEIR items:  each list's items in turn (epic `language` I152)
    const across = itemsAcrossOf(match.scope, item, list)
    ;(match.data as LoopData).across = across
    const datatype = match.scope.getItemType(itemsAcrossDatatype(across) ?? list.datatype)
    const name = ListIteration.itemName(item)
    const variable = new P.ScopeVariable({ name, datatype, declaredBy: item })
    // for `getAST()`, which can't look it up
    ;(match.data as ItemVariableData).itemVariable = variable
    ;(match.data as LoopData).inDrawing = isInDrawing(match.scope)
    // for `DrawnLines`:  a saved type's loop draws as a read
    const itemType = typeof datatype === "string" ? match.scope.getType(datatype) : undefined
    if (itemType) {
      ;(match.data as { itemType?: P.TypeScope }).itemType = itemType
      noteLoopItem(match.scope, itemType)
    }
    const args: P.ScopeVariable[] = [variable]
    if (position) args.push(new P.ScopeVariable({ name: position.value, datatype: "number", declaredBy: position }))
    return new P.MethodScope({
      parentScope: match.scope,
      args,
      mapItTo: name,
      itDatatype: datatype,
      declaredBy: match
    })
  }
  /**
   * Build `map` call over `{list}`:  written one by one if its body waits, which only the whole project can say.
   */
  getAST(match: P.MatchFor<this>): P.ASTExpression {
    const { list, position } = match.groups
    const item = this.itemOf(match)
    const { itemVariable: variable } = match.data as ItemVariableData
    const args = [new P.ASTVariableExpression(item, { name: ListIteration.itemName(item), variable })]
    if (position) args.push(new P.ASTVariableExpression(position, { datatype: "number" }))
    const method = new P.ASTMethodDefinition(match, {
      inline: true,
      args,
      body: P.matchAST<MethodBody>(this.getBody(match))
    })

    return new P.ASTCoreMethodInvocation(match, {
      methodName: "map", // TODO...
      args: [loopedList(match, itemsAcrossAST(match, list, (match.data as LoopData).across)), method]
    })
  }

  /** The item's word as the loop says it:  `card` in `for each card in the deck`. */
  protected itemOf(match: P.MatchFor<this>): P.Match {
    return match.groups.item
  }

  /** The item's variable:  its word, `card`, or a kind's words joined, `card_rank` for `card rank` (`kind_name`). */
  static itemName(item: P.Match): string {
    return item.is(KindName) ? KindName.variableName(item) : `${item.value}`
  }
}

/**
 * `list_iteration_where` rule:  a loop over the items which meet a condition (epic `language` T133), e.g.
 * `for each card in the deck which is not in the stock`, `for each card in the deck where it is face up`.
 * - Its list, its item and the condition are one `each_item_where`:  the list filtered, as `list_filter` does.
 * - `core.map(core.filter(deck, (card) => !core.includes(stock, card)), (card) => ...)`
 * - Anything else as `ListIteration`.
 * - Of a list of lists, its item word naming their items, the condition is each item's:
 *   `for each card in the columns where it is face up` (`list_filter`'s `across`, epic `language` I153);
 *   the plain loop over `the columns where ...` (`every_thing_where`) steps aside for it:  see `ListIteration.parse()`.
 */
export class ListIterationWhere extends ListIteration {
  /** The item, as the condition names it too:  `card` in `card in the deck which ...`. */
  protected itemOf(match: P.MatchFor<this>): P.Match {
    return (match.groups.list as P.MatchFor<EachItemWhere>).groups.arg
  }
}

/**
 * `for films`, `for every film where ...`, `for its films`:  a loop with its item named for what's in the list -- `film`.
 * - Named for the list's type when it's known, else for its own word, made singular.
 * - With neither (`for the found`, of a type nobody knows):  it has only `it`.
 * - Anything else as `ListIteration`.
 */
export class ListIterationNamedForList extends SpellStatement<"list|body?"> {
  @proto static loops = true
  @proto static alias = ["statement", "expression"]
  /** Over a method of the same words:  Spanish's `para sus cartas` might be `to`, in `para dibujar eso`. */
  @proto static priority = Priority.declaration

  /**
   * Only what reads as a list:  one plural word, or words after a word that starts a list, `its films`.
   * - So Spanish's `para mover cartas :` is still a method.
   * - With no body (a page's `<for its types />`, each item drawing itself):  its item is named here,
   *   as no body asks for its scope (epic `data` P24).
   */
  parse(scope: P.Scope, tokens: P.Token[]): P.Match | undefined {
    const match = super.parse(scope, tokens) as P.MatchFor<this> | undefined
    if (!match) return undefined
    const { list } = match.groups
    const words = list.inputText.trim()
    // what's left on the line belongs to a rule that names its item:  `for stars from 1 to 240`
    const last = tokens.at(-1)
    if (last && (match.end ?? 0) < last.start) return undefined
    const isList = /\s/.test(words) ? STARTS_A_LIST.test(words) : words !== P.singularize(words)
    if (!isList) return undefined
    // `for every card in the deck`, its item singular:  `list_iteration`'s loop, its item named (epic `data-explorer` P10)
    if (ListIterationNamedForList.namesOneItem(list)) return undefined
    if (!this.getBody(match)) this.getNestedScopeForMatch(match)
    return match
  }

  getNestedScopeForMatch(match: P.MatchFor<this>): P.MethodScope {
    const { list } = match.groups
    const datatype = match.scope.getItemType(list.datatype)
    const name = ListIterationNamedForList.itemName(match, datatype)
    const variable = new P.ScopeVariable({ name, datatype, declaredBy: list })
    ;(match.data as ItemVariableData).itemVariable = variable
    ;(match.data as LoopData).inDrawing = isInDrawing(match.scope)
    const itemType = typeof datatype === "string" ? match.scope.getType(datatype) : undefined
    if (itemType) {
      ;(match.data as { itemType?: P.TypeScope }).itemType = itemType
      noteLoopItem(match.scope, itemType)
    }
    return new P.MethodScope({
      parentScope: match.scope,
      args: [variable],
      mapItTo: name,
      itDatatype: datatype,
      declaredBy: match
    })
  }

  getAST(match: P.MatchFor<this>): P.ASTExpression {
    const { list } = match.groups
    const { itemVariable: variable } = match.data as ItemVariableData
    const method = new P.ASTMethodDefinition(match, {
      inline: true,
      args: [new P.ASTVariableExpression(list, { name: variable!.name, variable })],
      body: P.matchAST<MethodBody>(this.getBody(match))
    })
    return new P.ASTCoreMethodInvocation(match, {
      methodName: "map",
      args: [loopedList(match, P.matchAST(list)), method]
    })
  }

  /** Is `list` a list's items named by one, `every card in the deck` (`list_items_in`, `list_filter`)? */
  private static namesOneItem(list: P.Match): boolean {
    if (!list.is(ListItemsIn) && !list.is(ListFilter)) return false
    const word = `${(list.groups as { arg?: P.Match }).arg?.value ?? ""}`
    return word !== "" && P.singularize(word) === word && P.pluralize(word) !== word
  }

  /** What the item's called -- see the class.  The list's last word is its noun:  `its films`, `las películas`. */
  private static itemName(match: P.Match, datatype: unknown): string {
    // a type of several words:  the list's noun, `type` for `its types`, reads better than `pokemontype`
    const isOneWord = typeof datatype === "string" && !/\p{Ll}\p{Lu}/u.test(datatype)
    if (isOneWord && match.scope.getType(datatype)) return P.instanceCase(datatype)
    const { list } = (match as P.MatchFor<ListIterationNamedForList>).groups
    const noun = list.inputText.trim().split(/\s+/).at(-1) ?? ""
    return /^[\p{L}_-]+$/u.test(noun) && noun !== P.singularize(noun) ? P.singularize(noun) : ITEM_WITH_NO_NAME
  }
}

/** Words that start a list, in each language. */
const STARTS_A_LIST = /^(its|every|each|all|the|my|their|these|those|sus?|cada|tod[oa]s?|l[oa]s|mis|est[oa]s)\s/i

/** The variable of a list with nothing to name its item for:  it's read as `it`. */
const ITEM_WITH_NO_NAME = "item"

/** What a loop notes while parsing, for `getAST()`. */
type LoopData = ItemVariableData & {
  /** It's in a drawing's lines:  a drawn read follows its place, as it should. */
  inDrawing?: boolean
  /** What its lists hold, when its item's word may name their items -- see `itemsAcrossOf()` */
  across?: ItemsAcross
}

/**
 * `list`, a loop's, as it goes round:  a copy, for a read of saved things outside a drawing (epic `data` I64).
 * - The read's own list follows its place:  each thing the body removes from the place shifts it under the loop,
 *   so every other one was skipped.
 * - Not a read already filtered here (`core.filter()`):  that's a list of its own.
 * - Not in a drawing:  a drawn list SHOULD follow its place, and `DrawnLines` reads the read as it is.
 */
export function loopedList(match: P.Match, list: P.ASTExpression): P.ASTExpression {
  const isSavedRead = list instanceof P.ASTCoreMethodInvocation && list.methodName === "savedThings"
  if (!isSavedRead || (match.data as LoopData).inDrawing) return list
  return new P.ASTCoreMethodInvocation(match, { methodName: "duplicateList", args: [list] })
}
