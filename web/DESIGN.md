# Fieldwork interface

The application uses a slate reading surface, charcoal navigation and a restrained indigo accent. Track lists, topic prerequisites and editor controls share alignment and spacing so that a learner can move from a roadmap to an exercise without learning a second interface. A larger title introduces the catalog. Compact headings on reading and coding pages leave more space for the material.

## Tokens and components

- `app/tokens.css` defines the light/dark color pairs and the spacing, typography, radii, focus, elevation and motion scales. Use the semantic variables for new UI. Background, panel and inset surface each have their own role. Reserve accent for interactive or selected elements. Success, warning, error and information have separate text and surface colors.
- The light canvas and text use `#f6f7fa` and `#18202e`. The dark pair uses `#161b25` and `#e6eaf2`. The accent changes from deep indigo `#4c46a9` to lavender `#b6afff` for dark surfaces.
- Body text uses a local Inter/system sans stack at 15px with 1.55 line height. Metadata and code use a local IBM Plex Mono/system monospace stack. Text sizes scale from 12px metadata to a responsive 32–48px catalog title. The spacing scale starts at 4px. Controls use 5px corners and ordinary panels use 8px corners. Elevation belongs primarily to overlays.
- `components/ui.tsx` provides native button, icon-button, input and select controls. It also provides cards, badges, headers, progress indicators, feedback, empty states and loading states. Links navigate, buttons perform actions. Keep a visible label or accessible name on every control. Use visible wording and icons alongside status colors. Indicate a pending request through a status region and keep decorative skeleton elements out of the accessibility tree.
- `components/tabs.tsx` provides related reader panels. Arrow keys move between tabs, Home/End move to the ends, and Enter or Space activates the focused tab. This avoids fetching a new editorial merely while exploring the tab list.
- `app/style.css` applies the tokens to route content and shared UI. `app/shell.css` owns the navigation frame. Tailor the content to the page before introducing a new primitive.

## Shell and appearance

The root layout supplies a shared header, navigation, account controls and main landmark. Desktop browse routes use a rail. Mobile routes and the coding workspace use a navigation button and a modal drawer. Inside the exercise, the statement and solution share the available width on desktop and stack on small screens. New destinations should enter primary navigation when their routes actually work.

The Appearance selector offers System, Light and Dark. A first-party preference cookie lets the root layout output the selected theme in the initial HTML. CSS resolves System against the device preference, including live changes. The selector initializes from the same server value. Reading the cookie makes the shell request-dependent. The preference persists across reloads when the browser accepts the cookie. Reduced-motion preferences disable ornamental motion. Monaco uses its existing fixed dark palette. The plain-text editor, reader and surrounding controls follow the selected theme.

## Inspect the components

From `web/`, launch `npm run dev:mock -- guest` and visit `/dev/components` on that development server. Use Appearance to compare colors and controls. Enter a label and choose a status to preview its badge and feedback. The form only reloads the reference page with display parameters. This route uses presentation components and has no authorization or mutation endpoint. Production returns HTTP 404 for this path.

Use the existing catalog, track and workspace routes for inspecting layout with real focus order, long content and actual editor controls. Use the Batch 1 fixture scenarios for saved drafts, grading failures and empty or unavailable data. See [the development guide](DEVELOPMENT.md).
