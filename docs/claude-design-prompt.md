# Prompt for Claude Design: StarTome visual pass

> Attach with this prompt: `src/ui/styles/tokens.css`, `src/ui/styles/base.css`, and screenshots of Tonight, World (with the peek dock open), a session board in Running mode with the table bar, the VTT during combat, and the Compendium with a stat block. Take each screenshot in both skins (Tome and Star) and in dark mode.

---

I'm designing the visual layer of **StarTome**, an offline-first campaign manager for game masters running Pathfinder 2e and Starfinder 2e. We just finished a UX rework, and I'm happy with the **structure and flows**. Please don't redesign the information architecture. What I want from you is the **visual layer**: colour, motion and the feeling that it's all one continuous surface. Right now it works, but it feels static, flat and a bit stitched together.

## The app in one paragraph

A GM uses it for three things: **preparing** a session, **running the table** live, and **looking something up without losing the thread**. The guiding rule of the UX is: *whatever you are doing stays on screen; everything else comes to you.* The audience reads the screen from arm's length while talking to players, often in a dim room, for 3–5 hours at a stretch.

## The shell (fixed, don't change the layout)

- **Rail** (left, ~4.9rem, always visible): Tonight, World, Sessions, Encounters, Party, Statistics, Compendium; Sounds, Import & Backup and Settings at the bottom. A campaign switcher sits top left.
- **Page** (centre): the current place.
- **Peek dock** (right edge, ~min(460px, 38vw)): any link, search result or token opens its entry or stat block here, *over* the page. It stacks as tabs, can be pinned, and Esc closes it.
- **Tray** (bottom edge, 38px): pinned entries, dice and the sound player.
- **Command bar** (Ctrl+K): a palette used for search and navigation. It's the main way to get anywhere.
- **Table bar** (top, 46px, only while a session is *Running*): the capture field, the round and current turn if an encounter is live, and the party strip (HP, conditions).
- **Dialogs**: in-app modals for confirms, recap, finishing a session and resolving an encounter.

## The two skins (keep the concept, refine the execution)

The campaign's game chooses the skin. Each skin has a dark and a light mode, and the user can override the accent colour.

- **Tome** (Pathfinder): ink and paper with brass and oxblood accents, Cinzel for titles, IM Fell English for read-aloud text, 3px radius.
- **Star** (Starfinder): near-black blue with cyan and amber signal colours, Chakra Petch uppercase titles, hairline frames like a ship console, 1px radius.

Both skins share one layout, one set of components and one behaviour. A skin is **only the token file**, so every proposal has to be expressible as CSS custom properties. Ten entry types (session, note, NPC, location, faction, quest, event, random table, rumor, region) each keep one identifying colour across both skins.

The visual direction is **dense and typographic**. It should *not* look like cards on a dashboard. Opening a Starfinder campaign should feel like walking into a different room.

## What I want you to work on

### 1. Colour

Today the surfaces are almost flat: `bg`, `bg-raised`, `bg-sunken` and `bg-hover` sit very close together, and the accent does too many jobs. Please:

- Define a clear **elevation / layer system**: page, rail, dock, tray, table bar, popovers, dialogs. I should be able to tell from tone alone what sits *over* what. The dock in particular should read as "on top of" the page, not "next to" it.
- Separate the **roles of colour**: brand accent, interactive (links, focus, selection), state (ok, warn, danger, running / live), and entry-type identity. Right now the ten entry-type colours and the accent compete with each other. Show how they coexist in a dense list and inside rendered prose (inline reference chips and embeds).
- Give **"Running" mode** its own colour signature. When a session is live, the whole app should feel subtly "on air" without becoming loud.
- Tune all four combinations (Tome dark, Tome light, Star dark, Star light) for **long sessions in dim light**: contrast (WCAG AA for text), no glaring whites in dark mode, and warm-versus-cool character that stays recognisable.
- Make sure a **user-picked accent** can't break things: show how hover, soft and ink variants are derived from it.

Deliver this as a revised token set: same variable names where possible, new ones clearly marked, with a short rationale for each.

### 2. Motion (today there is almost none)

Right now only button hovers have a 140ms background transition. Panels pop in, pages swap instantly and the dock just appears. I want **purposeful, quiet motion that explains where things come from and where they go**. It should be fast enough never to slow down a GM mid-session. Please design:

- A **motion vocabulary**: 2–3 durations, 1–2 easings, and when each applies (micro feedback, panel enter and exit, layout change). Express it as tokens (`--speed-*`, `--ease-*`).
- **Choreography for each key moment**:
  - Peek dock opening, closing and switching tabs, plus a new tab stacking onto the dock.
  - Command bar open, then results, then Enter, then the result appearing in the dock. This should feel like *one* gesture.
  - Switching places on the rail (does the page cross-fade, slide, or stay still while the content settles?).
  - A session switching to **Running**: the table bar arriving and the recap coming up.
  - Starting an encounter from the board, the VTT taking over the screen, then **resolving** and returning to the board in the same spot. That round trip is the heart of "seamless".
  - Capturing a note in the table bar (Enter): how the log acknowledges it.
  - Turn order advancing, HP changing in the party strip, and dice results in the tray.
  - Dialogs, popovers, toasts and the native select picker.
  - Pinning something to the tray, so the item visibly travels there.
- **Skin flavour without a second system**: the same timings, but Tome may feel like paper settling while Star feels like a console snapping into place (for example through opacity versus clip or scan reveals). Only do this if it's achievable through tokens or a single class.
- **Reduced motion**: a `data-motion='reduced'` mode already exists. Define what it keeps, such as instant state changes and maybe opacity-only changes, and what it drops.
- Rules for what **never** animates: typing, scrolling, map panning, and anything in the hot path during combat.

### 3. Seamlessness

The goal is for the app to feel like **one continuous surface rather than separate pages**:

- **Continuity of objects.** When an entry opens in the dock and then becomes a full page (Ctrl+click), or a token's stat block opens, the thing you clicked should visibly *become* the thing that opens.
- **Persistent chrome stays still.** The rail, tray and table bar never flicker or re-layout on navigation. Only the content moves.
- **Loading and empty states.** IndexedDB is fast, but lists and stat blocks can still flash. Propose skeleton, fade-in or hold-last-frame patterns so nothing blinks.
- **Focus and selection.** One consistent focus ring and selected state across lists, the board, the VTT and the dock, readable in both skins.
- **Edges and seams.** How the dock, tray and table bar meet the page: borders versus shadow versus tone shift. Right now they're mostly 1px lines.

## Constraints

- The stack is Vue 3, plain CSS with custom properties, and Lucide icons. There's no CSS framework and no animation library. Vue's `<Transition>` and the View Transitions API are both available, so feel free to say which one fits each moment.
- Components may only use tokens for colour, type and shape. Any skin difference has to live in the token file.
- It's a desktop-first PWA, used offline.
- Keep the density. Don't add padding to make things "breathe" at the cost of what fits on screen during a session.

## What to deliver

1. A short **diagnosis** of what currently makes the UI feel flat or disjointed, based on the screenshots.
2. A **revised `tokens.css`** covering colour, elevation and motion for all four skin/mode combinations.
3. A **motion spec**: a table with moment, what moves, property, duration, easing, and the reduced-motion fallback.
4. **Mockups** of: Tonight; World with the dock open; a session board in Running mode with the table bar; the encounter → VTT → resolve → board round trip as a short storyboard; and the command bar flow. Show each in Tome dark and Star dark, plus one light-mode example.
5. A list of **small, concrete CSS changes** for `base.css` (buttons, inputs, chips, panels, focus) that I can apply one at a time.
