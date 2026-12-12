import { defineReactProfile } from "./ReactProfile"

/**
 * An example project's React profile:  a made-up help-desk app, `acme-desk`, laid out in feature folders,
 * with an RTK Query API object and shadcn-style components.
 * - What the React writer's tests export against, and what a real app's profile looks like.
 * - A real app's profile lives in that app's folder, never in Spell.
 * - TODO: P4 finishes it -- the stand-in console's profile, and the parts the writer core doesn't read yet.
 */
export const SAMPLE_REACT_PROFILE = defineReactProfile({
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
    api: { object: "deskApi", from: "@/services/api" },
    places: { "@acme/tickets#helpdesk": { base: "/helpdesk" } },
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
    button: { component: "Button", from: "@/components/ui/button", values: { color: { primary: "default" } } },
    input: { component: "Input", from: "@/components/ui/input" },
    tree: { element: "ui-tree", wrapper: "@/components/spell-ui/UiTree" }
  },
  icons: { close: "X", search: "Search" },
  layout: {
    spacing: { none: "gap-0", xs: "gap-1", sm: "gap-2", md: "gap-4", lg: "gap-6", xl: "gap-8" },
    text: { grey: "text-muted-foreground", small: "text-xs", bold: "font-semibold" },
    headers: {
      large: { tag: "h1", className: "text-2xl font-semibold tracking-tight" },
      medium: { tag: "h2", className: "text-lg font-semibold" }
    }
  },
  helpers: {
    "as a date and time": { use: "formatDate", from: "@/lib/utils" }
  }
})
