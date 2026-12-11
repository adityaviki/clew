import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CatalogModel, ModelList, ProviderInfo, ProviderList, TestResult } from '../../../shared/ai';
import { cleanError, harness } from '../ai/bridge';
import { aiActions, useAi } from '../ai/settings';
import { cls } from '../lib/tree';
import { IconAlert, IconCheck, IconClose, IconExternal, IconKey, IconPlus, IconRefresh, IconSearch, IconTrash } from './icons';

const DEMO = 'demo';
const ADD = 'add-endpoint';

export function SettingsModal() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && aiActions.closeSettings();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="modal-backdrop" onMouseDown={aiActions.closeSettings}>
      <div className="modal settings-modal" onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label="AI provider settings">
        <div className="modal-head">
          <h3>AI provider</h3>
          <button className="icon-btn" onClick={aiActions.closeSettings} title="Close (Esc)">
            <IconClose size={16} />
          </button>
        </div>
        {harness ? <DesktopSettings /> : <BrowserNotice />}
      </div>
    </div>
  );
}

function BrowserNotice() {
  return (
    <div className="settings-browser">
      <p>
        You’re using the browser preview, which answers with <strong>demo examples</strong>. To use a real model, run the
        desktop app (<code>npm run dev</code>): it can connect to Anthropic, OpenAI, Google, OpenRouter, a local model in
        Ollama or LM Studio, and hundreds of other providers.
      </p>
      <p className="settings-muted">API keys are stored only on your computer, encrypted by your system keychain.</p>
    </div>
  );
}

function DesktopSettings() {
  const bridge = harness!;
  const selected = useAi((s) => s.selected);
  const [list, setList] = useState<ProviderList | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [viewId, setViewId] = useState<string>(selected?.providerId ?? DEMO);
  const [query, setQuery] = useState('');

  const reload = useCallback(async () => {
    try {
      setList(await bridge.ai.listProviders());
      setLoadError(null);
    } catch (err) {
      setLoadError(cleanError(err));
    }
  }, [bridge]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const q = query.trim().toLowerCase();
  const match = (p: ProviderInfo) => !q || p.name.toLowerCase().includes(q) || p.id.includes(q);
  const providers = list?.providers ?? [];
  const local = providers.filter((p) => (p.kind === 'local' || p.kind === 'custom') && match(p));
  const popular = providers.filter((p) => p.popular && match(p));
  const others = providers.filter((p) => p.kind === 'catalog' && !p.popular && match(p));
  const viewed = providers.find((p) => p.id === viewId);

  const item = (p: ProviderInfo) => (
    <button key={p.id} className={cls('provider-item', viewId === p.id && 'is-on')} onClick={() => setViewId(p.id)}>
      <span className="provider-item-name">{p.name}</span>
      {selected?.providerId === p.id ? (
        <span className="provider-tag is-active">In use</span>
      ) : p.hasKey ? (
        <span className="provider-tag" title="API key saved">
          <IconKey size={11} />
        </span>
      ) : null}
    </button>
  );

  return (
    <div className="settings-body">
      <aside className="provider-list">
        <label className="provider-search">
          <IconSearch size={14} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search ${providers.length || ''} providers`.replace('  ', ' ')}
          />
        </label>
        <div className="provider-scroll">
          {!q && (
            <button className={cls('provider-item', viewId === DEMO && 'is-on')} onClick={() => setViewId(DEMO)}>
              <span className="provider-item-name">Demo answers</span>
              {!selected && <span className="provider-tag is-active">In use</span>}
            </button>
          )}
          <Section title="On your computer or server">
            {local.map(item)}
            {!q && (
              <button className={cls('provider-item is-add', viewId === ADD && 'is-on')} onClick={() => setViewId(ADD)}>
                <IconPlus size={13} /> Add an OpenAI-compatible endpoint
              </button>
            )}
          </Section>
          {popular.length > 0 && <Section title="Popular">{popular.map(item)}</Section>}
          {others.length > 0 && <Section title="More providers">{others.map(item)}</Section>}
          {list && q && !local.length && !popular.length && !others.length && <p className="settings-muted pad">No provider matches “{query}”.</p>}
          {loadError && <p className="settings-error pad">{loadError}</p>}
        </div>
        {list && <CatalogFooter list={list} onRefreshed={setList} />}
      </aside>

      <section className="provider-detail">
        {viewId === DEMO ? (
          <DemoDetail />
        ) : viewId === ADD ? (
          <AddEndpoint
            onAdded={async (p) => {
              await reload();
              setViewId(p.id);
            }}
          />
        ) : viewed && list ? (
          <ProviderDetail
            key={viewed.id}
            provider={viewed}
            secure={list.keyStorageSecure}
            onChanged={reload}
            onRemoved={async () => {
              await reload();
              setViewId(DEMO);
            }}
          />
        ) : (
          <p className="settings-muted">Loading…</p>
        )}
      </section>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="provider-section">
      <div className="provider-section-title">{title}</div>
      {children}
    </div>
  );
}

function CatalogFooter({ list, onRefreshed }: { list: ProviderList; onRefreshed: (l: ProviderList) => void }) {
  const [busy, setBusy] = useState(false);
  const when = list.catalogUpdatedAt ? timeAgo(list.catalogUpdatedAt) : 'unknown';
  const source = list.catalogSource === 'snapshot' ? `built-in list from ${when}` : `updated ${when}`;
  return (
    <div className="catalog-footer">
      <span>
        Models from <ExternalLink href="https://models.dev">models.dev</ExternalLink> · {source}
      </span>
      <button
        className="icon-btn"
        disabled={busy}
        title="Refresh the model list"
        onClick={async () => {
          setBusy(true);
          try {
            onRefreshed(await harness!.ai.refreshCatalog());
          } finally {
            setBusy(false);
          }
        }}
      >
        <IconRefresh size={13} className={busy ? 'spin' : undefined} />
      </button>
    </div>
  );
}

function DemoDetail() {
  const selected = useAi((s) => s.selected);
  return (
    <div className="detail-stack">
      <header className="detail-head">
        <h4>Demo answers</h4>
        <p className="settings-muted">Built-in example answers. Free, offline, no key, and not very smart.</p>
      </header>
      <p>
        Useful for trying the app. The demo knows a little about dams and Rust ownership; anything else gets a placeholder
        answer. Choose a provider on the left to get real answers.
      </p>
      <div>
        <button className="btn btn-primary" disabled={!selected} onClick={() => select(null)}>
          {selected ? 'Use demo answers' : <><IconCheck size={13} /> In use</>}
        </button>
      </div>
    </div>
  );
}

async function select(ref: { providerId: string; modelId: string } | null) {
  const s = await harness!.ai.select(ref);
  aiActions.setSelected(s.selected);
}

function ProviderDetail({
  provider: p,
  secure,
  onChanged,
  onRemoved,
}: {
  provider: ProviderInfo;
  secure: boolean;
  onChanged: () => Promise<void>;
  onRemoved: () => Promise<void>;
}) {
  const bridge = harness!;
  const selected = useAi((s) => s.selected);
  const [models, setModels] = useState<ModelList | null>(null);
  const [filter, setFilter] = useState('');
  const [test, setTest] = useState<TestResult | 'running' | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const isLocal = p.kind === 'local' || p.kind === 'custom';
  const inUse = selected?.providerId === p.id;
  const canUse = !p.needsKey || p.hasKey;

  const loadModels = useCallback(async () => {
    setModels(null);
    setModels(await bridge.ai.listModels(p.id));
  }, [bridge, p.id]);

  useEffect(() => {
    void loadModels();
  }, [loadModels, p.hasKey]);

  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const all = models?.models ?? [];
    return f ? all.filter((m) => m.name.toLowerCase().includes(f) || m.id.toLowerCase().includes(f)) : all;
  }, [models, filter]);

  const runTest = async () => {
    if (!selected || !inUse) return;
    setTest('running');
    setTest(await bridge.ai.test({ providerId: selected.providerId, modelId: selected.modelId }));
  };

  return (
    <div className="detail-stack">
      <header className="detail-head">
        <div className="detail-title-row">
          <h4>{p.name}</h4>
          {p.docUrl && <ExternalLink href={p.docUrl}>Docs</ExternalLink>}
          {p.kind === 'custom' &&
            (confirmRemove ? (
              <button
                className="btn btn-danger btn-small"
                onClick={async () => {
                  await bridge.ai.removeCustomProvider(p.id);
                  if (inUse) aiActions.setSelected(null);
                  await onRemoved();
                }}
              >
                <IconTrash size={12} /> Remove endpoint?
              </button>
            ) : (
              <button className="btn btn-quiet btn-small" onClick={() => setConfirmRemove(true)}>
                <IconTrash size={12} /> Remove
              </button>
            ))}
        </div>
        {p.baseURL && <code className="detail-url">{p.baseURL}</code>}
      </header>

      {p.kind !== 'local' && <KeyField provider={p} secure={secure} optional={isLocal} onChanged={onChanged} />}

      <div className="models">
        <div className="models-head">
          <span className="field-label">Model</span>
          {(models?.models.length ?? 0) > 8 && (
            <input className="models-filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter models" />
          )}
          {isLocal && (
            <button className="icon-btn" onClick={() => void loadModels()} title="Ask the server for its models again">
              <IconRefresh size={13} />
            </button>
          )}
        </div>
        {!canUse && <p className="settings-muted">Add an API key above to choose a model.</p>}
        {models?.error && (
          <div className="settings-error">
            <IconAlert size={14} /> {models.error.message}
            {p.id === 'ollama' && <span className="settings-muted"> Start it with <code>ollama serve</code>, then pull a model.</span>}
          </div>
        )}
        {models === null ? (
          <p className="settings-muted">Loading models…</p>
        ) : models.models.length === 0 && !models.error ? (
          <p className="settings-muted">{isLocal ? 'The server reported no models. Pull or load one, then refresh.' : 'No models listed.'}</p>
        ) : (
          <div className={cls('model-list', !canUse && 'is-disabled')}>
            {shown.map((m) => (
              <ModelRow
                key={m.id}
                model={m}
                active={inUse && selected?.modelId === m.id}
                disabled={!canUse}
                onPick={async () => {
                  setTest(null);
                  await select({ providerId: p.id, modelId: m.id });
                }}
              />
            ))}
          </div>
        )}
      </div>

      {inUse && (
        <div className="test-row">
          <button className="btn" onClick={runTest} disabled={test === 'running'}>
            {test === 'running' ? 'Testing…' : `Test ${selected!.modelName}`}
          </button>
          {test && test !== 'running' && (
            <span className={cls('test-result', test.ok ? 'is-ok' : 'is-bad')}>
              {test.ok ? (
                <>
                  <IconCheck size={13} /> Replied in {(test.ms / 1000).toFixed(1)}s{test.sample ? `: “${test.sample}”` : ''}
                </>
              ) : (
                <>
                  <IconAlert size={13} /> {test.error.message}
                </>
              )}
            </span>
          )}
          <span className="settings-muted test-note">Sends a tiny request (a few tokens).</span>
        </div>
      )}
    </div>
  );
}

function KeyField({
  provider: p,
  secure,
  optional,
  onChanged,
}: {
  provider: ProviderInfo;
  secure: boolean;
  optional: boolean;
  onChanged: () => Promise<void>;
}) {
  const bridge = harness!;
  const [value, setValue] = useState('');
  const [editing, setEditing] = useState(!p.hasKey);
  const [error, setError] = useState<string | null>(null);
  const fromEnv = p.keyHint?.startsWith('from $');

  const save = async () => {
    try {
      await bridge.ai.saveKey(p.id, value);
      setValue('');
      setEditing(false);
      setError(null);
      await onChanged();
    } catch (err) {
      setError(cleanError(err));
    }
  };

  return (
    <div className="key-field">
      <div className="field-label-row">
        <span className="field-label">API key{optional ? ' (optional)' : ''}</span>
        {p.keyUrl && <ExternalLink href={p.keyUrl}>Get a key</ExternalLink>}
      </div>
      {p.hasKey && !editing ? (
        <div className="key-saved">
          <IconKey size={13} />
          <span>{fromEnv ? `Using the key ${p.keyHint}` : `Saved ${p.keyHint ?? ''}`}</span>
          <button className="btn btn-small" onClick={() => setEditing(true)}>
            {fromEnv ? 'Use a different key' : 'Replace'}
          </button>
          {!fromEnv && (
            <button
              className="btn btn-quiet btn-small"
              onClick={async () => {
                await bridge.ai.clearKey(p.id);
                await onChanged();
                setEditing(true);
              }}
            >
              Remove
            </button>
          )}
        </div>
      ) : (
        <form
          className="key-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (value.trim()) void save();
          }}
        >
          <input
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={`Paste your ${p.name} API key`}
            aria-label={`${p.name} API key`}
          />
          <button className="btn btn-primary" disabled={!value.trim()}>
            Save
          </button>
          {p.hasKey && (
            <button type="button" className="btn btn-quiet" onClick={() => setEditing(false)}>
              Cancel
            </button>
          )}
        </form>
      )}
      {error && <p className="settings-error">{error}</p>}
      <p className={cls('key-note', !secure && 'is-warning')}>
        {secure ? (
          'Stored on this computer only, encrypted by your system keychain. It is sent only to this provider.'
        ) : (
          <>
            <IconAlert size={12} /> No system keychain was found, so the key is saved obfuscated rather than encrypted.
            Install and unlock a keyring (GNOME Keyring or KWallet) for proper protection.
          </>
        )}
      </p>
    </div>
  );
}

function ModelRow({ model: m, active, disabled, onPick }: { model: CatalogModel; active: boolean; disabled: boolean; onPick: () => void }) {
  return (
    <button className={cls('model-row', active && 'is-on')} disabled={disabled} onClick={onPick} title={m.id}>
      <span className="model-check">{active && <IconCheck size={13} strokeWidth={2.6} />}</span>
      <span className="model-name">
        {m.name}
        {m.reasoning && <span className="model-badge">reasoning</span>}
        {m.status === 'beta' && <span className="model-badge">beta</span>}
      </span>
      <span className="model-facts">
        {m.contextLimit ? <span title="Context window">{compact(m.contextLimit)} ctx</span> : null}
        {m.costIn != null && m.costOut != null ? (
          <span title="USD per million input / output tokens">{m.costIn === 0 && m.costOut === 0 ? 'free' : `$${num(m.costIn)} / $${num(m.costOut)}`}</span>
        ) : null}
        {m.releaseDate ? <span className="model-date">{m.releaseDate.slice(0, 7)}</span> : null}
      </span>
    </button>
  );
}

function AddEndpoint({ onAdded }: { onAdded: (p: ProviderInfo) => Promise<void> }) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="detail-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          const p = await harness!.ai.addCustomProvider({ name, baseURL: url, apiKey: key || undefined });
          await onAdded(p);
        } catch (err) {
          setError(cleanError(err));
        }
      }}
    >
      <header className="detail-head">
        <h4>Add an OpenAI-compatible endpoint</h4>
        <p className="settings-muted">
          For vLLM, llama.cpp, LiteLLM, a company gateway, or any server that implements the OpenAI chat API.
        </p>
      </header>
      <label className="field">
        <span className="field-label">Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="My server" />
      </label>
      <label className="field">
        <span className="field-label">Base URL</span>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://localhost:8000/v1" required spellCheck={false} />
      </label>
      <label className="field">
        <span className="field-label">API key (optional)</span>
        <input type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} />
      </label>
      {error && <p className="settings-error">{error}</p>}
      <div>
        <button className="btn btn-primary" disabled={!url.trim()}>
          Add endpoint
        </button>
      </div>
    </form>
  );
}

function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a
      className="ext-link"
      href={href}
      onClick={(e) => {
        e.preventDefault();
        harness?.openExternal(href);
      }}
    >
      {children} <IconExternal size={11} />
    </a>
  );
}

const compact = (n: number) => (n >= 1_000_000 ? `${+(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}K` : `${n}`);
const num = (n: number) => (n >= 10 ? n.toFixed(0) : +n.toFixed(2)).toString();

function timeAgo(t: number) {
  const s = (Date.now() - t) / 1000;
  if (s < 90) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400 * 2) return `${Math.round(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString();
}
