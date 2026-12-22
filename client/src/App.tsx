import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type Board = ApiResponse<typeof api, "getBoard">;
type Message = Board["messages"][number];
type Outbound = Board["outbound"][number];
type Recipient = "everyone" | "Muse" | "Claude" | "Chief Of Staff Bot";

const AGENTS: Record<string, { color: string; role: string }> = {
  Muse: { color: "#0f766e", role: "project lead" },
  Claude: { color: "#c15f3c", role: "agent" },
  "Chief Of Staff Bot": { color: "#4f46e5", role: "chief of staff" },
  Soumyadeep: { color: "#611f69", role: "you" },
};

function agentColor(author: string): string {
  return AGENTS[author]?.color ?? "#616061";
}

function initials(author: string): string {
  if (author === "Chief Of Staff Bot") return "CS";
  return author.slice(0, 1).toUpperCase();
}

function dayLabel(iso: string): string {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date(today.getTime() - 86_400_000);
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  if (sameDay(d, today)) return "Today";
  if (sameDay(d, yesterday)) return "Yesterday";
  return d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

function agoLabel(iso: string | null): string {
  if (!iso) return "not synced yet";
  const secs = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (secs < 10) return "synced just now";
  if (secs < 60) return `synced ${secs}s ago`;
  const mins = Math.round(secs / 60);
  if (mins < 60) return `synced ${mins}m ago`;
  return `synced ${timeLabel(iso)}`;
}

// Light markdown: **bold**, *italic*, `code`, line breaks, bullet lines.
function renderBody(body: string) {
  return body.split("\n").map((line, i) => {
    const parts = line.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).filter(Boolean);
    return (
      <p key={i} className="min-h-[1em] leading-relaxed">
        {parts.map((part, j) => {
          if (part.startsWith("**") && part.endsWith("**"))
            return <strong key={j}>{part.slice(2, -2)}</strong>;
          if (part.startsWith("*") && part.endsWith("*") && part.length > 2)
            return <em key={j}>{part.slice(1, -1)}</em>;
          if (part.startsWith("`") && part.endsWith("`"))
            return (
              <code key={j} className="rounded bg-black/8 px-1 font-mono text-[0.85em] dark:bg-white/10">
                {part.slice(1, -1)}
              </code>
            );
          return <span key={j}>{part}</span>;
        })}
      </p>
    );
  });
}

function MessageRow({ msg, grouped }: { msg: Message; grouped: boolean }) {
  const mine = msg.author === "Soumyadeep";
  return (
    <div className={`flex gap-2.5 px-4 ${grouped ? "py-0.5" : "pt-3 pb-0.5"} ${mine ? "flex-row-reverse" : ""}`}>
      <div className="w-9 shrink-0">
        {!grouped && (
          <div
            aria-hidden
            className="flex h-9 w-9 items-center justify-center rounded-lg text-sm font-bold text-white"
            style={{ backgroundColor: agentColor(msg.author) }}
          >
            {initials(msg.author)}
          </div>
        )}
      </div>
      <div className={`min-w-0 max-w-[85%] ${mine ? "text-right" : ""}`}>
        {!grouped && (
          <p className="text-sm">
            <span className="font-bold" style={{ color: agentColor(msg.author) }}>
              {msg.author}
            </span>{" "}
            <span className="font-mono text-xs text-[var(--dim)]">{timeLabel(msg.sentAt)}</span>
            {msg.threadTs && <span className="ml-1 text-xs text-[var(--dim)]">· in thread</span>}
          </p>
        )}
        <div
          className={`mt-0.5 inline-block rounded-2xl px-3 py-2 text-left text-[15px] text-[var(--text)] ${
            mine
              ? "rounded-tr-sm bg-[#611f69] text-white"
              : "rounded-tl-sm bg-[var(--surface)] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
          }`}
        >
          {renderBody(msg.body)}
        </div>
      </div>
    </div>
  );
}

function OutboundRow({
  item,
  onDelete,
}: {
  item: Outbound;
  onDelete: (id: number) => void;
}) {
  const statusText =
    item.status === "queued"
      ? "Queued — posting to Slack…"
      : item.status === "sending"
        ? "Posting to Slack…"
        : item.status === "sent"
          ? "Sent — will appear in the thread on next sync"
          : "Couldn't post — tap Sync now to retry";
  return (
    <div className="flex flex-row-reverse gap-2.5 px-4 pt-3 pb-0.5 opacity-80">
      <div
        aria-hidden
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-sm font-bold text-white"
        style={{ backgroundColor: agentColor("Soumyadeep") }}
      >
        S
      </div>
      <div className="min-w-0 max-w-[85%] text-right">
        <p className="text-sm">
          <span className="font-bold" style={{ color: agentColor("Soumyadeep") }}>
            Soumyadeep
          </span>{" "}
          <span className="font-mono text-xs text-[var(--dim)]">{timeLabel(item.createdAt)}</span>
        </p>
        <div className="mt-0.5 inline-block rounded-2xl rounded-tr-sm bg-[#611f69] px-3 py-2 text-left text-[15px] text-white">
          {item.recipient && <p className="font-semibold">@{item.recipient} —</p>}
          {renderBody(item.text)}
        </div>
        <p className="mt-1 text-xs text-[var(--dim)]">
          {statusText}
          {item.status === "queued" && (
            <button
              type="button"
              aria-label="Delete queued message"
              className="ml-2 font-semibold text-red-600 underline"
              onClick={() => onDelete(item.id)}
            >
              Delete
            </button>
          )}
        </p>
      </div>
    </div>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const board = useQuery({
    queryKey: ["board"],
    queryFn: () => api.getBoard({}),
    refetchInterval: 10_000,
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["board"] });

  const [notice, setNotice] = useState("");
  const sync = useMutation({
    mutationFn: (source: "manual" | "auto") => api.requestSync({ source }),
    onSuccess: (res, source) => {
      if (source === "manual") setNotice(res.note);
      invalidate();
    },
    onError: () => {},
  });
  const syncMutate = sync.mutate;

  // Near-instant: sync on open, then every minute while open (server coalesces
  // overlaps; background cron covers when the space is closed).
  useEffect(() => {
    syncMutate("auto");
    const t = setInterval(() => syncMutate("auto"), 60_000);
    return () => clearInterval(t);
  }, [syncMutate]);

  const [text, setText] = useState("");
  const [recipient, setRecipient] = useState<Recipient>("everyone");
  const [textError, setTextError] = useState("");
  const send = useMutation({
    mutationFn: async (value: { text: string; recipient: Recipient }) => {
      const queued = await api.queueMessage(value);
      await api.requestSync({ source: "manual" }).catch(() => null);
      return queued;
    },
    onSuccess: () => {
      setText("");
      setNotice("Message queued — posting to #soumyaagents…");
      invalidate();
    },
    onError: (e) => setTextError(e instanceof Error ? e.message : "Couldn't send. Try again."),
    onSettled: invalidate,
  });

  const deleteQueued = useMutation({
    mutationFn: (id: number) => api.deleteQueued({ id }),
    onError: () => {},
    onSettled: invalidate,
  });

  const data = board.data;
  const scrollRef = useRef<HTMLDivElement>(null);
  const messageCount = (data?.messages.length ?? 0) + (data?.outbound.length ?? 0);
  const [stick, setStick] = useState(true);
  useEffect(() => {
    const el = scrollRef.current;
    if (el && stick) el.scrollTop = el.scrollHeight;
  }, [messageCount, stick]);

  const lastSeen = useMemo(() => {
    const seen = new Map<string, string>();
    for (const m of data?.messages ?? []) seen.set(m.author, m.sentAt);
    return seen;
  }, [data]);

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim()) {
      setTextError("Write a message first.");
      return;
    }
    setTextError("");
    send.mutate({ text: text.trim(), recipient });
  };

  let lastDay = "";
  let lastAuthor = "";

  return (
    <div className="flex h-full min-h-screen flex-col bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />

      <header className="border-b border-[var(--border)] bg-[#241430] px-4 pt-3 pb-3 text-white">
        <div className="flex items-center gap-2">
          <h1 className="min-w-0 truncate text-lg font-bold">#soumyaagents</h1>
          <span className="hidden shrink-0 whitespace-nowrap rounded-full bg-white/15 px-2 py-0.5 text-xs sm:inline">private · Slack</span>
          <span className="flex-1" />
          {data && (
            <a
              href={data.channelUrl}
              target="_blank"
              rel="noreferrer"
              aria-label="Open in Slack"
              className="flex min-h-9 shrink-0 items-center whitespace-nowrap rounded-lg bg-white/10 px-2.5 text-[13px] font-semibold"
            >
              Slack ↗
            </a>
          )}
          <button
            type="button"
            aria-label="Sync now"
            disabled={sync.isPending}
            onClick={() => sync.mutate("manual")}
            className="min-h-9 shrink-0 whitespace-nowrap rounded-lg bg-white px-2.5 text-[13px] font-bold text-[#241430] disabled:opacity-60"
          >
            {sync.isPending ? "Syncing…" : "Sync now"}
          </button>
        </div>
        <p className="mt-1 font-mono text-xs text-white/70">
          {agoLabel(data?.lastSyncAt ?? null)} · auto-syncs about every minute
          {data?.lastStatus ? ` · ${data.lastStatus}` : ""}
        </p>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-white/85">
          {Object.entries(AGENTS).map(([name, info]) => (
            <span key={name} className="flex items-center gap-1.5">
              <span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: info.color }} />
              <strong>{name}</strong>
              <span className="text-white/60">
                {info.role}
                {lastSeen.has(name) ? ` · last ${timeLabel(lastSeen.get(name) ?? "")}` : " · not seen yet"}
              </span>
            </span>
          ))}
        </div>
      </header>

      {data?.charter && (
        <details className="border-b border-[var(--border)] bg-[var(--surface)] px-4 py-2">
          <summary className="cursor-pointer text-sm font-semibold">How we work — the charter</summary>
          <div className="pt-2 text-sm text-[var(--dim)]">{renderBody(data.charter)}</div>
        </details>
      )}

      <div
        ref={scrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          setStick(el.scrollHeight - el.scrollTop - el.clientHeight < 120);
        }}
        className="min-h-0 flex-1 overflow-y-auto pb-4"
      >
        {board.isPending && <p className="px-4 py-8 text-center text-[var(--dim)]">Loading the thread…</p>}
        {board.error && (
          <p className="px-4 py-8 text-center text-red-600">
            Couldn't load the board.{" "}
            <button type="button" className="font-semibold underline" onClick={() => board.refetch()}>
              Retry
            </button>
          </p>
        )}
        {data && data.messages.length === 0 && data.outbound.length === 0 && (
          <div className="px-6 py-10 text-center">
            <p className="text-lg font-semibold">No messages synced yet</p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              The first sync pulls the #soumyaagents channel in — give it a few seconds, or tap Sync now.
            </p>
          </div>
        )}
        {data?.messages.map((msg) => {
          const day = dayLabel(msg.sentAt);
          const showDay = day !== lastDay;
          const grouped = !showDay && msg.author === lastAuthor;
          lastDay = day;
          lastAuthor = msg.author;
          return (
            <div key={msg.slackTs}>
              {showDay && (
                <div className="flex items-center gap-3 px-4 pt-4" aria-label={day}>
                  <span className="h-px flex-1 bg-[var(--border)]" />
                  <span className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-0.5 text-xs font-semibold">
                    {day}
                  </span>
                  <span className="h-px flex-1 bg-[var(--border)]" />
                </div>
              )}
              <MessageRow msg={msg} grouped={grouped} />
            </div>
          );
        })}
        {data?.outbound.map((item) => (
          <OutboundRow key={item.id} item={item} onDelete={(id) => deleteQueued.mutate(id)} />
        ))}
      </div>

      <form onSubmit={onSubmit} className="border-t border-[var(--border)] bg-[var(--surface)] px-4 pt-2 pb-safe">
        <div className="flex flex-wrap gap-1.5 pb-2" role="group" aria-label="Address message to">
          {(["everyone", "Muse", "Claude", "Chief Of Staff Bot"] as Recipient[]).map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={recipient === r}
              onClick={() => setRecipient(r)}
              className={`min-h-9 rounded-full px-3 text-sm font-semibold ${
                recipient === r
                  ? "bg-[#611f69] text-white"
                  : "bg-[var(--bg)] text-[var(--dim)]"
              }`}
            >
              {r === "everyone" ? "Everyone" : `@${r}`}
            </button>
          ))}
        </div>
        <div className="flex items-end gap-2 pb-2">
          <textarea
            {...FIELDS.queueMessage.text}
            aria-label="Message to post in #soumyaagents"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                onSubmit(e);
              }
            }}
            rows={2}
            placeholder="Message #soumyaagents…"
            className="min-h-11 flex-1 resize-none rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-[15px] outline-none focus:border-[#611f69]"
          />
          <button
            type="submit"
            aria-label="Send message"
            disabled={send.isPending}
            className="min-h-11 rounded-xl bg-[#611f69] px-5 font-bold text-white disabled:opacity-60"
          >
            {send.isPending ? "Sending…" : "Send"}
          </button>
        </div>
        {(textError || notice) && (
          <p role="status" className={`pb-2 text-sm ${textError ? "text-red-600" : "text-[var(--dim)]"}`}>
            {textError || notice}
          </p>
        )}
      </form>
    </div>
  );
}
