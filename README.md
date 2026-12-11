# Clew

*A clew is the ball of thread that led Theseus back out of the labyrinth.*

A UX prototype for learning with AI agents without losing your place. In a normal chat, asking about something inside an answer pushes that answer up and out of sight. Dig a few levels deep and the thread becomes hard to follow. Here, every question you ask about an answer becomes a **branch**, and branches open **side by side** with the answer they came from.

It is a desktop app (Electron). You choose the AI provider: Anthropic, OpenAI, Google, OpenRouter, Groq, Mistral, xAI, DeepSeek, a local model in Ollama or LM Studio, any OpenAI-compatible endpoint, or ~300 other providers from the [models.dev](https://models.dev) catalog. Until you pick one, built-in demo answers stand in.

```sh
npm install
npm run dev          # desktop app with hot reload
npm run dev:web      # browser-only preview (demo answers): http://localhost:5317
npm run build        # type-check + build into out/
npm start            # run the built app
npm run update-models  # refresh the bundled catalog snapshot from models.dev
```

Open **Settings** (`Ctrl+,`, the model name in the status bar, or the gear menu) to add a key and pick a model.

## The workbench

The layout borrows from code editors: an **activity bar** on the left (topics, search, and a gear menu with settings, shortcuts and theme), a **resizable sidebar** with collapsible *Topics* and *Questions* sections, a **title bar** with the open path as breadcrumbs and a search box in the middle, the threads as **side-by-side panes** with tab-style headers, and a **status bar** showing the model, running answers and progress.

- **Command palette:** `Ctrl+K` / `Ctrl+P` searches every question in every topic, plus topics and commands. `Ctrl+Shift+P` (or typing `>`) lists only commands: switch view, toggle understood, stop all answers, choose the model, change the theme, and more.
- **Themes:** match the system, light or dark (gear menu or palette). All colors are defined once in `styles.css` with CSS `light-dark()`.

## The interaction model

| Idea | How it works |
| --- | --- |
| **Select text to branch** | Select any phrase in an answer. A popover offers *Explain · Example · Why it matters · Simpler*, or you can type your own question; typing while text is selected goes straight into the box. Selections snap to whole words. |
| **Anchored highlights** | The phrase stays highlighted in the parent answer, colored by depth. Click it to reopen that branch. A ✓ appears once the branch is understood. |
| **Side-by-side panes** | A branch opens to the right of its parent. Up to 3 panes stay expanded; older ones fold into narrow **spines**, and deeper ones you stepped back from fold to the right. Click a spine to expand it. |
| **Connectors** | A line runs from the highlighted phrase to the child pane, so you can always see where a question came from. The child's header ("↳ from “spillway”") jumps back to that exact spot. |
| **Follow-up vs. branch** | The composer under each pane continues *that* thread (Enter). Ctrl/⌘+Enter, or the branch button, starts a new branch instead. |
| **Branch chips** | Each answer lists the branches that grew from it, with status and how many deeper questions each one has. |
| **Question tree** | The sidebar shows the whole hierarchy, with a filter, collapse and status. Click any node to open its path. |
| **Map view** | `M` toggles a tree diagram of the whole topic: an overview of what you've explored and what's still open. |
| **Understood** | Mark a thread understood (`U`). Progress shows per topic in the sidebar and in the status bar. |
| **Manage** | Rename (double-click a title), delete a branch (two-step), close a pane, delete a topic. State persists in `localStorage`; *Reset demo* restores the seed data. |

Keyboard shortcuts: `Ctrl+K` search, `Ctrl+Shift+P` commands, `←/→` move between panes, `U` understood, `M` map, `/` focus composer, `X` close pane, `Esc` stop an answer, `Ctrl+,` settings, `Ctrl+B` sidebar, `?` help.

Answers can be stopped (the partial text is kept), retried and regenerated. Each answer records which model wrote it, and provider errors (bad key, no credits, rate limit, unknown model, context too long, offline) appear in a card under the answer, with Retry and a link to Settings.

## Code map

```
src/
  shared/ai.ts               the app's own AI contract: prompt, events, errors, provider info, IPC channels
  main/                      Electron main process (Node)
    index.ts                 window + security (sandbox, context isolation, no navigation, links → browser)
    ipc.ts                   IPC handlers; checks every call comes from the app's own page
    catalog.ts               models.dev catalog: bundled snapshot → 24 h cache → live refresh
    secrets.ts               API keys, encrypted with the OS keychain (safeStorage)
    settings.ts              chosen model, custom endpoints, local presets (Ollama, LM Studio)
    ai/providers.ts          catalog entry → AI SDK provider package → model
    ai/stream.ts             streamText over IPC, cancel, connection test
    ai/errors.ts             provider errors → auth / quota / rate-limit / model / context / network
  preload/index.ts           window.harness: the only bridge between the page and the main process
  renderer/src/              the UI (React)
    ai/agent.ts              streamAnswer(): demo answers, or the desktop bridge
    ai/prompt.ts             builds the prompt from the question tree (ancestor chain, quote framing, budget)
    ai/settings.ts           which model is selected; settings dialog state
    types.ts                 Session → ThreadNode tree (messages, anchor, childIds, status)
    store.ts                 tiny external store + all actions (branch, follow-up, stop, retry, …)
    ui.ts                    workbench UI state: palette, shortcuts dialog, theme, sidebar width
    mock/                    demo answers and seed topics
    lib/richtext.tsx         mini-markdown renderer that wraps anchored phrases in highlights
    components/App.tsx       workbench grid + global shortcuts
    components/ActivityBar.tsx, Sidebar.tsx, TitleBar.tsx, StatusBar.tsx  the chrome
    components/CommandPalette.tsx    Ctrl+K: questions, topics, commands
    components/NewTopic.tsx  welcome page (start a topic, recent topics)
    components/PaneStrip.tsx pane layout: which panes expand vs. fold into spines
    components/Connectors.tsx  lines from highlight → child pane
    components/SelectionPopover.tsx  select-to-ask
    components/SettingsModal.tsx     providers, keys, models, custom endpoints
resources/models-snapshot.json  bundled catalog (popular providers), used offline and on first launch
```

### How a question reaches a model

1. The UI calls `streamAnswer()` (`renderer/src/ai/agent.ts`). With no provider chosen, or in the browser preview, the demo agent answers.
2. Otherwise `buildPrompt()` turns the path from the topic's first question down to this one into a chat. Each branch's question becomes "About “quote” in your answer above (“…the sentence it came from…”): question", and old turns are dropped to fit the model's context window.
3. The prompt goes over IPC to the main process. There, the [AI SDK](https://ai-sdk.dev) streams from the provider package that the catalog names for that provider. Keys never reach the page.
4. Text, done and error events come back tagged with a request id. Stop aborts the request in the main process.

Nothing outside `src/main` imports the AI SDK, so the SDK can be swapped for another one (or for a provider's own SDK) behind `shared/ai.ts`.

## License

[MIT](LICENSE)
