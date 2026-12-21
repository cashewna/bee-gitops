import { Title } from '@solidjs/meta';
import { For, Show, createEffect, createMemo, createSignal } from 'solid-js';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Card, CardContent } from '~/components/ui/card';
import { Input } from '~/components/ui/input';
import { ScrollAreaRoot, ScrollAreaViewport, ScrollAreaContent } from '~/components/ui/scroll-area';
import { Separator } from '~/components/ui/separator';
import { Skeleton } from '~/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '~/components/ui/tabs';
import { cn } from '~/lib/utils';

type FileItem = {
  name: string;
  size: number;
  mtime: number;
  endpoint: string;
};

type KsEntry = { ts: number; iso: string; key: string; hwnd: string };
type KsLine = { ts: number; text: string; hwnd: string };
type KsData = { kind: string; entries: KsEntry[]; lines: KsLine[]; key_count: number; line_count: number };
type Visit = { title: string; url: string; visit_count: number; ts: number };
type BhData = { kind: string; visits: Visit[]; count: number };
type Attachment = { filename: string; size: number; url: string; content_type?: string };
type Embed = { title?: string; description?: string; url?: string; provider?: string };
type Msg = {
  id: string;
  channel_id: string;
  channel_name?: string;
  author: string;
  username: string;
  avatar_url: string | null;
  content: string;
  timestamp: string;
  attachments: Attachment[];
  embeds: Embed[];
  edited: boolean;
};
type DcData = { kind: string; messages: Msg[]; channels: Record<string, number>; channel_names?: Record<string, string>; message_count: number };
type Conversation = {
  id: string;
  name: string;
  count: number;
  lastMs: number;
  preview: string;
  author: string;
};
type GenData = { kind: string; binary: boolean; truncated: boolean; content: string | null; size: number };

const ENDPOINT_LABEL: Record<string, string> = {
  keystrokes: 'Keystrokes',
  browserhist: 'Browser history',
  discordzip: 'Discord',
  collect: 'Test post',
  other: 'Other',
};

function fmtSize(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function fmtTime(ts: number | string) {
  if (!ts) return '—';
  const d = typeof ts === 'number' ? new Date(ts) : new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function fmtFullTime(ts: number | string) {
  if (!ts) return '—';
  const d = typeof ts === 'number' ? new Date(ts) : new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  return d.toLocaleString();
}

function fmtDay(ts: number | string) {
  const d = typeof ts === 'number' ? new Date(ts) : new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
}

function latestChannelId(d: DcData) {
  let best: string | null = null;
  let bestTs = -1;
  for (const m of d.messages ?? []) {
    const ts = Date.parse(m.timestamp) || 0;
    if (ts > bestTs) {
      bestTs = ts;
      best = m.channel_id;
    }
  }
  return best;
}

function hostOf(url: string) {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return url.startsWith('file:') ? 'file' : 'web';
  }
}

function hueOf(text: string) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
  return h;
}

function Avatar(props: { label: string; src?: string | null; size?: string }) {
  const h = () => hueOf(props.label || '?');
  return (
    <div
      class={cn(
        'flex shrink-0 select-none items-center justify-center overflow-hidden rounded-full font-semibold uppercase',
        props.size ?? 'size-9 text-xs',
      )}
      style={{
        background: `oklch(0.45 0.12 ${h()})`,
        color: 'oklch(0.97 0.01 ' + h() + ')',
      }}
    >
      <Show when={props.src} fallback={props.label.slice(0, 2)}>
        <img src={props.src!} alt="" class="size-full object-cover" loading="lazy" />
      </Show>
    </div>
  );
}

function EndpointMark(props: { endpoint: string }) {
  const letter = () =>
    props.endpoint === 'keystrokes' ? 'K' : props.endpoint === 'browserhist' ? 'B' : props.endpoint === 'discordzip' ? 'D' : '·';
  return (
    <div class="flex size-8 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-xs font-semibold text-muted-foreground">
      {letter()}
    </div>
  );
}

export default function Home() {
  const [files, setFiles] = createSignal<FileItem[]>([]);
  const [totalSize, setTotalSize] = createSignal(0);
  const [selected, setSelected] = createSignal<string | null>(null);
  const [loadingList, setLoadingList] = createSignal(true);
  const [filter, setFilter] = createSignal('all');
  const [query, setQuery] = createSignal('');
  const [data, setData] = createSignal<any>(null);
  const [loadingFile, setLoadingFile] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [subQuery, setSubQuery] = createSignal('');
  const [ksView, setKsView] = createSignal('lines');
  const [dcChannel, setDcChannel] = createSignal<string | null>(null);
  const [dcTail, setDcTail] = createSignal(true);
  const [dcTailLimit, setDcTailLimit] = createSignal(200);
  let dcScrollEl: HTMLDivElement | undefined;

  let loadToken = 0;

  async function refreshFiles(keepSelection = true) {
    try {
      const r = await fetch('api/files');
      if (!r.ok) throw new Error(r.statusText);
      const j = await r.json();
      setFiles(j.files);
      setTotalSize(j.total_size);
      setLoadingList(false);
      if (!keepSelection || !selected()) {
        const real = j.files.filter((f: FileItem) => f.size > 1024);
        const preferred =
          real.find((f: FileItem) => f.endpoint === 'keystrokes') ?? real[0] ?? j.files[0];
        if (preferred) setSelected(preferred.name);
      } else if (!j.files.some((f: FileItem) => f.name === selected())) {
        setSelected(j.files[0]?.name ?? null);
      }
    } catch (e: any) {
      setLoadingList(false);
      setError(e.message);
    }
  }

  refreshFiles(false);

  createEffect(
    () => {
      const name = selected();
      const f = files().find((x) => x.name === name);
      return `${name ?? ''}|${f?.endpoint ?? 'other'}`;
    },
    (key) => {
      const [name, ep] = key.split('|');
      setData(null);
      setError(null);
      setSubQuery('');
      setDcChannel(null);
      if (!name) return;
      const token = ++loadToken;
      setLoadingFile(true);
      const url =
        ep === 'keystrokes'
          ? `api/keystrokes/${encodeURIComponent(name)}`
          : ep === 'browserhist'
            ? `api/browserhist/${encodeURIComponent(name)}`
            : ep === 'discordzip'
              ? `api/discord/${encodeURIComponent(name)}`
              : `api/file/${encodeURIComponent(name)}`;
      fetch(url)
        .then(async (r) => {
          const j = await r.json();
          if (!r.ok) throw new Error(j.error || r.statusText);
          if (token === loadToken) {
            setData(j);
            if (j.kind === 'discordzip') {
              setDcTailLimit(200);
              setDcChannel(latestChannelId(j));
            }
          }
        })
        .catch((e: any) => {
          if (token === loadToken) setError(e.message);
        })
        .finally(() => {
          if (token === loadToken) setLoadingFile(false);
        });
    },
  );

  const counts = createMemo(() => {
    const m: Record<string, number> = { all: files().length };
    for (const f of files()) m[f.endpoint] = (m[f.endpoint] ?? 0) + 1;
    return m;
  });

  const visibleFiles = createMemo(() => {
    const q = query().trim().toLowerCase();
    return files().filter(
      (f) => (filter() === 'all' || f.endpoint === filter()) && (!q || f.name.toLowerCase().includes(q)),
    );
  });

  const selectedFile = createMemo(() => files().find((f) => f.name === selected()) ?? null);

  const filteredVisits = createMemo(() => {
    const q = subQuery().trim().toLowerCase();
    const d = data() as BhData | null;
    if (!d?.visits) return [];
    if (!q) return d.visits;
    return d.visits.filter((v) => v.title.toLowerCase().includes(q) || v.url.toLowerCase().includes(q));
  });

  const visitGroups = createMemo(() => {
    const groups: { day: string; items: Visit[] }[] = [];
    for (const v of filteredVisits()) {
      const day = fmtDay(v.ts);
      const last = groups[groups.length - 1];
      if (last && last.day === day) last.items.push(v);
      else groups.push({ day, items: [v] });
    }
    return groups;
  });

  const filteredKeys = createMemo(() => {
    const q = subQuery().trim().toLowerCase();
    const d = data() as KsData | null;
    if (!d?.entries) return [];
    if (!q) return d.entries;
    return d.entries.filter((e) => e.key.toLowerCase().includes(q) || e.hwnd.includes(q));
  });

  const conversations = createMemo<Conversation[]>(() => {
    const d = data() as DcData | null;
    if (!d || d.kind !== 'discordzip' || !d.channels) return [];
    const names = d.channel_names ?? {};
    const latest: Record<string, Msg> = {};
    for (const m of d.messages ?? []) {
      const prev = latest[m.channel_id];
      if (!prev || (Date.parse(m.timestamp) || 0) >= (Date.parse(prev.timestamp) || 0)) latest[m.channel_id] = m;
    }
    const out: Conversation[] = Object.keys(d.channels).map((id) => {
      const lm = latest[id];
      const attachment = lm?.attachments?.[0]?.filename;
      const embedTitle = lm?.embeds?.[0]?.title;
      const rawPreview = lm
        ? lm.content || (attachment ? `📎 ${attachment}` : embedTitle ? embedTitle : '')
        : '';
      return {
        id,
        name: names[id] || id,
        count: d.channels[id] || 0,
        lastMs: lm ? Date.parse(lm.timestamp) || 0 : 0,
        preview: rawPreview.replace(/\s+/g, ' ').slice(0, 90),
        author: lm?.author ?? '',
      };
    });
    out.sort((a, b) => b.lastMs - a.lastMs);
    return out;
  });

  const selectedConversation = createMemo(
    () => conversations().find((c) => c.id === dcChannel()) ?? null,
  );

  const dcMessages = createMemo(() => {
    const d = data() as DcData | null;
    if (!d || d.kind !== 'discordzip') return [] as Msg[];
    const ch = dcChannel();
    if (!ch) return d.messages ?? [];
    return (d.messages ?? []).filter((m) => m.channel_id === ch);
  });

  const dcVisibleMessages = createMemo(() => {
    const all = dcMessages();
    if (!dcTail()) return all;
    const lim = dcTailLimit();
    return all.length > lim ? all.slice(all.length - lim) : all;
  });

  function scrollDcBottom(attempt = 0) {
    const el = dcScrollEl;
    if (!el) {
      if (attempt < 5) setTimeout(() => scrollDcBottom(attempt + 1), 50);
      return;
    }
    el.scrollTop = el.scrollHeight;
  }

  createEffect(
    () => `${dcChannel() ?? ''}|${dcTail() ? 'tail' : 'full'}|${dcMessages().length}`,
    () => {
      if (dcTail()) {
        setTimeout(() => scrollDcBottom(), 0);
      }
    },
  );

  function selectConversation(id: string) {
    setDcChannel(id);
    setDcTailLimit(200);
  }

  function keyLabel(key: string) {
    if (key === '[ENTER]\n' || key === '[ENTER]') return '⏎';
    if (key === ' ') return '␣';
    return key;
  }

  function downloadHref(name: string) {
    return `download/${encodeURIComponent(name)}`;
  }

  const endpoints = () => ['all', 'keystrokes', 'browserhist', 'discordzip', ...Object.keys(counts()).filter((e) => !['all', 'keystrokes', 'browserhist', 'discordzip'].includes(e))];

  return (
    <div class="flex h-screen flex-col overflow-hidden">
      <header class="flex h-14 shrink-0 items-center justify-between border-b border-border px-4">
        <div class="flex items-baseline gap-3">
          <h1 class="text-base font-semibold tracking-tight">Umamusume</h1>
          <span class="text-xs text-muted-foreground">USB implant logs</span>
        </div>
        <div class="flex items-center gap-2 text-xs text-muted-foreground">
          <span>
            {files().length} captures · {fmtSize(totalSize())}
          </span>
          <Button variant="outline" size="sm" onClick={() => refreshFiles(true)}>
            Refresh
          </Button>
        </div>
      </header>

      <div class="grid min-h-0 flex-1 grid-cols-[320px_1fr] max-md:grid-cols-1">
        <aside class="flex min-h-0 flex-col border-r border-border max-md:max-h-[42vh] max-md:border-b max-md:border-r-0">
          <div class="space-y-3 p-3">
            <Input
              type="search"
              placeholder="Search captures…"
              value={query()}
              onInput={(e) => setQuery(e.currentTarget.value)}
            />
            <div class="flex flex-wrap gap-1.5">
              <For each={endpoints()}>
                {(ep) => (
                  <Button
                    size="xs"
                    variant={filter() === ep ? 'default' : 'ghost'}
                    onClick={() => setFilter(ep)}
                  >
                    {ep === 'all' ? 'All' : (ENDPOINT_LABEL[ep] ?? ep)}
                    <span class="ml-1 opacity-60">{counts()[ep] ?? 0}</span>
                  </Button>
                )}
              </For>
            </div>
          </div>
          <Separator />
          <ScrollAreaRoot class="min-h-0 flex-1">
            <ScrollAreaViewport class="size-full">
              <ScrollAreaContent class="p-2">
                <Show
                  when={!loadingList()}
                  fallback={
                    <div class="space-y-2 p-1">
                      <For each={[1, 2, 3, 4]}>{(i) => <Skeleton class="h-14 w-full" />}</For>
                    </div>
                  }
                >
                  <Show when={visibleFiles().length > 0} fallback={<div class="p-6 text-center text-xs text-muted-foreground">No captures match.</div>}>
                    <ul class="space-y-1">
                      <For each={visibleFiles()}>
                        {(f) => (
                          <li>
                            <button
                              type="button"
                              class={cn(
                                'flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-accent/60',
                                selected() === f.name && 'bg-accent text-accent-foreground',
                              )}
                              onClick={() => setSelected(f.name)}
                            >
                              <EndpointMark endpoint={f.endpoint} />
                              <div class="min-w-0 flex-1">
                                <div class="truncate text-xs font-medium">
                                  {ENDPOINT_LABEL[f.endpoint] ?? f.endpoint}
                                </div>
                                <div class="truncate text-[11px] text-muted-foreground">
                                  {fmtTime(f.mtime)} · {fmtSize(f.size)}
                                </div>
                              </div>
                              <span class="shrink-0 text-[10px] text-muted-foreground">{f.name.slice(0, 8)}</span>
                            </button>
                          </li>
                        )}
                      </For>
                    </ul>
                  </Show>
                </Show>
              </ScrollAreaContent>
            </ScrollAreaViewport>
          </ScrollAreaRoot>
        </aside>

        <main class="min-h-0 min-w-0 overflow-hidden">
          <Show
            when={selectedFile()}
            fallback={<div class="flex h-full items-center justify-center text-sm text-muted-foreground">Select a capture.</div>}
          >
            {(f) => (
              <div class="flex h-full min-h-0 flex-col">
                <div class="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-3">
                  <div class="min-w-0">
                    <div class="flex items-center gap-2">
                      <h2 class="truncate text-sm font-semibold">{f().name}</h2>
                      <Badge variant="secondary">{ENDPOINT_LABEL[f().endpoint] ?? f().endpoint}</Badge>
                    </div>
                    <div class="mt-0.5 text-xs text-muted-foreground">
                      {fmtFullTime(f().mtime)} · {fmtSize(f().size)}
                    </div>
                  </div>
                  <a
                    href={downloadHref(f().name)}
                    class="inline-flex h-7 items-center rounded-lg border border-border px-2.5 text-xs font-medium hover:bg-muted"
                  >
                    Download
                  </a>
                </div>

                <div class="min-h-0 flex-1 overflow-hidden">
                  <Show when={!loadingFile()} fallback={<div class="space-y-3 p-5"><Skeleton class="h-8 w-48" /><Skeleton class="h-20 w-full" /><Skeleton class="h-20 w-full" /></div>}>
                    <Show when={!error()} fallback={<div class="p-5 text-sm text-destructive">Failed to load: {error()}</div>}>
                      <Show when={data()}>
                        {(d) => (
                          <>
                            <Show when={d().kind === 'keystrokes'}>
                              <div class="flex h-full min-h-0 flex-col">
                                <div class="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                                  <div class="flex items-center gap-4 text-xs text-muted-foreground">
                                    <span>{d().line_count} typed lines</span>
                                    <span>{d().key_count} key presses</span>
                                  </div>
                                  <div class="flex items-center gap-2">
                                    <Input
                                      type="search"
                                      class="h-7 w-44"
                                      placeholder="Filter keys…"
                                      value={subQuery()}
                                      onInput={(e) => setSubQuery(e.currentTarget.value)}
                                    />
                                    <Tabs value={ksView()} onValueChange={(v) => setKsView(v ?? 'lines')}>
                                      <TabsList>
                                        <TabsTrigger value="lines">Typed</TabsTrigger>
                                        <TabsTrigger value="raw">Raw keys</TabsTrigger>
                                      </TabsList>
                                    </Tabs>
                                  </div>
                                </div>
                                <Tabs value={ksView()} onValueChange={(v) => setKsView(v ?? 'lines')} class="min-h-0 flex-1">
                                  <TabsContent value="lines" class="min-h-0 overflow-y-auto px-5 pb-6">
                                    <Show when={d().lines.length > 0} fallback={<div class="py-12 text-center text-sm text-muted-foreground">No typed lines in this capture.</div>}>
                                      <div class="space-y-3">
                                        <For each={d().lines}>
                                          {(line) => (
                                            <div class="flex gap-3">
                                              <Avatar label="⌨" size="size-8 text-sm" />
                                              <div class="min-w-0 flex-1">
                                                <div class="flex items-baseline gap-2 text-xs">
                                                  <span class="font-medium">Typed text</span>
                                                  <span class="text-muted-foreground">{fmtTime(line.ts)}</span>
                                                  <span class="text-[10px] text-muted-foreground">hwnd {line.hwnd}</span>
                                                </div>
                                                <div class="mt-1 whitespace-pre-wrap break-words rounded-md bg-muted/60 px-3 py-2 font-mono text-sm leading-relaxed">
                                                  {line.text || <span class="text-muted-foreground">(empty)</span>}
                                                </div>
                                              </div>
                                            </div>
                                          )}
                                        </For>
                                      </div>
                                    </Show>
                                  </TabsContent>
                                  <TabsContent value="raw" class="min-h-0 overflow-y-auto px-5 pb-6">
                                    <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                                      <For each={filteredKeys()}>
                                        {(k) => (
                                          <div class="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-2.5 py-1.5" title={k.iso}>
                                            <kbd class="rounded bg-background px-1.5 py-0.5 font-mono text-xs">{keyLabel(k.key)}</kbd>
                                            <span class="truncate text-[10px] text-muted-foreground">{k.hwnd}</span>
                                            <span class="shrink-0 text-[10px] text-muted-foreground">{new Date(k.ts).toLocaleTimeString()}</span>
                                          </div>
                                        )}
                                      </For>
                                    </div>
                                    <Show when={filteredKeys().length === 0}>
                                      <div class="py-12 text-center text-sm text-muted-foreground">No keys match.</div>
                                    </Show>
                                  </TabsContent>
                                </Tabs>
                              </div>
                            </Show>

                            <Show when={d().kind === 'browserhist'}>
                              <div class="flex h-full min-h-0 flex-col">
                                <div class="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                                  <div class="text-xs text-muted-foreground">
                                    {filteredVisits().length} of {d().count} history entries
                                  </div>
                                  <Input
                                    type="search"
                                    class="h-7 w-64"
                                    placeholder="Search title or URL…"
                                    value={subQuery()}
                                    onInput={(e) => setSubQuery(e.currentTarget.value)}
                                  />
                                </div>
                                <div class="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
                                  <Show when={visitGroups().length > 0} fallback={<div class="py-12 text-center text-sm text-muted-foreground">No history entries match.</div>}>
                                    <For each={visitGroups()}>
                                      {(g) => (
                                        <div class="mb-4">
                                          <div class="sticky top-0 z-10 bg-background/95 py-2 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground backdrop-blur">
                                            {g.day}
                                          </div>
                                          <div class="space-y-0.5">
                                            <For each={g.items}>
                                              {(v) => (
                                                <a
                                                  href={v.url}
                                                  target="_blank"
                                                  rel="noreferrer"
                                                  class="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent/60"
                                                >
                                                  <Avatar label={hostOf(v.url)} size="size-8 text-xs" />
                                                  <div class="min-w-0 flex-1">
                                                    <div class="truncate text-sm font-medium">{v.title || hostOf(v.url)}</div>
                                                    <div class="truncate text-xs text-muted-foreground">{v.url}</div>
                                                  </div>
                                                  <div class="flex shrink-0 flex-col items-end gap-1">
                                                    <span class="text-[11px] text-muted-foreground">{new Date(v.ts).toLocaleTimeString()}</span>
                                                    <Show when={v.visit_count > 0}>
                                                      <Badge variant="secondary">{v.visit_count}×</Badge>
                                                    </Show>
                                                  </div>
                                                </a>
                                              )}
                                            </For>
                                          </div>
                                        </div>
                                      )}
                                    </For>
                                  </Show>
                                </div>
                              </div>
                            </Show>

                            <Show when={d().kind === 'discordzip'}>
                              <div class="grid h-full min-h-0 grid-cols-[260px_1fr] max-md:grid-cols-1 max-md:grid-rows-[220px_1fr]">
                                <aside class="flex min-h-0 flex-col border-r border-border max-md:border-b max-md:border-r-0">
                                  <div class="shrink-0 border-b border-border px-3 py-2 text-xs text-muted-foreground">
                                    {d().message_count} messages · {conversations().length} conversations
                                  </div>
                                  <div class="min-h-0 flex-1 overflow-y-auto p-1.5">
                                    <Show when={conversations().length > 0} fallback={<div class="p-4 text-center text-xs text-muted-foreground">No conversations.</div>}>
                                      <div class="space-y-0.5">
                                        <For each={conversations()}>
                                          {(c) => (
                                            <button
                                              type="button"
                                              class={cn(
                                                'flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors hover:bg-accent/60',
                                                dcChannel() === c.id && 'bg-accent text-accent-foreground',
                                              )}
                                              onClick={() => selectConversation(c.id)}
                                            >
                                              <Avatar label={c.name} size="size-8 text-xs" />
                                              <div class="min-w-0 flex-1">
                                                <div class="flex items-baseline justify-between gap-2">
                                                  <span class="truncate text-xs font-medium">{c.name}</span>
                                                  <span class="shrink-0 text-[10px] text-muted-foreground">{fmtTime(c.lastMs || '')}</span>
                                                </div>
                                                <div class="flex items-baseline justify-between gap-2">
                                                  <span class="truncate text-[11px] text-muted-foreground">
                                                    {c.author ? `${c.author}: ` : ''}{c.preview || 'No messages yet'}
                                                  </span>
                                                  <span class="shrink-0 text-[10px] text-muted-foreground">{c.count}</span>
                                                </div>
                                              </div>
                                            </button>
                                          )}
                                        </For>
                                      </div>
                                    </Show>
                                  </div>
                                </aside>
                                <section class="flex min-h-0 min-w-0 flex-col">
                                  <div class="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-3">
                                    <div class="min-w-0">
                                      <div class="truncate text-sm font-semibold">
                                        {selectedConversation()?.name ?? 'Select a conversation'}
                                      </div>
                                      <div class="mt-0.5 text-xs text-muted-foreground">
                                        {dcMessages().length} messages
                                        <Show when={dcTail() && dcMessages().length > dcVisibleMessages().length}>
                                          {' · '}showing last {dcVisibleMessages().length}
                                        </Show>
                                        <Show when={selectedConversation()}>
                                          {' · '}
                                          {fmtFullTime(dcMessages()[0]?.timestamp ?? '')} → {fmtFullTime(dcMessages()[dcMessages().length - 1]?.timestamp ?? '')}
                                        </Show>
                                      </div>
                                    </div>
                                    <div class="flex shrink-0 items-center gap-1">
                                      <Button
                                        size="xs"
                                        variant={dcTail() ? 'default' : 'ghost'}
                                        title="Append-only tail: follow the latest messages at the bottom"
                                        onClick={() => setDcTail(true)}
                                      >
                                        Append
                                      </Button>
                                      <Button
                                        size="xs"
                                        variant={!dcTail() ? 'default' : 'ghost'}
                                        title="Show the whole conversation from the beginning"
                                        onClick={() => setDcTail(false)}
                                      >
                                        Full
                                      </Button>
                                    </div>
                                  </div>
                                  <div ref={(el) => { dcScrollEl = el; }} class="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
                                    <Show when={dcMessages().length > 0} fallback={<div class="py-12 text-center text-sm text-muted-foreground">No Discord messages found in this conversation.</div>}>
                                      <Show when={dcTail() && dcMessages().length > dcVisibleMessages().length}>
                                        <div class="flex justify-center pt-2">
                                          <Button size="xs" variant="ghost" onClick={() => setDcTailLimit(dcTailLimit() + 200)}>
                                            Load {Math.min(200, dcMessages().length - dcVisibleMessages().length)} older
                                          </Button>
                                        </div>
                                      </Show>
                                      <div class="space-y-1 pt-2">
                                        <For each={dcVisibleMessages()}>
                                          {(m: Msg) => (
                                            <div class="flex gap-3 rounded-lg px-2 py-2 hover:bg-accent/40">
                                              <Avatar label={m.author} src={m.avatar_url} />
                                              <div class="min-w-0 flex-1">
                                                <div class="flex flex-wrap items-baseline gap-2">
                                                  <span class="text-sm font-medium">{m.author}</span>
                                                  <Show when={m.username && m.username !== m.author.toLowerCase().replace(/\s+/g, '')}>
                                                    <span class="text-[11px] text-muted-foreground">@{m.username}</span>
                                                  </Show>
                                                  <span class="text-[11px] text-muted-foreground" title={m.timestamp}>
                                                    {fmtTime(m.timestamp)}
                                                  </span>
                                                  <Show when={m.edited}>
                                                    <span class="text-[10px] text-muted-foreground">(edited)</span>
                                                  </Show>
                                                </div>
                                              <Show when={m.content}>
                                                <div class="mt-0.5 whitespace-pre-wrap break-words text-sm leading-relaxed">{m.content}</div>
                                              </Show>
                                              <Show when={m.attachments.length > 0}>
                                                <div class="mt-1.5 flex flex-wrap gap-1.5">
                                                  <For each={m.attachments}>
                                                    {(a) => (
                                                      <a
                                                        href={a.url}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                        class="inline-flex items-center gap-1 rounded-md border border-border bg-muted/50 px-2 py-1 text-xs hover:border-primary"
                                                      >
                                                        {a.filename}
                                                        <span class="text-muted-foreground">({fmtSize(a.size || 0)})</span>
                                                      </a>
                                                    )}
                                                  </For>
                                                </div>
                                              </Show>
                                              <Show when={m.embeds.length > 0}>
                                                <div class="mt-1.5 space-y-1">
                                                  <For each={m.embeds}>
                                                    {(e) => (
                                                      <div class="rounded-md border-l-2 border-primary/60 bg-muted/40 px-3 py-1.5 text-xs">
                                                        <Show when={e.title}>
                                                          <div class="font-medium">{e.title}</div>
                                                        </Show>
                                                        <Show when={e.description}>
                                                          <div class="text-muted-foreground">{e.description}</div>
                                                        </Show>
                                                      </div>
                                                    )}
                                                  </For>
                                                </div>
                                              </Show>
                                            </div>
                                          </div>
                                        )}
                                      </For>
                                    </div>
                                  </Show>
                                  </div>
                                </section>
                              </div>
                            </Show>

                            <Show when={d().kind === 'generic'}>
                              {(g) => (
                                <div class="h-full overflow-y-auto p-5">
                                  <Show
                                    when={!g().binary}
                                    fallback={
                                      <div class="flex flex-col items-center justify-center gap-3 py-16 text-center text-sm text-muted-foreground">
                                        <span>Binary file ({fmtSize(g().size)})</span>
                                        <a href={downloadHref(f().name)} class="text-primary underline">Download file</a>
                                      </div>
                                    }
                                  >
                                    <pre class="whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/40 p-4 font-mono text-xs leading-relaxed">{g().content}</pre>
                                    <Show when={g().truncated}>
                                      <div class="mt-2 text-xs text-muted-foreground">Preview truncated — download for the full file.</div>
                                    </Show>
                                  </Show>
                                </div>
                              )}
                            </Show>
                          </>
                        )}
                      </Show>
                    </Show>
                  </Show>
                </div>
              </div>
            )}
          </Show>
        </main>
      </div>
    </div>
  );
}
