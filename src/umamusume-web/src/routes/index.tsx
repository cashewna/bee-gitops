import { Title } from '@solidjs/meta';
import { For, Show, createEffect, createMemo, createSignal } from 'solid-js';
import { BrowserHistoryView, GenericFileView, KeystrokesView } from '~/components/ArchiveViews';
import { ChevronLeftIcon, DownloadIcon, EndpointMark, RefreshIcon } from '~/components/Avatars';
import { DiscordView, type MobilePane } from '~/components/DiscordView';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import { ScrollAreaContent, ScrollAreaRoot, ScrollAreaViewport } from '~/components/ui/scroll-area';
import { Separator } from '~/components/ui/separator';
import { Skeleton } from '~/components/ui/skeleton';
import {
  ENDPOINT_LABEL,
  fmtFullTime,
  fmtSize,
  fmtTime,
  type ArchiveData,
  type FileItem,
} from '~/lib/archive';
import { cn } from '~/lib/utils';

type FilesResponse = {
  files: FileItem[];
  total_size: number;
};

type ErrorBody = {
  error?: string;
};

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

export default function Home() {
  const [files, setFiles] = createSignal<FileItem[]>([]);
  const [totalSize, setTotalSize] = createSignal(0);
  const [selected, setSelected] = createSignal<string | null>(null);
  const [loadingList, setLoadingList] = createSignal(true);
  const [filter, setFilter] = createSignal('all');
  const [query, setQuery] = createSignal('');
  const [data, setData] = createSignal<ArchiveData | null>(null);
  const [loadingFile, setLoadingFile] = createSignal(false);
  const [error, setError] = createSignal<string | null>(null);
  const [subQuery, setSubQuery] = createSignal('');
  const [ksView, setKsView] = createSignal('lines');
  const [mobilePane, setMobilePane] = createSignal<MobilePane>('files');

  let loadToken = 0;

  async function refreshFiles(keepSelection = true) {
    try {
      const r = await fetch('api/files');
      if (!r.ok) throw new Error(r.statusText);
      const j = (await r.json()) as FilesResponse;
      setFiles(j.files);
      setTotalSize(j.total_size);
      setLoadingList(false);
      if (!keepSelection || !selected()) {
        const real = j.files.filter((f) => f.size > 1024);
        const preferred =
          real.find((f) => f.endpoint === 'discordzip') ??
          real.find((f) => f.endpoint === 'keystrokes') ??
          real[0] ??
          j.files[0];
        if (preferred) setSelected(preferred.name);
      } else if (!j.files.some((f) => f.name === selected())) {
        setSelected(j.files[0]?.name ?? null);
        setMobilePane('files');
      }
    } catch (e: unknown) {
      setLoadingList(false);
      setError(errorMessage(e));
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
          const j = (await r.json()) as ArchiveData & ErrorBody;
          if (!r.ok) throw new Error(j.error || r.statusText);
          if (token === loadToken) {
            setData(j);
          }
        })
        .catch((e: unknown) => {
          if (token === loadToken) setError(errorMessage(e));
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
      (f) =>
        (filter() === 'all' || f.endpoint === filter()) &&
        (!q || f.name.toLowerCase().includes(q)),
    );
  });

  const selectedFile = createMemo(() => files().find((f) => f.name === selected()) ?? null);

  function downloadHref(name: string): string {
    return `download/${encodeURIComponent(name)}`;
  }

  function handleSelectFile(name: string) {
    setSelected(name);
    setMobilePane('detail');
  }

  const endpoints = () => [
    'all',
    'keystrokes',
    'browserhist',
    'discordzip',
    ...Object.keys(counts()).filter(
      (e) => !['all', 'keystrokes', 'browserhist', 'discordzip'].includes(e),
    ),
  ];

  const hideMobileFileHeader = () =>
    !loadingFile() && !error() && data()?.kind === 'discordzip';

  return (
    <div class="safe-area-app flex h-dvh flex-col overflow-hidden bg-background">
      <Title>Umamusume - Activity archive</Title>

      <header class="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-3 sm:px-4">
        <div class="flex min-w-0 items-baseline gap-2.5">
          <h1 class="truncate text-base font-semibold tracking-tight">Umamusume</h1>
          <span class="hidden truncate text-xs text-muted-foreground min-[420px]:inline">
            Activity archive
          </span>
        </div>
        <div class="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
          <span class="hidden sm:inline">
            {files().length} archives, {fmtSize(totalSize())}
          </span>
          <span class="sm:hidden">{files().length}</span>
          <Button
            variant="outline"
            size="sm"
            class="min-h-10 sm:min-h-8"
            aria-label="Refresh archive list"
            onClick={() => refreshFiles(true)}
          >
            <RefreshIcon />
            <span class="hidden min-[420px]:inline">Refresh</span>
          </Button>
        </div>
      </header>

      <div class="grid min-h-0 min-w-0 flex-1 grid-cols-1 md:grid-cols-[280px_1fr] lg:grid-cols-[300px_1fr]">
        <aside
          aria-label="Archive list"
          class={cn(
            'min-h-0 min-w-0 flex-col border-border md:flex md:border-r',
            mobilePane() === 'files' ? 'flex' : 'hidden',
          )}
        >
          <div class="shrink-0 space-y-2.5 p-3">
            <Input
              type="search"
              aria-label="Search archives"
              class="h-10 md:h-8"
              placeholder="Search archives..."
              value={query()}
              onInput={(e) => setQuery(e.currentTarget.value)}
            />
            <div class="flex flex-wrap gap-1.5" role="group" aria-label="Filter by type">
              <For each={endpoints()}>
                {(ep) => (
                  <Button
                    size="xs"
                    class="min-h-8 px-2.5 md:min-h-6 md:px-2"
                    variant={filter() === ep ? 'default' : 'ghost'}
                    aria-pressed={filter() === ep ? 'true' : 'false'}
                    onClick={() => setFilter(ep)}
                  >
                    {ep === 'all' ? 'All' : (ENDPOINT_LABEL[ep] ?? ep)}
                    <span class="ml-1 tabular-nums opacity-65">{counts()[ep] ?? 0}</span>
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
                      <For each={[1, 2, 3, 4]}>{() => <Skeleton class="h-14 w-full" />}</For>
                    </div>
                  }
                >
                  <Show
                    when={visibleFiles().length > 0}
                    fallback={
                      <div class="p-6 text-center text-xs text-muted-foreground">
                        No archives match.
                      </div>
                    }
                  >
                    <ul class="space-y-1">
                      <For each={visibleFiles()}>
                        {(f) => (
                          <li>
                            <button
                              type="button"
                              aria-current={selected() === f.name ? 'true' : undefined}
                              class={cn(
                                'flex min-h-12 w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                                selected() === f.name && 'bg-accent text-accent-foreground',
                              )}
                              onClick={() => handleSelectFile(f.name)}
                            >
                              <EndpointMark endpoint={f.endpoint} />
                              <div class="min-w-0 flex-1">
                                <div class="truncate text-xs font-medium">
                                  {ENDPOINT_LABEL[f.endpoint] ?? f.endpoint}
                                </div>
                                <div class="truncate text-[11px] text-muted-foreground">
                                  {fmtTime(f.mtime)}, {fmtSize(f.size)}
                                </div>
                              </div>
                              <span class="shrink-0 font-mono text-[10px] text-muted-foreground">
                                {f.name.slice(0, 8)}
                              </span>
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

        <main
          class={cn(
            'min-h-0 min-w-0 flex-col overflow-hidden md:flex',
            mobilePane() === 'files' ? 'hidden' : 'flex',
          )}
        >
          <Show
            when={selectedFile()}
            fallback={
              <div class="flex h-full items-center justify-center p-6 text-sm text-muted-foreground">
                Select an archive.
              </div>
            }
          >
            {(f) => (
              <div class="flex h-full min-h-0 flex-col">
                <div
                  class={cn(
                    'shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5 sm:px-5 sm:py-3',
                    hideMobileFileHeader() ? 'hidden md:flex' : 'flex',
                  )}
                >
                  <div class="flex min-w-0 flex-1 items-center gap-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      class="min-h-10 min-w-10 shrink-0 md:hidden"
                      aria-label="Back to archives"
                      onClick={() => setMobilePane('files')}
                    >
                      <ChevronLeftIcon class="size-5" />
                    </Button>
                    <div class="min-w-0 flex-1">
                      <div class="flex min-w-0 items-center gap-2">
                        <h2 class="truncate text-sm font-semibold" title={f().name}>
                          {f().name}
                        </h2>
                        <Badge variant="secondary" class="shrink-0">
                          {ENDPOINT_LABEL[f().endpoint] ?? f().endpoint}
                        </Badge>
                      </div>
                      <div class="mt-0.5 truncate text-xs text-muted-foreground">
                        {fmtFullTime(f().mtime)}, {fmtSize(f().size)}
                      </div>
                    </div>
                  </div>
                  <a
                    href={downloadHref(f().name)}
                    class="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 text-xs font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:min-h-8 sm:px-2.5"
                  >
                    <DownloadIcon />
                    <span class="hidden min-[420px]:inline">Download</span>
                  </a>
                </div>

                <div class="min-h-0 flex-1 overflow-hidden">
                  <Show
                    when={!loadingFile()}
                    fallback={
                      <div class="space-y-3 p-4 sm:p-5">
                        <Skeleton class="h-8 w-48" />
                        <Skeleton class="h-20 w-full" />
                        <Skeleton class="h-20 w-full" />
                      </div>
                    }
                  >
                    <Show
                      when={!error()}
                      fallback={
                        <div class="p-4 text-sm text-destructive sm:p-5">
                          Failed to load: {error()}
                        </div>
                      }
                    >
                      <Show when={data()}>
                        {(d) => {
                          const current = () => d();
                          return (
                            <>
                              <Show when={current().kind === 'keystrokes'}>
                                <KeystrokesView
                                  data={current() as Extract<ArchiveData, { kind: 'keystrokes' }>}
                                  subQuery={subQuery()}
                                  onSubQueryChange={setSubQuery}
                                  ksView={ksView()}
                                  onKsViewChange={setKsView}
                                />
                              </Show>

                              <Show when={current().kind === 'browserhist'}>
                                <BrowserHistoryView
                                  data={current() as Extract<ArchiveData, { kind: 'browserhist' }>}
                                  subQuery={subQuery()}
                                  onSubQueryChange={setSubQuery}
                                />
                              </Show>

                              <Show when={current().kind === 'discordzip'}>
                                <DiscordView
                                  data={current() as Extract<ArchiveData, { kind: 'discordzip' }>}
                                  mobilePane={mobilePane()}
                                  onBackToFiles={() => setMobilePane('files')}
                                  onOpenThread={() => setMobilePane('thread')}
                                  onBackToList={() => setMobilePane('detail')}
                                  fileName={f().name}
                                  downloadHref={downloadHref(f().name)}
                                />
                              </Show>

                              <Show when={current().kind === 'generic'}>
                                <GenericFileView
                                  data={current() as Extract<ArchiveData, { kind: 'generic' }>}
                                  downloadHref={downloadHref(f().name)}
                                />
                              </Show>
                            </>
                          );
                        }}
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
