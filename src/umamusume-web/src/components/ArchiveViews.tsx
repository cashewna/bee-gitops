import { For, Show, createMemo } from 'solid-js';
import { Avatar } from '~/components/Avatars';
import { Badge } from '~/components/ui/badge';
import { Input } from '~/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '~/components/ui/tabs';
import {
  fmtDay,
  fmtSize,
  fmtTime,
  hostOf,
  keyLabel,
  type BhData,
  type GenData,
  type KsData,
  type Visit,
} from '~/lib/archive';

export function KeystrokesView(props: {
  data: KsData;
  subQuery: string;
  onSubQueryChange: (q: string) => void;
  ksView: string;
  onKsViewChange: (v: string) => void;
}) {
  const filteredKeys = createMemo(() => {
    const q = props.subQuery.trim().toLowerCase();
    if (!q) return props.data.entries;
    return props.data.entries.filter(
      (e) => e.key.toLowerCase().includes(q) || e.hwnd.toLowerCase().includes(q),
    );
  });

  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-3 py-3 sm:px-5">
        <div class="flex items-center gap-3 text-xs text-muted-foreground">
          <span>{props.data.line_count} typed lines</span>
          <span>{props.data.key_count} key presses</span>
        </div>
        <div class="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Input
            type="search"
            aria-label="Filter keys"
            class="h-10 min-w-0 flex-1 sm:h-8 sm:w-44"
            placeholder="Filter keys..."
            value={props.subQuery}
            onInput={(e) => props.onSubQueryChange(e.currentTarget.value)}
          />
          <Tabs value={props.ksView} onValueChange={(v) => props.onKsViewChange(v ?? 'lines')}>
            <TabsList>
              <TabsTrigger value="lines">Typed</TabsTrigger>
              <TabsTrigger value="raw">Raw keys</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      <Tabs
        value={props.ksView}
        onValueChange={(v) => props.onKsViewChange(v ?? 'lines')}
        class="min-h-0 flex-1"
      >
        <TabsContent value="lines" class="min-h-0 overflow-y-auto overscroll-contain px-3 pb-6 pt-3 sm:px-5">
          <Show
            when={props.data.lines.length > 0}
            fallback={
              <div class="py-12 text-center text-sm text-muted-foreground">
                No typed lines in this archive.
              </div>
            }
          >
            <div class="mx-auto max-w-3xl space-y-3">
              <For each={props.data.lines}>
                {(line) => (
                  <div class="flex min-w-0 gap-3">
                    <Avatar label="KT" size="size-8 text-xs" />
                    <div class="min-w-0 flex-1">
                      <div class="flex flex-wrap items-baseline gap-2 text-xs">
                        <span class="font-medium">Typed text</span>
                        <span class="text-muted-foreground">{fmtTime(line.ts)}</span>
                        <span class="text-[10px] text-muted-foreground">hwnd {line.hwnd}</span>
                      </div>
                      <div class="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-md bg-muted/60 px-3 py-2 font-mono text-sm leading-relaxed">
                        {line.text || <span class="text-muted-foreground">(empty)</span>}
                      </div>
                    </div>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </TabsContent>

        <TabsContent value="raw" class="min-h-0 overflow-y-auto overscroll-contain px-3 pb-6 pt-3 sm:px-5">
          <div class="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 sm:grid-cols-3 lg:grid-cols-4">
            <For each={filteredKeys()}>
              {(k) => (
                <div
                  class="flex min-w-0 items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-2.5 py-1.5"
                  title={k.iso}
                >
                  <kbd class="shrink-0 rounded bg-background px-1.5 py-0.5 font-mono text-xs">
                    {keyLabel(k.key)}
                  </kbd>
                  <span class="truncate text-[10px] text-muted-foreground">{k.hwnd}</span>
                  <span class="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                    {new Date(k.ts).toLocaleTimeString()}
                  </span>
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
  );
}

export function BrowserHistoryView(props: {
  data: BhData;
  subQuery: string;
  onSubQueryChange: (q: string) => void;
}) {
  const filteredVisits = createMemo(() => {
    const q = props.subQuery.trim().toLowerCase();
    if (!q) return props.data.visits;
    return props.data.visits.filter(
      (v) => v.title.toLowerCase().includes(q) || v.url.toLowerCase().includes(q),
    );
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

  return (
    <div class="flex h-full min-h-0 flex-col">
      <div class="flex flex-wrap items-center justify-between gap-2.5 border-b border-border px-3 py-3 sm:px-5">
        <div class="text-xs text-muted-foreground">
          {filteredVisits().length} of {props.data.count} history entries
        </div>
        <Input
          type="search"
          aria-label="Search browser history"
          class="h-10 w-full sm:h-8 sm:w-64"
          placeholder="Search title or URL..."
          value={props.subQuery}
          onInput={(e) => props.onSubQueryChange(e.currentTarget.value)}
        />
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-6 sm:px-5">
        <Show
          when={visitGroups().length > 0}
          fallback={
            <div class="py-12 text-center text-sm text-muted-foreground">
              No history entries match.
            </div>
          }
        >
          <div class="mx-auto max-w-4xl">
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
                          class="flex min-h-11 min-w-0 items-center gap-3 rounded-lg px-2 py-2 hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Avatar label={hostOf(v.url)} size="size-8 text-xs" />
                          <div class="min-w-0 flex-1">
                            <div class="truncate text-sm font-medium">
                              {v.title || hostOf(v.url)}
                            </div>
                            <div class="truncate text-xs text-muted-foreground">{v.url}</div>
                          </div>
                          <div class="flex shrink-0 flex-col items-end gap-1">
                            <span class="text-[11px] tabular-nums text-muted-foreground">
                              {new Date(v.ts).toLocaleTimeString()}
                            </span>
                            <Show when={v.visit_count > 0}>
                              <Badge variant="secondary">{v.visit_count}x</Badge>
                            </Show>
                          </div>
                        </a>
                      )}
                    </For>
                  </div>
                </div>
              )}
            </For>
          </div>
        </Show>
      </div>
    </div>
  );
}

export function GenericFileView(props: { data: GenData; downloadHref: string }) {
  return (
    <div class="h-full overflow-y-auto overscroll-contain p-3 sm:p-5">
      <Show
        when={!props.data.binary}
        fallback={
          <div class="flex flex-col items-center justify-center gap-3 py-16 text-center text-sm text-muted-foreground">
            <span>Binary file ({fmtSize(props.data.size)})</span>
            <a href={props.downloadHref} class="text-primary underline">
              Download file
            </a>
          </div>
        }
      >
        <pre class="whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-lg border border-border bg-muted/40 p-3 font-mono text-xs leading-relaxed sm:p-4">
          {props.data.content}
        </pre>
        <Show when={props.data.truncated}>
          <div class="mt-2 text-xs text-muted-foreground">
            Preview truncated. Download for the full file.
          </div>
        </Show>
      </Show>
    </div>
  );
}
