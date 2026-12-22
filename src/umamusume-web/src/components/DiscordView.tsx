import { For, Show, createEffect, createMemo, createSignal } from 'solid-js';
import {
  Avatar,
  ChevronLeftIcon,
  DownloadIcon,
  EyeIcon,
  EyeOffIcon,
  GroupAvatar,
  PaperclipIcon,
  UsersIcon,
} from '~/components/Avatars';
import { Badge } from '~/components/ui/badge';
import { Button } from '~/components/ui/button';
import { Input } from '~/components/ui/input';
import {
  PAGE_SIZE,
  buildDiscordIndex,
  buildRedactionMap,
  fmtDay,
  fmtFullTime,
  fmtShortTime,
  fmtSize,
  fmtTime,
  shouldGroupMessage,
  type DcData,
  type IndexedMsg,
} from '~/lib/archive';
import { cn } from '~/lib/utils';

export type MobilePane = 'files' | 'detail' | 'thread';

type DiscordViewProps = {
  data: DcData;
  mobilePane: MobilePane;
  onBackToFiles?: () => void;
  onOpenThread: () => void;
  onBackToList: () => void;
  fileName?: string;
  downloadHref?: string;
  hideNames?: boolean;
  onToggleHideNames?: () => void;
};

function dmInitials(name: string): string {
  const match = name.match(/(\d+)$/);
  return match ? `D${match[1]}` : 'DM';
}

export function DiscordView(props: DiscordViewProps) {
  const index = createMemo(() => buildDiscordIndex(props.data));
  const redaction = createMemo(() => buildRedactionMap(index()));
  const [selectedChannel, setSelectedChannel] = createSignal<string | null>(null);
  const [convQuery, setConvQuery] = createSignal('');
  const [tailMode, setTailMode] = createSignal(true);
  const [tailLimit, setTailLimit] = createSignal(PAGE_SIZE);
  const [fullLimit, setFullLimit] = createSignal(PAGE_SIZE);
  const [internalHideNames, setInternalHideNames] = createSignal(false);
  const hideNames = () =>
    props.hideNames !== undefined ? props.hideNames : internalHideNames();
  const toggleHideNames = () => {
    if (props.onToggleHideNames) {
      props.onToggleHideNames();
    } else {
      setInternalHideNames((v) => !v);
    }
  };

  let scrollEl: HTMLDivElement | undefined;

  createEffect(
    () => props.data,
    (d) => {
      const idx = buildDiscordIndex(d);
      setSelectedChannel(idx.latestChannelId);
      setConvQuery('');
      setTailMode(true);
      setTailLimit(PAGE_SIZE);
      setFullLimit(PAGE_SIZE);
    },
  );

  const filteredConversations = createMemo(() => {
    const q = convQuery().trim().toLowerCase();
    const list = index().conversations;
    if (!q) return list;
    return list.filter((c) => {
      if (c.name.toLowerCase().includes(q)) return true;
      if (c.participants.some((p) => p.toLowerCase().includes(q))) return true;
      if (c.author.toLowerCase().includes(q)) return true;
      if (c.preview.toLowerCase().includes(q)) return true;
      return false;
    });
  });

  const selectedConversation = createMemo(() => {
    const ch = selectedChannel();
    if (!ch) return null;
    return index().conversations.find((c) => c.id === ch) ?? null;
  });

  const channelMessages = createMemo<IndexedMsg[]>(() => {
    const ch = selectedChannel();
    if (!ch) return [];
    return index().byChannel.get(ch) ?? [];
  });

  const visibleMessages = createMemo<IndexedMsg[]>(() => {
    const all = channelMessages();
    if (tailMode()) {
      const lim = tailLimit();
      return all.length > lim ? all.slice(all.length - lim) : all;
    }
    const lim = fullLimit();
    return all.length > lim ? all.slice(0, lim) : all;
  });

  const hiddenOlderCount = createMemo(() => {
    if (!tailMode()) return 0;
    return Math.max(0, channelMessages().length - visibleMessages().length);
  });

  const hiddenNewerCount = createMemo(() => {
    if (tailMode()) return 0;
    return Math.max(0, channelMessages().length - visibleMessages().length);
  });

  function scrollToBottom(attempt = 0) {
    const el = scrollEl;
    if (!el) {
      if (attempt < 5) setTimeout(() => scrollToBottom(attempt + 1), 40);
      return;
    }
    el.scrollTop = el.scrollHeight;
  }

  createEffect(
    () => `${selectedChannel() ?? ''}|${tailMode() ? 'tail' : 'full'}|${props.mobilePane}`,
    () => {
      if (tailMode()) {
        setTimeout(() => scrollToBottom(), 0);
      } else if (scrollEl) {
        scrollEl.scrollTop = 0;
      }
    },
  );

  function selectConversation(id: string) {
    setSelectedChannel(id);
    setTailLimit(PAGE_SIZE);
    setFullLimit(PAGE_SIZE);
    props.onOpenThread();
  }

  function loadOlder() {
    const el = scrollEl;
    const prevHeight = el?.scrollHeight ?? 0;
    const prevTop = el?.scrollTop ?? 0;
    setTailLimit((prev) => prev + PAGE_SIZE);
    if (el) {
      requestAnimationFrame(() => {
        el.scrollTop = prevTop + (el.scrollHeight - prevHeight);
      });
    }
  }

  function loadMoreFull() {
    setFullLimit((prev) => prev + PAGE_SIZE);
  }

  function switchToAppend() {
    setTailMode(true);
    setTailLimit(PAGE_SIZE);
  }

  function switchToFull() {
    setTailMode(false);
    setFullLimit(PAGE_SIZE);
  }

  const showListPane = () => props.mobilePane !== 'thread';
  const showThreadPane = () => props.mobilePane === 'thread';

  return (
    <div class="grid h-full min-h-0 min-w-0 grid-cols-1 md:grid-cols-[280px_1fr] lg:grid-cols-[304px_1fr]">
      <aside
        aria-label="Conversations"
        class={cn(
          'min-h-0 min-w-0 flex-col border-border md:flex md:border-r',
          showListPane() ? 'flex' : 'hidden',
        )}
      >
        <div class="sticky top-0 z-10 shrink-0 space-y-2.5 border-b border-border bg-background/95 p-3 backdrop-blur">
          <div class="flex items-center justify-between gap-2 md:hidden">
            <div class="flex min-w-0 items-center gap-1.5">
              <Show when={props.onBackToFiles}>
                <Button
                  variant="ghost"
                  size="icon"
                  class="min-h-10 min-w-10 shrink-0"
                  aria-label="Back to archives"
                  onClick={() => props.onBackToFiles?.()}
                >
                  <ChevronLeftIcon class="size-5" />
                </Button>
              </Show>
              <div class="min-w-0">
                <div
                  class="truncate text-sm font-semibold"
                  title={props.fileName ?? 'Conversations'}
                >
                  {props.fileName ?? 'Conversations'}
                </div>
                <div class="text-xs text-muted-foreground">
                  {props.data.message_count.toLocaleString()} messages, {index().conversations.length} chats
                </div>
              </div>
            </div>
            <div class="flex shrink-0 items-center gap-1.5">
              <Button
                variant={hideNames() ? 'secondary' : 'ghost'}
                size="icon"
                class="min-h-10 min-w-10 shrink-0"
                aria-label={hideNames() ? 'Show names' : 'Hide names'}
                aria-pressed={hideNames() ? 'true' : 'false'}
                title={hideNames() ? 'Show names and usernames' : 'Hide names and usernames'}
                onClick={toggleHideNames}
              >
                <Show when={hideNames()} fallback={<EyeIcon class="size-4" />}>
                  <EyeOffIcon class="size-4" />
                </Show>
              </Button>
              <Show when={props.downloadHref}>
                <a
                  href={props.downloadHref}
                  aria-label="Download archive"
                  title="Download archive"
                  class="inline-flex min-h-10 min-w-10 shrink-0 items-center justify-center rounded-lg border border-border text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <DownloadIcon class="size-4" />
                </a>
              </Show>
            </div>
          </div>

          <div class="hidden items-center justify-between gap-2 text-xs text-muted-foreground md:flex">
            <span class="truncate">
              {props.data.message_count.toLocaleString()} msgs, {index().conversations.length} chats
            </span>
            <Button
              size="sm"
              variant={hideNames() ? 'secondary' : 'ghost'}
              class="h-6 shrink-0 gap-1 px-2 text-[11px]"
              aria-label={hideNames() ? 'Show names' : 'Hide names'}
              aria-pressed={hideNames() ? 'true' : 'false'}
              title={hideNames() ? 'Show names and usernames' : 'Hide names and usernames'}
              onClick={toggleHideNames}
            >
              <Show when={hideNames()} fallback={<EyeIcon class="size-3" />}>
                <EyeOffIcon class="size-3" />
              </Show>
              <span>{hideNames() ? 'Show names' : 'Hide names'}</span>
            </Button>
          </div>

          <Input
            type="search"
            aria-label="Search conversations"
            placeholder="Search conversations..."
            class="h-10 md:h-8"
            value={convQuery()}
            onInput={(e) => setConvQuery(e.currentTarget.value)}
          />
        </div>

        <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain p-1.5">
          <Show
            when={filteredConversations().length > 0}
            fallback={
              <div class="px-4 py-10 text-center text-xs text-muted-foreground">
                {convQuery().trim() ? 'No conversations match your search.' : 'No conversations found.'}
              </div>
            }
          >
            <ul class="space-y-0.5">
              <For each={filteredConversations()}>
                {(c) => {
                  const isActive = () => selectedChannel() === c.id;
                  const redacted = () => redaction().conversation(c.id);
                  const displayName = () =>
                    hideNames() ? (redacted()?.name ?? (c.isGroup ? 'Group' : 'DM')) : c.name;
                  const displayParticipants = () =>
                    hideNames() ? (redacted()?.participants ?? []) : c.participants;
                  const displayAuthor = () =>
                    hideNames() ? (redacted()?.author ?? '') : c.author;
                  const participantSummary = () => displayParticipants().join(', ');
                  return (
                    <li>
                      <button
                        type="button"
                        aria-current={isActive() ? 'true' : undefined}
                        class={cn(
                          'flex min-h-11 w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                          isActive() && 'bg-accent text-accent-foreground',
                        )}
                        onClick={() => selectConversation(c.id)}
                      >
                        <Show
                          when={c.isGroup}
                          fallback={
                            <Avatar
                              label={displayName()}
                              src={hideNames() ? null : c.avatarUrl}
                              initials={hideNames() ? dmInitials(displayName()) : undefined}
                              size="size-9 text-xs"
                            />
                          }
                        >
                          <GroupAvatar
                            participants={displayParticipants()}
                            redacted={hideNames()}
                            size="size-9"
                          />
                        </Show>
                        <div class="min-w-0 flex-1">
                          <div class="flex items-baseline justify-between gap-2">
                            <span class="truncate text-xs font-semibold" title={displayName()}>
                              {displayName()}
                            </span>
                            <span class="shrink-0 text-[10px] text-muted-foreground">
                              {c.lastMs ? fmtShortTime(c.lastMs) : ''}
                            </span>
                          </div>
                          <Show when={c.isGroup}>
                            <div
                              class="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground"
                              title={participantSummary()}
                            >
                              <span class="inline-flex shrink-0 items-center gap-0.5 rounded bg-muted px-1 py-0.5 font-medium text-foreground/80">
                                <UsersIcon class="size-2.5" />
                                {displayParticipants().length}
                              </span>
                              <span class="truncate">{participantSummary()}</span>
                            </div>
                          </Show>
                          <div class="mt-0.5 flex items-baseline justify-between gap-2">
                            <span class="truncate text-[11px] text-muted-foreground">
                              {displayAuthor() ? `${displayAuthor()}: ` : ''}
                              {c.preview || 'No messages yet'}
                            </span>
                            <span class="shrink-0 rounded bg-muted/70 px-1 text-[10px] tabular-nums text-muted-foreground">
                              {c.count}
                            </span>
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                }}
              </For>
            </ul>
          </Show>
        </div>
      </aside>

      <section
        aria-label="Message thread"
        class={cn(
          'min-h-0 min-w-0 flex-col md:flex',
          showThreadPane() ? 'flex' : 'hidden',
        )}
      >
        <div class="sticky top-0 z-10 flex shrink-0 items-center justify-between gap-2 border-b border-border bg-background/95 px-3 py-2.5 backdrop-blur sm:px-5 sm:py-3">
          <div class="flex min-w-0 flex-1 items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              class="min-h-10 min-w-10 shrink-0 md:hidden"
              aria-label="Back to conversations"
              onClick={() => props.onBackToList()}
            >
              <ChevronLeftIcon class="size-5" />
            </Button>

            <Show when={selectedConversation()}>
              {(c) => {
                const displayName = () =>
                  hideNames()
                    ? (redaction().conversation(c().id)?.name ?? (c().isGroup ? 'Group' : 'DM'))
                    : c().name;
                const displayParticipants = () =>
                  hideNames()
                    ? (redaction().conversation(c().id)?.participants ?? [])
                    : c().participants;
                return (
                  <div class="hidden shrink-0 sm:block">
                    <Show
                      when={c().isGroup}
                      fallback={
                        <Avatar
                          label={displayName()}
                          src={hideNames() ? null : c().avatarUrl}
                          initials={hideNames() ? dmInitials(displayName()) : undefined}
                          size="size-8 text-xs"
                        />
                      }
                    >
                      <GroupAvatar
                        participants={displayParticipants()}
                        redacted={hideNames()}
                        size="size-8"
                      />
                    </Show>
                  </div>
                );
              }}
            </Show>

            <div class="min-w-0 flex-1">
              <div class="flex min-w-0 items-center gap-2">
                <h3
                  class="truncate text-sm font-semibold"
                  title={
                    selectedConversation()
                      ? hideNames()
                        ? (redaction().conversation(selectedConversation()!.id)?.name ??
                          (selectedConversation()!.isGroup ? 'Group' : 'DM'))
                        : selectedConversation()!.name
                      : undefined
                  }
                >
                  {selectedConversation()
                    ? hideNames()
                      ? (redaction().conversation(selectedConversation()!.id)?.name ??
                        (selectedConversation()!.isGroup ? 'Group' : 'DM'))
                      : selectedConversation()!.name
                    : 'Select a conversation'}
                </h3>
                <Show when={selectedConversation()?.isGroup}>
                  <Badge variant="secondary" class="shrink-0 gap-1">
                    <UsersIcon class="size-3" />
                    Group
                  </Badge>
                </Show>
              </div>
              <Show when={selectedConversation()?.isGroup}>
                <div
                  class="mt-0.5 truncate text-xs text-muted-foreground"
                  title={(hideNames()
                    ? (redaction().conversation(selectedConversation()!.id)?.participants ?? [])
                    : selectedConversation()!.participants
                  ).join(', ')}
                >
                  {(hideNames()
                    ? (redaction().conversation(selectedConversation()!.id)?.participants ?? [])
                    : selectedConversation()!.participants
                  ).length}{' '}
                  participants:{' '}
                  {(hideNames()
                    ? (redaction().conversation(selectedConversation()!.id)?.participants ?? [])
                    : selectedConversation()!.participants
                  ).join(', ')}
                </div>
              </Show>
              <div class="mt-0.5 truncate text-[11px] text-muted-foreground">
                {channelMessages().length.toLocaleString()} messages
                <Show when={tailMode() && hiddenOlderCount() > 0}>
                  {`, showing last ${visibleMessages().length}`}
                </Show>
                <Show when={!tailMode() && hiddenNewerCount() > 0}>
                  {`, showing 1-${visibleMessages().length}`}
                </Show>
                <Show when={channelMessages().length > 0}>
                  <span class="hidden sm:inline">
                    {` | ${fmtFullTime(channelMessages()[0]?.timestamp ?? '')} to ${fmtFullTime(channelMessages()[channelMessages().length - 1]?.timestamp ?? '')}`}
                  </span>
                </Show>
              </div>
            </div>
          </div>

          <div class="flex shrink-0 items-center gap-1" role="group" aria-label="View controls">
            <Button
              size="sm"
              variant={hideNames() ? 'secondary' : 'ghost'}
              class="min-h-9 gap-1 px-2 md:min-h-7 md:h-7 md:px-2 md:text-xs"
              aria-label={hideNames() ? 'Show names' : 'Hide names'}
              aria-pressed={hideNames() ? 'true' : 'false'}
              title={hideNames() ? 'Show real names and usernames' : 'Hide names and usernames'}
              onClick={toggleHideNames}
            >
              <Show when={hideNames()} fallback={<EyeIcon class="size-3.5" />}>
                <EyeOffIcon class="size-3.5" />
              </Show>
              <span class="hidden sm:inline">{hideNames() ? 'Show names' : 'Hide names'}</span>
            </Button>
            <Button
              size="sm"
              variant={tailMode() ? 'default' : 'ghost'}
              class="min-h-9 px-2.5 md:min-h-7 md:h-7 md:px-2 md:text-xs"
              aria-pressed={tailMode() ? 'true' : 'false'}
              title="Append mode: follow the latest messages at the bottom"
              onClick={switchToAppend}
            >
              Append
            </Button>
            <Button
              size="sm"
              variant={!tailMode() ? 'default' : 'ghost'}
              class="min-h-9 px-2.5 md:min-h-7 md:h-7 md:px-2 md:text-xs"
              aria-pressed={!tailMode() ? 'true' : 'false'}
              title="Full mode: browse from the beginning in chunks"
              onClick={switchToFull}
            >
              Full
            </Button>
          </div>
        </div>

        <div
          ref={(el) => {
            scrollEl = el;
          }}
          class="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          <div class="mx-auto w-full max-w-3xl px-3 pb-8 sm:px-5">
            <Show
              when={channelMessages().length > 0}
              fallback={
                <div class="py-16 text-center text-sm text-muted-foreground">
                  {selectedConversation()
                    ? 'No messages in this conversation.'
                    : 'Choose a conversation to view messages.'}
                </div>
              }
            >
              <Show when={hiddenOlderCount() > 0}>
                <div class="flex justify-center pt-3">
                  <Button
                    variant="outline"
                    size="sm"
                    class="min-h-10 md:min-h-8"
                    onClick={loadOlder}
                  >
                    Load {Math.min(PAGE_SIZE, hiddenOlderCount())} older
                  </Button>
                </div>
              </Show>

              <div class="pt-3">
                <For each={visibleMessages()}>
                  {(m, i) => {
                    const prev = () => (i() > 0 ? visibleMessages()[i() - 1] : undefined);
                    const isNewDay = () => {
                      const p = prev();
                      return !p || p.dayKey !== m.dayKey;
                    };
                    const grouped = () => !isNewDay() && shouldGroupMessage(prev(), m);
                    const authorDisplay = () =>
                      hideNames() ? redaction().authorLabel(m.authorKey) : m.author;
                    const showUsername = () =>
                      !hideNames() &&
                      Boolean(
                        m.username && m.username !== m.author.toLowerCase().replace(/\s+/g, ''),
                      );

                    return (
                      <>
                        <Show when={isNewDay()}>
                          <div class="my-4 flex items-center gap-3">
                            <div class="h-px flex-1 bg-border" />
                            <span class="shrink-0 text-[11px] font-medium text-muted-foreground">
                              {fmtDay(m.tsMs || m.timestamp)}
                            </span>
                            <div class="h-px flex-1 bg-border" />
                          </div>
                        </Show>

                        <div
                          class={cn(
                            'group flex min-w-0 gap-3 rounded-lg px-2 hover:bg-accent/35',
                            grouped() ? 'py-0.5' : 'mt-2 py-1.5',
                          )}
                        >
                          <Show
                            when={!grouped()}
                            fallback={
                              <div class="flex w-9 shrink-0 items-start justify-end pt-0.5">
                                <span
                                  class="text-[10px] tabular-nums text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                                  title={m.timestamp}
                                >
                                  {fmtShortTime(m.tsMs || m.timestamp)}
                                </span>
                              </div>
                            }
                          >
                            <Avatar
                              label={authorDisplay()}
                              src={hideNames() ? null : m.avatar_url}
                              initials={
                                hideNames() ? redaction().authorInitials(m.authorKey) : undefined
                              }
                              size="size-9 text-xs"
                            />
                          </Show>

                          <div class="min-w-0 flex-1">
                            <Show when={!grouped()}>
                              <div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                                <span class="text-sm font-semibold">{authorDisplay()}</span>
                                <Show when={showUsername()}>
                                  <span class="text-[11px] text-muted-foreground">
                                    @{m.username}
                                  </span>
                                </Show>
                                <span
                                  class="text-[11px] tabular-nums text-muted-foreground"
                                  title={m.timestamp}
                                >
                                  {fmtTime(m.tsMs || m.timestamp)}
                                </span>
                                <Show when={m.edited}>
                                  <span class="text-[10px] text-muted-foreground">(edited)</span>
                                </Show>
                              </div>
                            </Show>

                            <Show when={m.content}>
                              <div
                                class={cn(
                                  'whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-sm leading-relaxed',
                                  !grouped() && 'mt-0.5',
                                )}
                              >
                                {m.content}
                              </div>
                            </Show>

                            <Show when={m.attachments.length > 0}>
                              <div class="mt-1.5 flex flex-wrap gap-1.5">
                                <For each={m.attachments}>
                                  {(a) => (
                                    <a
                                      href={a.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      title={a.filename}
                                      class="inline-flex min-h-8 max-w-full min-w-0 items-center gap-1.5 rounded-md border border-border bg-muted/50 px-2.5 py-1 text-xs hover:border-primary hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                    >
                                      <PaperclipIcon class="text-muted-foreground" />
                                      <span class="truncate">{a.filename}</span>
                                      <span class="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                                        {fmtSize(a.size || 0)}
                                      </span>
                                    </a>
                                  )}
                                </For>
                              </div>
                            </Show>

                            <Show when={m.embeds.length > 0}>
                              <div class="mt-1.5 space-y-1.5">
                                <For each={m.embeds}>
                                  {(e) => (
                                    <div class="max-w-lg rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs">
                                      <Show when={e.provider}>
                                        <div class="text-[10px] font-medium text-muted-foreground">
                                          {e.provider}
                                        </div>
                                      </Show>
                                      <Show when={e.title}>
                                        <Show
                                          when={e.url}
                                          fallback={
                                            <div class="break-words [overflow-wrap:anywhere] font-medium">
                                              {e.title}
                                            </div>
                                          }
                                        >
                                          <a
                                            href={e.url}
                                            target="_blank"
                                            rel="noreferrer"
                                            class="break-words [overflow-wrap:anywhere] font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                          >
                                            {e.title}
                                          </a>
                                        </Show>
                                      </Show>
                                      <Show when={e.description}>
                                        <div class="mt-0.5 break-words [overflow-wrap:anywhere] text-muted-foreground">
                                          {e.description}
                                        </div>
                                      </Show>
                                    </div>
                                  )}
                                </For>
                              </div>
                            </Show>
                          </div>
                        </div>
                      </>
                    );
                  }}
                </For>
              </div>

              <Show when={hiddenNewerCount() > 0}>
                <div class="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    class="min-h-10 md:min-h-8"
                    onClick={loadMoreFull}
                  >
                    Load {Math.min(PAGE_SIZE, hiddenNewerCount())} more ({hiddenNewerCount()} remaining)
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    class="min-h-10 md:min-h-8"
                    onClick={switchToAppend}
                  >
                    Jump to latest
                  </Button>
                </div>
              </Show>
            </Show>
          </div>
        </div>
      </section>
    </div>
  );
}
