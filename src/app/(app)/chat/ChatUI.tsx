"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Avatar } from "@/components/Avatar";
import type { WireMessage } from "@/lib/chat";
import { dateKey, formatTime, shiftDateKey } from "@/lib/time";
import { IconBack, IconSend } from "@/components/icons";

/** WhatsApp-style time for the chat list: "11:48 am" today, "Yesterday" before that. */
function listTime(iso: string) {
  const day = dateKey(new Date(iso));
  const today = dateKey();
  if (day === today) return formatTime(iso);
  return day === shiftDateKey(today, -1) ? "Yesterday" : formatTime(iso);
}

export type Room = { id: string; title: string; subtitle: string; color: string; kind: "team" | "dm" };

const POLL_MS = 3_000;
const SUMMARY_MS = 10_000;

/** Runs `fn` every `ms` while the tab is visible, and right away when it becomes visible again. */
function useVisiblePoll(fn: () => void, ms: number) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    const tick = () => document.visibilityState === "visible" && ref.current();
    const t = setInterval(tick, ms);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [ms]);
}

export function ChatUI({
  me,
  names,
  rooms,
  selected,
  initialMessages,
  initialUnread,
  initialLast,
}: {
  me: { id: string; name: string };
  names: Record<string, string>;
  rooms: Room[];
  selected: string | null;
  initialMessages: WireMessage[];
  initialUnread: Record<string, number>;
  initialLast: Record<string, WireMessage>;
}) {
  const [messages, setMessages] = useState(initialMessages);
  const [unread, setUnread] = useState(initialUnread);
  const [last, setLast] = useState(initialLast);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true); // keep scrolled to the newest message unless the reader scrolled up

  // New room (navigation): reset from the server's data.
  useEffect(() => {
    setMessages(initialMessages);
    setUnread(initialUnread);
    setLast(initialLast);
    stick.current = true;
    setError("");
    window.dispatchEvent(new Event("ec4u:badges"));
  }, [selected, initialMessages, initialUnread, initialLast]);

  useLayoutEffect(() => {
    const el = listRef.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const newest = messages[messages.length - 1]?.at;
  const poll = useCallback(async () => {
    if (!selected) return;
    const q = new URLSearchParams({ room: selected, read: "1", ...(newest ? { after: newest } : {}) });
    const res = await fetch(`/api/chat?${q}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = (await res.json()) as { messages: WireMessage[] };
    if (data.messages.length) {
      setMessages((m) => {
        const seen = new Set(m.map((x) => x.id));
        return [...m, ...data.messages.filter((x) => !seen.has(x.id))];
      });
    }
  }, [selected, newest]);
  useVisiblePoll(poll, POLL_MS);

  useVisiblePoll(async () => {
    const res = await fetch("/api/chat?summary=1", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = (await res.json()) as { unread: Record<string, number>; last: Record<string, WireMessage> };
    const { [selected ?? ""]: _open, ...rest } = data.unread;
    void _open;
    setUnread(rest);
    setLast(data.last);
    window.dispatchEvent(new Event("ec4u:badges"));
  }, SUMMARY_MS);

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    if (!selected || !text.trim() || sending) return;
    setSending(true);
    setError("");
    const res = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ room: selected, text }) }).catch(() => null);
    setSending(false);
    const data = res ? ((await res.json().catch(() => null)) as { ok: boolean; error?: string; message?: WireMessage } | null) : null;
    if (!data?.ok || !data.message) return setError(data?.error ?? "Couldn’t send. Check your connection and try again.");
    stick.current = true;
    setMessages((m) => (m.some((x) => x.id === data.message!.id) ? m : [...m, data.message!]));
    setLast((l) => ({ ...l, [selected]: data.message! }));
    setText("");
  }

  // Team room first, then people with recent messages, then everyone else A–Z.
  const ordered = useMemo(
    () =>
      [...rooms].sort((a, b) => {
        if (a.kind !== b.kind) return a.kind === "team" ? -1 : 1;
        const la = last[a.id]?.at ?? "";
        const lb = last[b.id]?.at ?? "";
        return la === lb ? a.title.localeCompare(b.title) : lb.localeCompare(la);
      }),
    [rooms, last],
  );
  const room = rooms.find((r) => r.id === selected);

  return (
    <div className={`chat ${selected ? "chat-open" : ""}`}>
      <nav className="chat-rooms card" aria-label="Chats">
        <ul>
          {ordered.map((r) => {
            const lm = last[r.id];
            const n = unread[r.id] ?? 0;
            return (
              <li key={r.id}>
                <Link href={`/chat?room=${encodeURIComponent(r.id)}`} className={`chat-room${r.id === selected ? " active" : ""}${n ? " has-unread" : ""}`} aria-current={r.id === selected ? "page" : undefined}>
                  <Avatar name={r.title} color={r.color} size={46} />
                  <span className="chat-row">
                    <span className="chat-row-line">
                      <span className="chat-room-title ellipsis">{r.title}</span>
                      {lm ? <span className="chat-time">{listTime(lm.at)}</span> : null}
                    </span>
                    <span className="chat-row-line">
                      <span className="chat-preview ellipsis">{lm ? `${lm.from === me.id ? "You: " : r.kind === "team" ? `${(names[lm.from] ?? "").split(" ")[0]}: ` : ""}${lm.text}` : r.subtitle}</span>
                      {n ? (
                        <span className="chat-count" aria-label={`${n} unread`}>
                          {n > 99 ? "99+" : n}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <section className="chat-thread card" aria-label={room ? `Chat with ${room.title}` : "Chat"}>
        {room ? (
          <>
            <header className="chat-head">
              <Link href="/chat" className="chat-back" aria-label="Back to chats">
                <IconBack size={22} />
              </Link>
              <Avatar name={room.title} color={room.color} size={38} />
              <div className="grow min0">
                <div className="card-title sm ellipsis">{room.title}</div>
                <div className="small muted">{room.kind === "team" ? "Everyone in your team" : room.subtitle}</div>
              </div>
            </header>
            <div
              ref={listRef}
              className="chat-messages"
              role="log"
              aria-live="polite"
              aria-label="Messages"
              onScroll={(e) => {
                const el = e.currentTarget;
                stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60;
              }}
            >
              {messages.length === 0 ? <p className="empty">No messages in the last 20 hours. Say hi!</p> : null}
              {messages.map((m, i) => {
                const mine = m.from === me.id;
                const showName = !mine && room.kind === "team" && messages[i - 1]?.from !== m.from;
                return (
                  <div key={m.id} className={mine ? "msg msg-mine" : "msg"}>
                    {showName ? <div className="msg-name">{names[m.from] ?? "Unknown"}</div> : null}
                    <div className="msg-bubble">
                      {m.text}
                      <span className="msg-time">{formatTime(m.at)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
            <form className="chat-compose" onSubmit={send}>
              <label htmlFor="chat-text" className="sr-only">
                Message
              </label>
              <textarea
                id="chat-text"
                className="input chat-input"
                rows={1}
                maxLength={1000}
                value={text}
                placeholder={`Message ${room.kind === "team" ? room.title : room.title.split(" ")[0]}`}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void send();
                  }
                }}
              />
              <button type="submit" className="btn chat-send" disabled={sending || !text.trim()} aria-label={sending ? "Sending" : "Send"}>
                <IconSend size={20} />
                <span className="chat-send-text">{sending ? "Sending…" : "Send"}</span>
              </button>
            </form>
            {error ? (
              <p className="form-error small" role="alert">
                {error}
              </p>
            ) : (
              <p className="small muted chat-hint">Enter to send · Shift+Enter for a new line · messages disappear after 20 hours</p>
            )}
          </>
        ) : (
          <p className="empty">Pick your team chat or a person on the left.</p>
        )}
      </section>
    </div>
  );
}
