export type FileItem = {
  name: string;
  size: number;
  mtime: number;
  endpoint: string;
};

export type KsEntry = { ts: number; iso: string; key: string; hwnd: string };
export type KsLine = { ts: number; text: string; hwnd: string };
export type KsData = {
  kind: 'keystrokes';
  entries: KsEntry[];
  lines: KsLine[];
  key_count: number;
  line_count: number;
};

export type Visit = { title: string; url: string; visit_count: number; ts: number };
export type BhData = { kind: 'browserhist'; visits: Visit[]; count: number };

export type Attachment = {
  filename: string;
  size: number;
  url: string;
  content_type?: string;
};
export type Embed = {
  title?: string;
  description?: string;
  url?: string;
  provider?: string;
};
export type Msg = {
  id: string;
  channel_id: string;
  channel_name?: string;
  author: string;
  username: string;
  author_id?: string;
  avatar_url: string | null;
  content: string;
  timestamp: string;
  attachments: Attachment[];
  embeds: Embed[];
  edited: boolean;
};

export type DcData = {
  kind: 'discordzip';
  messages: Msg[];
  channels: Record<string, number>;
  channel_names?: Record<string, string>;
  message_count: number;
};

export type ChatUser = {
  id: string;
  author: string;
  username: string;
  avatar_url: string | null;
  channel_count: number;
  message_count: number;
  snapshot_count: number;
  last_ts: string;
};

export type UserChatData = DcData & {
  user_id: string;
  snapshot_count: number;
};

export type GenData = {
  kind: 'generic';
  binary: boolean;
  truncated: boolean;
  content: string | null;
  size: number;
};

export type ArchiveData = KsData | BhData | DcData | GenData;

export type IndexedMsg = Msg & {
  tsMs: number;
  dayKey: string;
  authorKey: string;
};

export type Conversation = {
  id: string;
  name: string;
  participants: string[];
  isGroup: boolean;
  count: number;
  lastMs: number;
  preview: string;
  author: string;
  avatarUrl: string | null;
};

export type DiscordIndex = {
  conversations: Conversation[];
  byChannel: Map<string, IndexedMsg[]>;
  latestChannelId: string | null;
};

export type RedactedConversation = {
  name: string;
  participants: string[];
  author: string;
};

export type RedactionMap = {
  authorLabel: (authorKey: string) => string;
  authorInitials: (authorKey: string) => string;
  conversation: (channelId: string) => RedactedConversation | undefined;
};

export const ENDPOINT_LABEL: Record<string, string> = {
  keystrokes: 'Keystrokes',
  browserhist: 'Browser history',
  discordzip: 'Discord',
  collect: 'Test post',
  other: 'Other',
};

export const PAGE_SIZE = 200;
export const GROUP_WINDOW_MS = 5 * 60 * 1000;

export function fmtSize(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function fmtTime(ts: number | string): string {
  if (!ts) return '';
  const d = typeof ts === 'number' ? new Date(ts) : new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function fmtShortTime(ts: number | string): string {
  if (!ts) return '';
  const d = typeof ts === 'number' ? new Date(ts) : new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function fmtFullTime(ts: number | string): string {
  if (!ts) return '';
  const d = typeof ts === 'number' ? new Date(ts) : new Date(ts);
  if (Number.isNaN(d.getTime())) return String(ts);
  return d.toLocaleString();
}

export function fmtDay(ts: number | string): string {
  if (!ts) return '';
  const d = typeof ts === 'number' ? new Date(ts) : new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function dayKey(ts: number): string {
  if (!ts) return 'unknown';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return 'unknown';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function hostOf(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '');
  } catch {
    return url.startsWith('file:') ? 'file' : 'web';
  }
}

export function hueOf(text: string): number {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) % 360;
  return h;
}

export function keyLabel(key: string): string {
  if (key === '[ENTER]\n' || key === '[ENTER]') return 'Enter';
  if (key === ' ') return 'Space';
  return key;
}

export function parseParticipants(
  channelName: string,
  distinctAuthors: string[],
): { participants: string[]; isGroup: boolean } {
  const listed = channelName.includes(',')
    ? channelName
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
    : [];
  const isGroup = listed.length >= 2 || distinctAuthors.length > 2;
  if (listed.length >= 2) {
    return { participants: listed, isGroup: true };
  }
  if (isGroup) {
    return { participants: distinctAuthors, isGroup: true };
  }
  return {
    participants: channelName ? [channelName] : distinctAuthors.slice(0, 1),
    isGroup: false,
  };
}

export function buildDiscordIndex(d: DcData): DiscordIndex {
  const names = d.channel_names ?? {};
  const byChannel = new Map<string, IndexedMsg[]>();
  const authorsByChannel = new Map<string, Set<string>>();
  const latestByChannel = new Map<string, IndexedMsg>();
  const avatarByChannel = new Map<string, string>();

  for (const m of d.messages ?? []) {
    const tsMs = Date.parse(m.timestamp) || 0;
    const msg: IndexedMsg = {
      ...m,
      tsMs,
      dayKey: dayKey(tsMs),
      authorKey: m.author_id || m.username || m.author,
    };

    let list = byChannel.get(m.channel_id);
    if (!list) {
      list = [];
      byChannel.set(m.channel_id, list);
    }
    list.push(msg);

    let authorSet = authorsByChannel.get(m.channel_id);
    if (!authorSet) {
      authorSet = new Set<string>();
      authorsByChannel.set(m.channel_id, authorSet);
    }
    if (m.author) authorSet.add(m.author);

    const prev = latestByChannel.get(m.channel_id);
    if (!prev || tsMs >= prev.tsMs) {
      latestByChannel.set(m.channel_id, msg);
    }

    if (m.avatar_url && !avatarByChannel.has(m.channel_id)) {
      const chName = names[m.channel_id] || '';
      if (!chName || m.author === chName || m.username === chName.toLowerCase()) {
        avatarByChannel.set(m.channel_id, m.avatar_url);
      }
    }
  }

  const channelIds = new Set<string>(Object.keys(d.channels ?? {}));
  for (const id of byChannel.keys()) channelIds.add(id);

  const conversations: Conversation[] = Array.from(channelIds, (id) => {
    const msgs = byChannel.get(id) ?? [];
    const lm = latestByChannel.get(id);
    const channelName = names[id] || lm?.channel_name || '';
    const distinctAuthors = Array.from(authorsByChannel.get(id) ?? []);
    const { participants, isGroup } = parseParticipants(channelName, distinctAuthors);
    const attachment = lm?.attachments?.[0]?.filename;
    const embedTitle = lm?.embeds?.[0]?.title;
    const rawPreview = lm ? lm.content || attachment || embedTitle || '' : '';
    const count = d.channels?.[id] ?? msgs.length;

    return {
      id,
      name: channelName || (participants.length > 0 ? participants.join(', ') : id),
      participants,
      isGroup,
      count,
      lastMs: lm ? lm.tsMs : 0,
      preview: rawPreview.replace(/\s+/g, ' ').trim().slice(0, 90),
      author: lm?.author ?? '',
      avatarUrl: isGroup ? null : (avatarByChannel.get(id) ?? null),
    };
  });

  conversations.sort((a, b) => {
    if (b.lastMs !== a.lastMs) return b.lastMs - a.lastMs;
    return a.id.localeCompare(b.id);
  });

  return {
    conversations,
    byChannel,
    latestChannelId: conversations[0]?.id ?? null,
  };
}

export function shouldGroupMessage(prev: IndexedMsg | undefined, curr: IndexedMsg): boolean {
  if (!prev) return false;
  if (prev.dayKey !== curr.dayKey) return false;
  if (prev.authorKey !== curr.authorKey) return false;
  const delta = curr.tsMs - prev.tsMs;
  return delta >= 0 && delta <= GROUP_WINDOW_MS;
}

export function buildRedactionMap(index: DiscordIndex): RedactionMap {
  const userNumbers = new Map<string, number>();
  const nameToKey = new Map<string, string>();
  let nextUser = 1;

  for (const msgs of index.byChannel.values()) {
    for (const m of msgs) {
      if (!m.authorKey) continue;
      const authorNorm = m.author.trim().toLowerCase();
      if (authorNorm && !nameToKey.has(authorNorm)) {
        nameToKey.set(authorNorm, m.authorKey);
      }
      const usernameNorm = m.username.trim().toLowerCase();
      if (usernameNorm && !nameToKey.has(usernameNorm)) {
        nameToKey.set(usernameNorm, m.authorKey);
      }
    }
  }

  function assignKey(key: string): number {
    const existing = userNumbers.get(key);
    if (existing !== undefined) return existing;
    const assigned = nextUser++;
    userNumbers.set(key, assigned);
    return assigned;
  }

  function assignName(name: string): number {
    const norm = name.trim().toLowerCase();
    const mapped = nameToKey.get(norm) ?? `name:${norm}`;
    return assignKey(mapped);
  }

  const conversations = new Map<string, RedactedConversation>();
  let nextDm = 1;
  let nextGroup = 1;

  for (const c of index.conversations) {
    const name = c.isGroup ? `Group ${nextGroup++}` : `DM ${nextDm++}`;
    const participants = c.participants
      .map((p) => p.trim())
      .filter(Boolean)
      .map((p) => `User ${assignName(p)}`);
    const author = c.author.trim() ? `User ${assignName(c.author)}` : '';
    conversations.set(c.id, { name, participants, author });
  }

  for (const msgs of index.byChannel.values()) {
    for (const m of msgs) {
      if (m.authorKey) assignKey(m.authorKey);
    }
  }

  return {
    authorLabel(authorKey: string): string {
      const n = userNumbers.get(authorKey);
      return n !== undefined ? `User ${n}` : 'User';
    },
    authorInitials(authorKey: string): string {
      const n = userNumbers.get(authorKey);
      return n !== undefined ? `U${n}` : 'U';
    },
    conversation(channelId: string): RedactedConversation | undefined {
      return conversations.get(channelId);
    },
  };
}
