## Summary
- Select, context menu, hover card, autocomplete popup and alert dialog use the same glass surface and open/close motion as the dropdown menu, popover, dialog and sheet. Their items match dropdown menu items, and destructive context menu items show in the destructive color again.
- Transitions and animations in screens and shared components use the `--lw-duration-*` and `--lw-ease-*` tokens instead of hard-coded values (about 40 places in TSX, CSS and Motion variants).
- The remaining 19 native `<select>` elements use the shared `Select`. The task tag suggestions and the editor's slash menu use the shared popover surface, local overrides of the popover look are removed, and the unused `design-system/select-menu.tsx` is deleted.

## Why
- `SelectContent` and `ContextMenuContent` ended their class lists with `animate-none!`, which cancelled the fade/zoom classes before it, so both popups appeared and disappeared without motion. These popups, the hover card and the alert dialog also used a solid `bg-popover` with tw-animate classes at 100 ms, while `DropdownMenuContent`, `PopoverContent`, `DialogContent` and `SheetContent` use `lw-popover` with `--lw-glass-strong` and the duration tokens. On one screen, a select, a context menu and a dropdown menu looked and moved differently.
- Screens used 100, 150, 200 and 300 ms with mixed easings, so similar interactions moved at different speeds.
- Native selects open the operating system's list, which differs between Windows and macOS, ignores the dark theme and looks unlike every other dropdown in the app.
- `docs/design-system.md` asks for one material for transient surfaces and motion from the `--lw-duration-*` tokens.

## Issue
- N/A

## Scope
- `select.tsx`, `context-menu.tsx`, `hover-card.tsx`: popup classes follow `DropdownMenuContent`/`PopoverContent` (`lw-popover`, `--lw-glass-strong`, border, `--lw-radius-2xl`, `--lw-duration-base` + `--lw-ease-out`, fade and 0.98 scale via starting/ending style). A select aligned with its trigger keeps no transition, as before. Items use `--lw-radius-lg`, the fast color transition and `data-highlighted`. Select scroll arrows use the popup glass.
- `autocomplete.tsx`: the popup wrapper gets the same surface and animates with `has-data-starting-style`/`has-data-ending-style`, because those attributes sit on the inner popup.
- `alert-dialog.tsx`: overlay and panel follow `DialogOverlay`/`DialogContent`. Sizes are unchanged.
- Durations: 100/150 ms → `--lw-duration-fast`, 200 ms → `--lw-duration-base`, 300 ms → `--lw-duration-slow`; easings → `--lw-ease-out` / `--lw-ease-standard`. The sidebar uses the existing `--lw-sidebar-transition-duration`. Motion variants on the welcome heading and task suggestions use the same curve as `--lw-ease-out`.
- Native selects → `Select` in wiki dialogs, page picker, revision compare, graph settings, billing costs, product details, timesheet ledger participants, research database country, media playback rate, browser password form, file storage settings, hub download filter, delete view dialog (with `SelectGroup`/`SelectLabel`) and the usage request form. Labels and ids move to the trigger; values and handlers are unchanged.
- `tests/fixtures/timesheet-ledger.tsx` picks the participant through the shared `Select` instead of setting a native select's value.

## Out of scope
- The command palette and the transparent overlay window context menu, which have their own material.
- The linear countdown in the chat error card, decorative long sweeps (700 ms, 1000 ms) and spring-based animations: their timing is part of the effect.

## Testing
### Ran
- `pnpm typecheck`
- `pnpm --filter legalwork-server typecheck`
- `git diff --check`

### Result
- pass: both typechecks exited 0 with no errors; `git diff --check` clean.
- if fail, exact files/errors: none

## CI status
- pass: pending
- code-related failures: none known
- external/env/auth blockers: none known

## Manual verification
1. Open a select, right-click a chat in the sidebar and hover a project: each popup fades and scales in on the glass surface, like the "more" dropdown menu.
2. Open any confirmation: it and its backdrop match other dialogs.
3. Settings > File storage, wiki dialogs and back office time entries: the former native selects open the shared dropdown and save as before.
4. Open and close the sidebar, expand a tool call and a reasoning block, hover buttons: all move at the token speeds.
5. Type `/` in a markdown file and add a tag to a task: both menus match other popovers.
6. Turn on reduced motion in the OS: these surfaces appear without motion.

## Evidence
Before/after screenshots from a local component page with sample text only (light theme).

**Select, before / after**

![Select, before / after](https://raw.githubusercontent.com/zaenzhang/legalwork/pr-assets/ui-popups-motion/1-select.png)

**Context menu, before / after (Delete is red again)**

![Context menu, before / after (Delete is red again)](https://raw.githubusercontent.com/zaenzhang/legalwork/pr-assets/ui-popups-motion/2-context-menu.png)

**Hover card, before / after**

![Hover card, before / after](https://raw.githubusercontent.com/zaenzhang/legalwork/pr-assets/ui-popups-motion/3-hover-card.png)

**Alert dialog, before / after**

![Alert dialog, before / after](https://raw.githubusercontent.com/zaenzhang/legalwork/pr-assets/ui-popups-motion/4-alert-dialog.png)

**Select ~30 ms and ~90 ms after opening: before it is fully shown at once, after it fades and scales in**

![Select ~30 ms and ~90 ms after opening: before it is fully shown at once, after it fades and scales in](https://raw.githubusercontent.com/zaenzhang/legalwork/pr-assets/ui-popups-motion/5-select-motion.png)

**Context menu ~30 ms and ~90 ms after opening**

![Context menu ~30 ms and ~90 ms after opening](https://raw.githubusercontent.com/zaenzhang/legalwork/pr-assets/ui-popups-motion/6-context-menu-motion.png)

**File storage encryption field: native select before (left), shared Select open after (right)**

![File storage encryption field: native select before (left), shared Select open after (right)](https://raw.githubusercontent.com/zaenzhang/legalwork/pr-assets/ui-popups-motion/7-native-select.png)

**Dropdown menu, unchanged, the reference look**

![Dropdown menu, unchanged, the reference look](https://raw.githubusercontent.com/zaenzhang/legalwork/pr-assets/ui-popups-motion/0-dropdown-menu-reference.png)

## Risk
- Low to medium. Class and token changes in shared primitives and screens plus 19 element swaps; values, handlers and labels are kept, and the swaps use the same `Select` API as the rest of the app.

## Rollback
- Revert this commit.

## Contribution rights
- Read [CONTRIBUTING.md](../CONTRIBUTING.md) and the DCO, then sign off your own commits with `git commit -s`.
- List any third-party code, its source and licence here: none.
