import { defineOutputProfile } from "./OutputProfile"

/**
 * An example project's output profile:  a made-up help-desk app, `acme-desk`, laid out in feature folders,
 * with an RTK Query API object and shadcn-style components.
 * - What the React writer's tests export against, and what a real app's profile looks like.
 * - A real app's profile lives in that app's folder, never in Spell.
 */
export const SAMPLE_OUTPUT_PROFILE = defineOutputProfile({
  app: {
    src: "acme-desk/src",
    aliases: { "@/": "" },
    page: { file: "features/{feature}/pages/{Page}.tsx", export: "default function" },
    component: { file: "features/{feature}/components/{View}.tsx" },
    api: {
      file: "features/{feature}/api.ts",
      types: "features/{feature}/types.ts",
      lib: "features/{feature}/lib/{name}.ts"
    },
    test: {
      file: "features/{feature}/pages/{Page}.verify.test.tsx",
      environment: "jsdom",
      mockHooksFrom: "feature api"
    },
    format: { quotes: "double", semicolons: true, width: 120 }
  },
  data: {
    adapter: "rtk-query",
    api: { object: "deskApi", from: "@/services/api", tagTypes: ["Ticket"] },
    places: {
      "@acme/tickets#helpdesk": { base: "/helpdesk" },
      // Spell's own example place (`PublicServers/JSONPlaceholder.api.spell`), forwarded by the app's server
      "@spell/examples/PublicServers#jsonplaceholder": { base: "/jsonplaceholder" }
    },
    pauseHiddenPolling: true
  },
  shell: {
    routes: { file: "app/routes.ts", object: "ROUTES" },
    router: { file: "app/Router.tsx" },
    nav: { file: "components/Layout/navSections.ts" },
    breadcrumbs: { file: "components/Layout/breadcrumb.ts" }
  },
  views: {
    "page head": {
      component: "PageHeader",
      from: "@/shared/components",
      props: { heading: "title", about: "description" },
      slots: { actions: "actions" }
    }
  },
  ui: {
    button: {
      component: "Button",
      from: "@/components/ui/button",
      props: { color: "variant", appearance: "variant" },
      values: {
        color: { primary: "default", red: "destructive" },
        appearance: { transparent: "ghost", basic: "outline" },
        size: { mini: "icon", small: "sm", large: "lg" }
      }
    },
    input: {
      component: "Input",
      from: "@/components/ui/input",
      bind: { value: "value", onChange: "onChange", parameter: "event", read: "event.target.value" },
      children: "after"
    },
    checkbox: {
      component: "Checkbox",
      from: "@/components/ui/checkbox",
      bind: { value: "checked", onChange: "onCheckedChange", parameter: "checked", read: "checked === true" },
      label: "wrap"
    },
    loader: { component: "LoadingText", from: "@/shared/components", props: { children: "message" } },
    table: {
      component: "DataTable",
      from: "@/shared/components",
      table: {
        columns: "columns",
        rows: "rows",
        rowId: "getRowId",
        loading: "loading",
        error: "error",
        empty: "empty",
        label: "ariaLabel"
      }
    },
    tree: { element: "ui-tree", wrapper: "@/components/spell-ui/UiTree" },
    // widgets of several parts (`holds`):  a tab bar, a dialog, a click popover, a select
    tabs: {
      component: "Tabs",
      from: "@/components/ui/tabs",
      bind: { value: "value", onChange: "onValueChange", parameter: "value", read: "value" },
      holds: [
        {
          component: "TabsList",
          props: { "aria-label": "aria-label" },
          holds: [
            {
              component: "TabsTrigger",
              each: "tab",
              props: { value: "value" },
              holds: ["attribute icon", "attribute label"]
            }
          ]
        }
      ]
    },
    modal: {
      component: "Dialog",
      from: "@/components/ui/dialog",
      props: { visible: "open" },
      events: { "ui-closed": { prop: "onOpenChange", parameter: "open", when: "!open" } },
      holds: [
        {
          component: "DialogContent",
          props: { class: "className" },
          holds: [
            {
              component: "DialogHeader",
              holds: [
                { component: "DialogTitle", holds: ["attribute heading", "child header"] },
                { component: "DialogDescription", holds: ["child description"] }
              ]
            },
            "child content",
            "rest",
            { component: "DialogFooter", holds: ["child actions"] }
          ]
        }
      ]
    },
    "popup[open-on=click]": {
      component: "Popover",
      from: "@/components/ui/popover",
      holds: [
        { component: "PopoverTrigger", with: ["asChild"], holds: ["before"] },
        {
          component: "PopoverContent",
          props: { position: "align" },
          values: { position: { "bottom left": "start", "bottom right": "end" } },
          holds: ["rest"]
        }
      ]
    },
    dropdown: {
      component: "Select",
      from: "@/components/ui/select",
      bind: { value: "value", onChange: "onValueChange", parameter: "value", read: "value" },
      holds: [
        {
          component: "SelectTrigger",
          props: { "aria-label": "aria-label" },
          holds: [{ component: "SelectValue", props: { placeholder: "placeholder" } }]
        },
        {
          component: "SelectContent",
          holds: [
            {
              component: "SelectItem",
              each: "item",
              emptyAs: "placeholder",
              props: { value: "value", disabled: "disabled" }, holds: ["rest"] }
          ]
        }
      ]
    },
    // an error message, its words and its button as the alert's props (`childProps`);  other messages aren't alerts
    "message[state=error]": {
      component: "Alert",
      from: "@/components/ui/alert",
      props: { heading: "title" },
      childProps: { text: "description", button: "action" }
    }
  },
  icons: { close: "X", search: "Search", inbox: "Inbox", "check circle": "CircleCheck" },
  layout: {
    spacing: { none: "gap-0", xs: "gap-1", sm: "gap-2", md: "gap-4", lg: "gap-6", xl: "gap-8" },
    text: {
      grey: "text-muted-foreground",
      red: "text-destructive",
      small: "text-xs",
      big: "text-lg",
      bold: "font-semibold"
    },
    headers: {
      large: { tag: "h1", className: "text-2xl font-semibold tracking-tight" },
      medium: { tag: "h2", className: "text-lg font-semibold" },
      small: { tag: "h3", className: "text-base font-medium" }
    },
    link: "text-primary underline-offset-4 hover:underline",
    container: "mx-auto w-full max-w-5xl px-4",
    failed: "text-sm text-destructive",
    label: "flex items-center gap-2 text-sm",
    row: "flex gap-2",
    // a design's own styles the app has classes for:  a long subject cut short in its row
    styles: {
      "min-width: 0": "min-w-0",
      "max-width: 100%": "max-w-full",
      "white-space: nowrap": "whitespace-nowrap",
      "overflow: hidden": "overflow-hidden",
      "text-overflow: ellipsis": "text-ellipsis",
      "flex: 1": "flex-1"
    }
  },
  helpers: {
    "as a date and time": { use: "formatDate", from: "@/lib/utils" }
  }
})
