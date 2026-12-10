import { core, App, View, Place, prop, drawn } from "@spell/core"
import { E, SpellElement } from "@spell/elements"

export class Recipe extends View {
  static elementTag = core.defineElement(this, "test-project")

  // - its "title" is text
  @prop({ type: "text", declaredAt: { path: "/RecipeBox.spell", start: 218, end: 237 } })
  accessor title!: string

  // - its "servings" is a number
  @prop({ type: "number", declaredAt: { path: "/RecipeBox.spell", start: 241, end: 267 } })
  accessor servings!: number

  @drawn draw() {
    return (
      <ui-form class="recipe" prop:value={this}>
        <ui-input name="title" aria-label="Recipe" />
        <ui-text class="servings">serves {this.servings}</ui-text>
        <ui-button class="remove" onClick={core.pressed(this, () => this.remove())} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
          Remove
        </ui-button>
      </ui-form>
    )
  }

  remove() {
    core.removeSaved(this)
  }

  static savedIn = {
    place: "@spell/test/recipe-box#family_cookbook",
    collection: "recipes",
    times: ["created", "modified"]
  }

  // - it is saved in the family cookbook
  @prop({ type: "date", declaredAt: { path: "/RecipeBox.spell", start: 180, end: 214 } })
  accessor created!: any /* spell: type unknown */

  // - it is saved in the family cookbook
  @prop({ type: "date", declaredAt: { path: "/RecipeBox.spell", start: 180, end: 214 } })
  accessor modified!: any /* spell: type unknown */
}

/**
 * `<test-project-recipe>`:  a recipe, drawn in its own element, e.g. by `draw the recipe`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its recipe's properties;  its methods call its recipe's.
 * - What every view's element does, e.g. drawing its recipe, is `SpellElement`'s.
 */
export class RecipeElement extends SpellElement<Recipe> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-recipe", "recipe", [
    { name: "title", kind: "string", description: "Its title.", property: "title", reflect: false },
    { name: "servings", kind: "number", description: "Its servings." },
    { name: "created", kind: "json", description: "Its created." },
    { name: "modified", kind: "json", description: "Its modified." }
  ])

  remove() {
    return this.currentThing?.remove()
  }
}
core.useElement(Recipe, RecipeElement)

/** The line a different back-end changes:  tests/spell/recipeBox.test.ts changes only this, for each one it runs */
export class FamilyCookbook extends Place {}
export const familyCookbook = core.place(new FamilyCookbook(), { name: "@spell/test/recipe-box#family_cookbook", kind: "in memory database" })

core.describeAction(Recipe, "remove", { title: "Remove It", undoneAs: "Remove Recipe" })

export class RecipeBox extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

  // - its "search" is text
  @prop({ type: "text" })
  accessor search!: string

  // - its "draft" is text
  @prop({ type: "text" })
  accessor draft!: string

  static { this.declareProp("matches", { declaredAt: { path: "/RecipeBox.spell", start: 662, end: 763 }, readsFrom: ["@spell/test/recipe-box#family_cookbook"] }) }
  get matches() { return core.waitedValue(this, "matches", () => core.waitedSteps(this, function* () {
    return core.sortedBy(core.filter((yield* core.waitFor(core.savedThings(Recipe, {}, "looks through"))), (recipe: Recipe) => core.includes(recipe.title, this.search)), (item: Recipe) => item.title)
  }), () => [this.search]) }

  addTheDraft() {
    if (this.draft === "") return
    core.saveThing(new (core.classToMake(Recipe))({ title: this.draft, servings: 2 }))
    this.draft = ""
  }

  @drawn draw() {
    return [
      <ui-form class="box" prop:value={this}>
        <ui-input class="search" name="search" aria-label="Search" />
        <ui-input class="draft" name="draft" aria-label="New recipe" />
        <ui-button class="add" onClick={core.pressed(this, () => this.addTheDraft())} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
          Add
        </ui-button>
      </ui-form>,
      core.drawRead(() => this.matches, (recipe: Recipe) => core.drawThing(recipe), {
        waiting: () => <ui-loader class="waiting" />,
        none: () => <ui-text class="none">No recipes yet. Add the first one.</ui-text>,
        failed: () => <ui-message class="failed" color="red">
          Can't reach the cookbook right now.
          <ui-button class="again" onClick={core.pressed(this, () => core.reloadSaved())} style="cursor:var(--ui-control-cursor,pointer);user-select:none">
            Try again
          </ui-button>
        </ui-message>
      })
    ]
  }
}

/**
 * `<test-project-app>`:  a recipe box, drawn in its own element, e.g. by `draw the recipe box`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its recipe box's properties;  its methods call its recipe box's.
 * - What every view's element does, e.g. drawing its recipe box, is `SpellElement`'s.
 */
export class RecipeBoxElement extends SpellElement<RecipeBox> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-app", "recipe box", [
    { name: "search", kind: "string", description: "Its search." },
    { name: "draft", kind: "string", description: "Its draft." }
  ])

  addTheDraft() {
    return this.currentThing?.addTheDraft()
  }
}
core.useElement(RecipeBox, RecipeBoxElement)
export const recipeBox = new RecipeBox()
core.describeAction(RecipeBox, "addTheDraft", { title: "Add the Draft", undoneAs: "Add the Draft" })

if (!core.isCarryingOver) recipeBox.start()

// each view type's tag, for the JSX
declare module "@solidjs/web/types/jsx.js" {
  namespace JSX {
    interface IntrinsicElements {
      /** `RecipeElement` */
      "test-project-recipe": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
      /** `RecipeBoxElement` */
      "test-project-app": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
    }
  }
}
