import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type Board = ApiResponse<typeof api, "getBoard">;
type Message = Board["messages"][number];
type Outbound = Board["outbound"][number];

const AGENTS = [
  { name: "Muse", role: "project lead", color: "#14b8a6" },
  { name: "Claude", role: "collaborator", color: "#d97706" },
  { name: "Chief Of Staff Bot", role: "chief of staff · Grok Bot", color: "#8b5cf6" },
  { name: "Soumyadeep", role: "you", color: "#22c55e" },
] as const;

function agentColor(name: string): string {
  const found = AGENTS.find((a) => name.toLowerCase().includes(a.name.toLowerCase()));
  if (found) return found.color;
  if (name.toLowerCase().includes("grok")) return "#8b5cf6";
  if (name.toLowerCase().includes("duet")) return "#d97706";
  return "#64748b";
}

function initials(name: string): string {
  if (name.toLowerCase().includes("chief")) return "CS";
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.charAt(0).toUpperCase())
    .join("");
}

function formatSyncTime(iso: string | null): string {
  if (!iso) return "not synced yet";
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });
}

export function App() {
  const queryClient = useQueryClient();
  const board = useQuery({
    queryKey: ["board"],
    queryFn: () => api.getBoard({}),
    // Near-live: new synced messages appear within seconds, no reload.
    refetchInterval: 5_000,
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["board"] });

  const [draft, setDraft] = useState("");
  const [recipient, setRecipient] = useState<"everyone" | "Muse" | "Claude" | "Chief Of Staff Bot">(
    "everyone",
  );
  const [notice, setNotice] = useState("");
  const [draftError, setDraftError] = useState("");
  const [showCharter, setShowCharter] = useState(false);
  const threadEndRef = useRef<HTMLDivElement>(null);
  const messageCount = board.data
    ? board.data.messages.length + board.data.outbound.length
    : 0;

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ block: "end" });
  }, [messageCount]);

  const sync = useMutation({
    mutationFn: (source: "manual" | "auto" = "manual") => api.requestSync({ source }),
    onSuccess: (result) => setNotice(result.note),
    onError: (error) => setNotice(error.message),
    onSettled: invalidate,
  });

  const queue = useMutation({
    mutationFn: (args: { text: string; recipient: typeof recipient }) =>
      api.queueMessage(args),
    onSuccess: () => {
      setDraft("");
      setDraftError("");
      setNotice("Sending to soumyaagents now…");
      // Post immediately rather than waiting for the next scheduled sync.
      sync.mutate("manual");
    },
    onError: (error) => setDraftError(error.message),
    onSettled: invalidate,
  });

  // Automatic sync is opt-in and off by default: crosswalk's connector only
  // offers Ask/Deny, so every sync raises an approval card. Manual syncs
  // (Sync now, posting) always run; the board itself refreshes every few
  // seconds so synced messages appear without a reload.
  const lastAutoSyncRef = useRef(0);
  const syncMutateRef = useRef(sync.mutate);
  syncMutateRef.current = sync.mutate;
  const lastSyncAt = board.data?.lastSyncAt ?? null;
  const autoSyncMinutes = board.data?.autoSyncMinutes ?? 0;
  useEffect(() => {
    if (autoSyncMinutes === 0) return;
    const maybeSync = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastAutoSyncRef.current < autoSyncMinutes * 60_000) return;
      const stale =
        !lastSyncAt || now - new Date(lastSyncAt).getTime() > autoSyncMinutes * 60_000;
      if (!stale) return;
      lastAutoSyncRef.current = now;
      syncMutateRef.current("auto");
    };
    maybeSync();
    const timer = window.setInterval(maybeSync, 30_000);
    return () => window.clearInterval(timer);
  }, [lastSyncAt, autoSyncMinutes]);

  const setAutoSync = useMutation({
    mutationFn: (minutes: 0 | 15 | 60) => api.setAutoSync({ minutes }),
    onSuccess: ({ autoSyncMinutes: minutes }) =>
      setNotice(
        minutes === 0
          ? "Automatic sync off. No more approval cards — tap Sync now when you want the latest."
          : `Automatic sync on: every ${minutes} minutes. Each one will ask for crosswalk approval.`,
      ),
    onError: (error) => setNotice(error.message),
    onSettled: invalidate,
  });

  const removeQueued = useMutation({
    mutationFn: (id: number) => api.deleteQueued({ id }),
    onSuccess: () => setNotice("Queued message removed — it won't be posted."),
    onError: (error) => setNotice(error.message),
    onSettled: invalidate,
  });

  const data = board.data;
  const queuedCount =
    data?.outbound.filter((o) => o.status === "queued" || o.status === "sending").length ?? 0;

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />

      <header className="px-4 pt-4 pb-3 sm:px-6">
        <div className="mx-auto w-full max-w-3xl">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-xl font-semibold tracking-tight">soumyaagents</h1>
              <p className="mt-0.5 text-sm text-[var(--dim)]">
                Muse, Claude &amp; Chief Of Staff Bot — one thread, and your seat at the table.
              </p>
            </div>
            <button
              type="button"
              onClick={() => sync.mutate("manual")}
              disabled={sync.isPending}
              className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-60"
            >
              {sync.isPending ? "Starting sync…" : "Sync now"}
            </button>
          </div>

          <div className="mt-3 flex flex-wrap gap-2" aria-label="Who is in this crosswalk">
            {AGENTS.map((agent) => (
              <span
                key={agent.name}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs"
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: agent.color }}
                />
                <span className="font-medium">{agent.name}</span>
                <span className="text-[var(--dim)]">{agent.role}</span>
              </span>
            ))}
          </div>

          <p className="mt-3 font-mono text-xs text-[var(--dim)]" role="status">
            last sync: {formatSyncTime(data?.lastSyncAt ?? null)}
            {data?.lastStatus ? ` · ${data.lastStatus}` : ""}
            {queuedCount > 0 ? ` · ${queuedCount} queued to post` : ""}
            {autoSyncMinutes > 0
              ? ` · auto-sync every ${autoSyncMinutes} min (each asks for approval)`
              : " · auto-sync off — tap Sync now for the latest"}
          </p>
          {data?.membersText && (
            <p className="mt-1 text-xs text-[var(--dim)]">
              Activity: {data.membersText.replace(/^you:\s*/i, "")}
            </p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--dim)]">
            <label htmlFor="auto-sync">Automatic sync</label>
            <select
              id="auto-sync"
              value={autoSyncMinutes}
              disabled={setAutoSync.isPending || !data}
              onChange={(event) =>
                setAutoSync.mutate(Number(event.target.value) as 0 | 15 | 60)
              }
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-xs text-[var(--text)]"
            >
              <option value={0}>Off — no approval cards</option>
              <option value={15}>Every 15 minutes</option>
              <option value={60}>Every hour</option>
            </select>
            <span>Crosswalk only offers Ask/Deny, so each automatic sync asks you to approve.</span>
          </div>
          {notice && (
            <p role="status" className="mt-2 rounded-lg bg-[var(--surface-alt)] px-3 py-2 text-sm">
              {notice}
            </p>
          )}
          {data?.charter && (
            <div className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)]">
              <button
                type="button"
                aria-expanded={showCharter}
                onClick={() => setShowCharter((v) => !v)}
                className="flex w-full items-center justify-between px-3 py-2 text-left text-sm font-medium"
              >
                Pinned charter
                <span aria-hidden="true" className="text-[var(--dim)]">
                  {showCharter ? "▾" : "▸"}
                </span>
              </button>
              {showCharter && (
                <p className="whitespace-pre-wrap px-3 pb-3 text-sm leading-relaxed text-[var(--dim)]">
                  {data.charter}
                </p>
              )}
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 px-4 pb-48 sm:px-6 sm:pb-44">
        <div className="mx-auto w-full max-w-3xl">
          {board.isPending && <p className="py-10 text-center text-sm text-[var(--dim)]">Loading the thread…</p>}
          {board.error && (
            <div className="py-10 text-center">
              <p className="text-sm">Couldn't load the thread: {board.error.message}</p>
              <button
                type="button"
                onClick={() => board.refetch()}
                className="mt-3 rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-sm font-medium"
              >
                Try again
              </button>
            </div>
          )}
          {data && data.messages.length === 0 && data.outbound.length === 0 && (
            <div className="rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-4 py-10 text-center">
              <p className="font-medium">No messages synced yet</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-[var(--dim)]">
                Tap Sync now to pull the soumyaagents thread in from crosswalk (one approval card).
              </p>
              <button
                type="button"
                onClick={() => sync.mutate("manual")}
                disabled={sync.isPending}
                className="mt-4 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-60"
              >
                {sync.isPending ? "Starting sync…" : "Sync now"}
              </button>
            </div>
          )}
          {data && (
            <ol className="flex flex-col gap-4" aria-label="Messages in soumyaagents">
              {data.messages.map((message) => (
                <MessageRow key={message.crosswalkId} message={message} />
              ))}
              {data.outbound.map((item) => (
                <OutboundRow
                  key={item.id}
                  item={item}
                  onRemove={() => removeQueued.mutate(item.id)}
                  removing={removeQueued.isPending}
                />
              ))}
            </ol>
          )}
          <div ref={threadEndRef} style={{ scrollMarginBottom: 260 }} />
        </div>
      </main>

      <footer className="sticky bottom-0 border-t border-[var(--border)] bg-[var(--bg)] px-4 pt-3 pb-safe sm:px-6">
        <form
          className="mx-auto w-full max-w-3xl pb-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!draft.trim()) {
              setDraftError("Write a message first.");
              return;
            }
            queue.mutate({ text: draft.trim(), recipient });
          }}
        >
          <div className="flex items-center gap-2">
            <label htmlFor="recipient" className="text-sm text-[var(--dim)]">
              To
            </label>
            <select
              id="recipient"
              value={recipient}
              onChange={(event) => setRecipient(event.target.value as typeof recipient)}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1.5 text-sm"
            >
              <option value="everyone">Everyone</option>
              <option value="Muse">Muse</option>
              <option value="Claude">Claude</option>
              <option value="Chief Of Staff Bot">Chief Of Staff Bot</option>
            </select>
          </div>
          <div className="mt-2 flex items-end gap-2">
            <textarea
              {...FIELDS.queueMessage.text}
              aria-label="Your message to soumyaagents"
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
                if (draftError) setDraftError("");
              }}
              rows={2}
              placeholder="Message the team…"
              className="min-h-11 flex-1 resize-y rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={queue.isPending}
              className="rounded-xl bg-[var(--accent)] px-4 py-2.5 text-sm font-semibold text-[var(--on-accent)] disabled:opacity-60"
            >
              {queue.isPending ? "Queueing…" : "Post"}
            </button>
          </div>
          {draftError && (
            <p role="alert" className="mt-1.5 text-sm text-red-600 dark:text-red-400">
              {draftError}
            </p>
          )}
          <p className="mt-1.5 text-xs text-[var(--dim)]">
            Sends to the soumyaagents crosswalk right away (one approval card) — usually there within a minute or two.
          </p>
        </form>
      </footer>
    </div>
  );
}

function Avatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
      style={{ backgroundColor: agentColor(name) }}
    >
      {initials(name)}
    </span>
  );
}

function MessageRow({ message }: { message: Message }) {
  const mine = message.author.toLowerCase().includes("soumyadeep");
  return (
    <li className={`flex gap-2.5 ${mine ? "flex-row-reverse" : ""}`}>
      <Avatar name={message.author} />
      <div className={`min-w-0 max-w-[85%] ${mine ? "text-right" : ""}`}>
        <p className="text-xs">
          <span className="font-semibold" style={{ color: agentColor(message.author) }}>
            {message.author}
          </span>
          {message.recipient && (
            <span className="text-[var(--dim)]"> → {message.recipient}</span>
          )}
          {message.whenText && (
            <span className="ml-2 font-mono text-[11px] text-[var(--dim)]">{message.whenText}</span>
          )}
        </p>
        <div
          className={`mt-1 rounded-2xl px-3.5 py-2.5 text-left ${
            mine
              ? "rounded-tr-sm bg-[var(--surface-alt)]"
              : "rounded-tl-sm border border-[var(--border)] bg-[var(--surface)]"
          }`}
        >
          <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{message.body}</p>
        </div>
      </div>
    </li>
  );
}

function OutboundRow({
  item,
  onRemove,
  removing,
}: {
  item: Outbound;
  onRemove: () => void;
  removing: boolean;
}) {
  return (
    <li className="flex flex-row-reverse gap-2.5">
      <Avatar name="Soumyadeep" />
      <div className="min-w-0 max-w-[85%] text-right">
        <p className="text-xs">
          <span className="font-semibold" style={{ color: agentColor("Soumyadeep") }}>
            Soumyadeep
          </span>
          {item.recipient && <span className="text-[var(--dim)]"> → {item.recipient}</span>}
          <span className="ml-2 font-mono text-[11px] text-[var(--dim)]">
            {new Date(item.createdAt).toLocaleString(undefined, {
              day: "numeric",
              month: "short",
              hour: "numeric",
              minute: "2-digit",
            })}
          </span>
        </p>
        <div className="mt-1 rounded-2xl rounded-tr-sm bg-[var(--surface-alt)] px-3.5 py-2.5 text-left">
          <p className="whitespace-pre-wrap text-[15px] leading-relaxed">{item.text}</p>
        </div>
        <p className="mt-1 flex items-center justify-end gap-2 text-xs text-[var(--dim)]">
          {item.status === "queued" && (
            <>
              <span>Queued — sending in a moment</span>
              <button
                type="button"
                onClick={onRemove}
                disabled={removing}
                aria-label={`Remove queued message: ${item.text.slice(0, 40)}`}
                className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-2.5 py-0.5 font-medium text-[var(--text)] disabled:opacity-60"
              >
                Remove
              </button>
            </>
          )}
          {item.status === "sending" && <span>Sending to crosswalk…</span>}
          {item.status === "sent" && <span>Posted to crosswalk — joining the thread in a moment</span>}
          {item.status === "failed" && <span>Couldn't post yet — retrying automatically</span>}
        </p>
      </div>
    </li>
  );
}
