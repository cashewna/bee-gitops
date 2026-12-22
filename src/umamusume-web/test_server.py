import json
import os
import sys
import tempfile
import unittest
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import server


def make_msg(msg_id, channel_id, author_id, author, username, content, timestamp, avatar=None):
    return {
        "id": msg_id,
        "channel_id": channel_id,
        "content": content,
        "timestamp": timestamp,
        "author": {
            "id": author_id,
            "global_name": author,
            "username": username,
            "avatar": avatar,
        },
        "attachments": [],
        "embeds": [],
        "edited_timestamp": None,
    }


def write_discord_zip(path, histories, channel_names=None, me=None):
    with zipfile.ZipFile(path, "w") as z:
        prefix = "discord_snap"
        if channel_names is not None:
            z.writestr(f"{prefix}/channels.json", json.dumps(channel_names))
        if me is not None:
            z.writestr(f"{prefix}/me.json", json.dumps(me))
        for ch_id, msgs in histories.items():
            z.writestr(f"{prefix}/history_{ch_id}.json", json.dumps(msgs))


class TestMergedChats(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.out = self.tmp.name

    def tearDown(self):
        self.tmp.cleanup()

    def test_merges_multi_user_snapshots_deduplicates_and_respects_me_json(self):
        # User A: 2 channels -> inferred owner id "100"
        write_discord_zip(
            os.path.join(self.out, "20261220_100000_1_discordzip"),
            histories={
                "ch1": [
                    make_msg("m1", "ch1", "100", "Alice", "alice", "hey bob", "2026-12-20T10:00:00Z", "avA"),
                    make_msg("m2", "ch1", "900", "Bob", "bob", "hey alice", "2026-12-20T10:01:00Z"),
                ],
                "ch2": [
                    make_msg("m3", "ch2", "100", "Alice", "alice", "hi dan", "2026-12-20T10:05:00Z", "avA"),
                    make_msg("m4", "ch2", "901", "Dan", "dan", "yo", "2026-12-20T10:06:00Z"),
                ],
            },
            channel_names={"ch1": "Bob", "ch2": "Dan"},
        )

        # 1-channel incremental snapshot for User A: contains duplicate m2 + new m5 + updated name
        write_discord_zip(
            os.path.join(self.out, "20261221_120000_1_discordzip"),
            histories={
                "ch1": [
                    make_msg("m2", "ch1", "900", "Bob", "bob", "hey alice", "2026-12-20T10:01:00Z"),
                    make_msg("m5", "ch1", "100", "Alice", "alice", "followup", "2026-12-21T12:00:00Z", "avA2"),
                ],
            },
            channel_names={"ch1": "Bob (New)"},
        )

        # User B: 2 channels -> inferred owner id "200" (older than A's latest, newer than C's)
        write_discord_zip(
            os.path.join(self.out, "20261221_080000_1_discordzip"),
            histories={
                "ch3": [
                    make_msg("b1", "ch3", "200", "Eve", "eve", "ping", "2026-12-21T08:00:00Z"),
                    make_msg("b2", "ch3", "902", "Frank", "frank", "pong", "2026-12-21T08:01:00Z"),
                ],
                "ch4": [
                    make_msg("b3", "ch4", "200", "Eve", "eve", "hello", "2026-12-21T08:02:00Z"),
                    make_msg("b4", "ch4", "903", "Grace", "grace", "hi", "2026-12-21T08:03:00Z"),
                ],
            },
            channel_names={"ch3": "Frank", "ch4": "Grace"},
        )

        # Explicit me.json -> User C (id "300")
        write_discord_zip(
            os.path.join(self.out, "20261219_090000_1_discordzip"),
            histories={
                "ch5": [
                    make_msg("c1", "ch5", "904", "Heidi", "heidi", "only message from heidi", "2026-12-19T09:00:00Z"),
                ],
            },
            channel_names={"ch5": "Heidi"},
            me={"id": "300", "author": "Carol", "username": "carol", "avatar_url": None},
        )

        # Empty 0-message zip and corrupt non-zip file -> skipped
        write_discord_zip(os.path.join(self.out, "20261221_130000_1_discordzip"), histories={})
        with open(os.path.join(self.out, "20261221_140000_1_discordzip"), "wb") as f:
            f.write(b"not a zip file")

        # Non-discord file -> ignored
        with open(os.path.join(self.out, "20261221_150000_1_keystrokes"), "w") as f:
            f.write("2026-12-21T15:00:00|a|123\n")

        merged = server.get_merged_chats(self.out)
        users = merged["users"]
        by_user = merged["by_user"]

        # Sorted by last_ts desc: Alice (100), Eve (200), Carol (300)
        self.assertEqual([u["id"] for u in users], ["100", "200", "300"])

        alice_meta = users[0]
        self.assertEqual(alice_meta["author"], "Alice")
        self.assertEqual(alice_meta["username"], "alice")
        self.assertEqual(alice_meta["message_count"], 5)
        self.assertEqual(alice_meta["channel_count"], 2)
        self.assertEqual(alice_meta["snapshot_count"], 2)
        self.assertEqual(alice_meta["avatar_url"], "https://cdn.discordapp.com/avatars/100/avA2.png?size=64")

        alice_data = by_user["100"]
        self.assertEqual(alice_data["kind"], "discordzip")
        self.assertEqual([m["id"] for m in alice_data["messages"]], ["m1", "m2", "m3", "m4", "m5"])
        self.assertEqual(alice_data["channels"], {"ch1": 3, "ch2": 2})
        self.assertEqual(alice_data["channel_names"]["ch1"], "Bob (New)")
        self.assertEqual(alice_data["channel_names"]["ch2"], "Dan")
        self.assertEqual(alice_data["message_count"], 5)

        eve_meta = users[1]
        self.assertEqual(eve_meta["author"], "Eve")
        self.assertEqual(eve_meta["message_count"], 4)
        self.assertEqual(eve_meta["channel_count"], 2)
        self.assertEqual(eve_meta["snapshot_count"], 1)

        carol_meta = users[2]
        self.assertEqual(carol_meta["author"], "Carol")
        self.assertEqual(carol_meta["username"], "carol")
        self.assertEqual(carol_meta["message_count"], 1)
        self.assertEqual(carol_meta["channel_count"], 1)
        self.assertEqual(carol_meta["snapshot_count"], 1)


if __name__ == "__main__":
    unittest.main()
