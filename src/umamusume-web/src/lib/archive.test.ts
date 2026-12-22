import { describe, expect, it } from 'vitest';
import {
  buildDiscordIndex,
  buildRedactionMap,
  parseParticipants,
  shouldGroupMessage,
  type DcData,
  type IndexedMsg,
  type Msg,
} from './archive';

function makeMsg(overrides: Partial<Msg> & { id: string; channel_id: string; timestamp: string }): Msg {
  return {
    author: 'Alice',
    username: 'alice',
    author_id: 'u1',
    avatar_url: null,
    content: 'hello',
    attachments: [],
    embeds: [],
    edited: false,
    ...overrides,
  };
}

describe('parseParticipants', () => {
  it('detects a 1:1 DM with a single name', () => {
    expect(parseParticipants('Alice', ['Alice', 'Me'])).toEqual({
      participants: ['Alice'],
      isGroup: false,
    });
  });

  it('detects a group from comma-separated channel_names', () => {
    expect(parseParticipants('Alice, Bob, Carol', ['Alice', 'Bob'])).toEqual({
      participants: ['Alice', 'Bob', 'Carol'],
      isGroup: true,
    });
  });

  it('detects a group when more than two distinct authors post', () => {
    expect(parseParticipants('weekend-chat', ['Alice', 'Bob', 'Carol'])).toEqual({
      participants: ['Alice', 'Bob', 'Carol'],
      isGroup: true,
    });
  });
});

describe('buildDiscordIndex', () => {
  it('sorts conversations by latest message descending and marks groups', () => {
    const data: DcData = {
      kind: 'discordzip',
      message_count: 5,
      channels: {
        dm_old: 1,
        grp_mid: 3,
        dm_new: 1,
      },
      channel_names: {
        dm_old: 'Older Friend',
        grp_mid: 'Alice, Bob, Carol',
        dm_new: 'Newest Friend',
      },
      messages: [
        makeMsg({
          id: '1',
          channel_id: 'dm_old',
          author: 'Older Friend',
          username: 'older',
          author_id: 'u10',
          timestamp: '2026-01-01T10:00:00Z',
          content: 'first message',
        }),
        makeMsg({
          id: '2',
          channel_id: 'grp_mid',
          author: 'Alice',
          username: 'alice',
          author_id: 'u1',
          timestamp: '2026-01-02T09:00:00Z',
          content: 'hey everyone',
        }),
        makeMsg({
          id: '3',
          channel_id: 'grp_mid',
          author: 'Bob',
          username: 'bob',
          author_id: 'u2',
          timestamp: '2026-01-02T09:05:00Z',
          content: '',
          attachments: [{ filename: 'photo.png', size: 2048, url: 'https://example.com/photo.png' }],
        }),
        makeMsg({
          id: '4',
          channel_id: 'grp_mid',
          author: 'Carol',
          username: 'carol',
          author_id: 'u3',
          timestamp: '2026-01-02T09:10:00Z',
          content: 'nice photo',
        }),
        makeMsg({
          id: '5',
          channel_id: 'dm_new',
          author: 'Newest Friend',
          username: 'newest',
          author_id: 'u20',
          avatar_url: 'https://example.com/avatar.png',
          timestamp: '2026-01-03T12:00:00Z',
          content: 'latest ping',
        }),
      ],
    };

    const idx = buildDiscordIndex(data);
    expect(idx.conversations.map((c) => c.id)).toEqual(['dm_new', 'grp_mid', 'dm_old']);
    expect(idx.latestChannelId).toBe('dm_new');
    expect(idx.conversations[0].isGroup).toBe(false);
    expect(idx.conversations[0].avatarUrl).toBe('https://example.com/avatar.png');
    expect(idx.conversations[1].isGroup).toBe(true);
    expect(idx.conversations[1].participants).toEqual(['Alice', 'Bob', 'Carol']);
    expect(idx.conversations[1].preview).toBe('nice photo');
    expect(idx.byChannel.get('grp_mid')?.length).toBe(3);
  });

  it('uses attachment filename or embed title as preview when content is empty', () => {
    const data: DcData = {
      kind: 'discordzip',
      message_count: 2,
      channels: { ch_att: 1, ch_emb: 1 },
      channel_names: { ch_att: 'Files', ch_emb: 'Links' },
      messages: [
        makeMsg({
          id: 'a1',
          channel_id: 'ch_att',
          timestamp: '2026-01-01T10:00:00Z',
          content: '',
          attachments: [{ filename: 'notes.txt', size: 120, url: 'https://example.com/notes.txt' }],
        }),
        makeMsg({
          id: 'e1',
          channel_id: 'ch_emb',
          timestamp: '2026-01-01T11:00:00Z',
          content: '',
          embeds: [{ title: 'Release notes' }],
        }),
      ],
    };

    const idx = buildDiscordIndex(data);
    expect(idx.conversations.find((c) => c.id === 'ch_att')?.preview).toBe('notes.txt');
    expect(idx.conversations.find((c) => c.id === 'ch_emb')?.preview).toBe('Release notes');
  });

  it('indexes 5,000 messages in a single channel cleanly', () => {
    const base = Date.parse('2026-02-01T00:00:00Z');
    const messages: Msg[] = Array.from({ length: 5000 }, (_, i) =>
      makeMsg({
        id: `m-${i}`,
        channel_id: 'big',
        author: i % 2 === 0 ? 'Alice' : 'Bob',
        username: i % 2 === 0 ? 'alice' : 'bob',
        author_id: i % 2 === 0 ? 'u1' : 'u2',
        timestamp: new Date(base + i * 60_000).toISOString(),
        content: `message ${i}`,
      }),
    );

    const data: DcData = {
      kind: 'discordzip',
      message_count: 5000,
      channels: { big: 5000 },
      channel_names: { big: 'Alice, Bob' },
      messages,
    };

    const idx = buildDiscordIndex(data);
    expect(idx.conversations).toHaveLength(1);
    expect(idx.byChannel.get('big')).toHaveLength(5000);
    expect(idx.conversations[0].count).toBe(5000);
    expect(idx.conversations[0].preview).toBe('message 4999');
  });
});

describe('shouldGroupMessage', () => {
  function indexed(overrides: Partial<IndexedMsg>): IndexedMsg {
    const ts = Date.parse('2026-03-01T12:00:00Z');
    return {
      ...makeMsg({
        id: '1',
        channel_id: 'c1',
        timestamp: new Date(ts).toISOString(),
      }),
      tsMs: ts,
      dayKey: '2026-03-01',
      authorKey: 'u1',
      ...overrides,
    };
  }

  it('returns false when there is no previous message', () => {
    expect(shouldGroupMessage(undefined, indexed({}))).toBe(false);
  });

  it('groups same-author messages within 5 minutes on the same day', () => {
    const base = Date.parse('2026-03-01T12:00:00Z');
    const prev = indexed({ id: '1', tsMs: base });
    const curr = indexed({ id: '2', tsMs: base + 5 * 60 * 1000 });
    expect(shouldGroupMessage(prev, curr)).toBe(true);
  });

  it('breaks grouping after more than 5 minutes', () => {
    const base = Date.parse('2026-03-01T12:00:00Z');
    const prev = indexed({ id: '1', tsMs: base });
    const curr = indexed({ id: '2', tsMs: base + 5 * 60 * 1000 + 1 });
    expect(shouldGroupMessage(prev, curr)).toBe(false);
  });

  it('breaks grouping across day boundaries', () => {
    const base = Date.parse('2026-03-01T23:59:00Z');
    const prev = indexed({ id: '1', tsMs: base, dayKey: '2026-03-01' });
    const curr = indexed({ id: '2', tsMs: base + 2 * 60 * 1000, dayKey: '2026-03-02' });
    expect(shouldGroupMessage(prev, curr)).toBe(false);
  });

  it('breaks grouping for a different author', () => {
    const base = Date.parse('2026-03-01T12:00:00Z');
    const prev = indexed({ id: '1', tsMs: base, authorKey: 'u1' });
    const curr = indexed({ id: '2', tsMs: base + 30_000, authorKey: 'u2' });
    expect(shouldGroupMessage(prev, curr)).toBe(false);
  });
});

describe('buildRedactionMap', () => {
  it('maps authors and conversations to stable pseudonyms without leaking real names', () => {
    const data: DcData = {
      kind: 'discordzip',
      message_count: 4,
      channels: {
        dm_1: 1,
        grp_1: 2,
        dm_2: 1,
      },
      channel_names: {
        dm_1: 'Alice',
        grp_1: 'Alice, Bob, Carol',
        dm_2: 'Bob',
      },
      messages: [
        makeMsg({
          id: 'm1',
          channel_id: 'dm_1',
          author: 'Alice',
          username: 'alice_real',
          author_id: 'u1',
          timestamp: '2026-01-03T12:00:00Z',
          content: 'hi',
        }),
        makeMsg({
          id: 'm2',
          channel_id: 'grp_1',
          author: 'Alice',
          username: 'alice_real',
          author_id: 'u1',
          timestamp: '2026-01-02T10:00:00Z',
          content: 'yo',
        }),
        makeMsg({
          id: 'm3',
          channel_id: 'grp_1',
          author: 'Bob',
          username: 'bob_real',
          author_id: 'u2',
          timestamp: '2026-01-02T10:05:00Z',
          content: 'sup',
        }),
        makeMsg({
          id: 'm4',
          channel_id: 'dm_2',
          author: 'Bob',
          username: 'bob_real',
          author_id: 'u2',
          timestamp: '2026-01-01T09:00:00Z',
          content: 'bye',
        }),
      ],
    };

    const idx = buildDiscordIndex(data);
    const redaction = buildRedactionMap(idx);

    const dm1 = redaction.conversation('dm_1');
    const grp1 = redaction.conversation('grp_1');
    const dm2 = redaction.conversation('dm_2');

    expect(dm1?.name).toBe('DM 1');
    expect(grp1?.name).toBe('Group 1');
    expect(dm2?.name).toBe('DM 2');

    const aliceLabel = redaction.authorLabel('u1');
    const bobLabel = redaction.authorLabel('u2');
    expect(aliceLabel).toBe('User 1');
    expect(bobLabel).toBe('User 2');
    expect(redaction.authorInitials('u1')).toBe('U1');
    expect(redaction.authorInitials('u2')).toBe('U2');

    // Consistent across conversations and previews
    expect(dm1?.author).toBe(aliceLabel);
    expect(grp1?.author).toBe(bobLabel);
    expect(dm2?.author).toBe(bobLabel);
    expect(grp1?.participants).toHaveLength(3);
    expect(grp1?.participants[0]).toBe(aliceLabel);
    expect(grp1?.participants[1]).toBe(bobLabel);
    expect(grp1?.participants[2]).toBe('User 3');

    // No real names or usernames leak anywhere in redacted output
    const serialized = JSON.stringify([dm1, grp1, dm2, aliceLabel, bobLabel]);
    expect(serialized).not.toMatch(/alice|bob|carol/i);

    // Unknown keys fall back safely
    expect(redaction.authorLabel('missing')).toBe('User');
    expect(redaction.authorInitials('missing')).toBe('U');
    expect(redaction.conversation('missing')).toBeUndefined();
  });
});
