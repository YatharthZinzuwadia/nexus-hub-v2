"use client";

/**
 * CO_PILOT: the chat. Your messages sit on the right as small boards; answers
 * are plain text wired to the chip that wrote them. The box you type in is
 * the red plate and stays in reach at the bottom.
 */

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowUp, Copy, Download, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useChatbot } from "../../../hooks/useChatbot";
import { CoPilotIcon } from "../ui/icons";
import { PageHeader } from "../ui/kit";

const LIMIT = 4000;

export default function CoPilot() {
  const [input, setInput] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const { messages, conversationId, isLoading, error, sendMessage, clearConversation } = useChatbot({
    onError: (err) => console.error("Chatbot error:", err),
  });

  // Follow the conversation, but leave the greeting at the top of the page
  useEffect(() => {
    if (messages.length > 2) end.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  const send = async () => {
    if (!input.trim() || isLoading) return;
    await sendMessage(input);
    setInput("");
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void send();
    }
  };

  const save = (id: string, content: string) => {
    const url = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `nexushub-answer-${id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="page flex min-h-[calc(100dvh-150px)] max-w-[920px] flex-col md:min-h-[calc(100dvh-92px)]">
      <PageHeader
        title="CO_PILOT"
        path="Ask about your code, your projects or anything you're stuck on."
        actions={
          conversationId && (
            <button type="button" className="btn btn-secondary" onClick={clearConversation}>
              <RefreshCw aria-hidden /> Start over
            </button>
          )
        }
      />

      <ol className="flex-1 space-y-8 pb-8" aria-live="polite">
        {messages.map((m) =>
          m.role === "user" ? (
            <li key={m.id} className="flex justify-end">
              <div className="panel-raised max-w-[85%] px-5 py-3.5">
                <span className="sr-only">You: </span>
                <p className="whitespace-pre-wrap break-words text-ink">{m.content}</p>
              </div>
            </li>
          ) : m.role === "system" ? (
            <li key={m.id} className="text-ink-2">
              {m.content}
            </li>
          ) : (
            <li key={m.id} className="flex gap-4 sm:gap-5">
              <span className="plate grid h-10 w-10 shrink-0 place-items-center [--cut:9px]" aria-hidden>
                <CoPilotIcon width={22} height={22} />
              </span>
              <div className="min-w-0 flex-1 pt-1.5">
                <span className="sr-only">Co-Pilot: </span>
                {m.isLoading ? (
                  <Working />
                ) : (
                  <>
                    <p className="max-w-[68ch] whitespace-pre-wrap break-words text-[17px] leading-relaxed text-ink">{m.content}</p>
                    <div className="-ml-3 mt-1.5 flex gap-1">
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => void navigator.clipboard.writeText(m.content).then(() => toast.success("Copied"))}
                      >
                        <Copy aria-hidden /> Copy
                      </button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => save(m.id, m.content)}>
                        <Download aria-hidden /> Save
                      </button>
                    </div>
                  </>
                )}
              </div>
            </li>
          ),
        )}
        {error && (
          <li role="alert" className="panel p-5">
            <p className="font-semibold text-ink">The assistant didn&apos;t answer.</p>
            <p className="mt-1 text-ink-2">Check your connection, then try again.</p>
            <button type="button" className="btn btn-secondary mt-4" onClick={() => window.location.reload()}>
              <RefreshCw aria-hidden /> Reload
            </button>
          </li>
        )}
      </ol>

      <form
        data-build
        className="plate sticky bottom-[calc(var(--tabbar-h)+12px)] z-10 flex items-end gap-3 p-3 pl-5 shadow-[var(--elevation-3)] md:bottom-6"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label htmlFor="ask" className="sr-only">
          Your message
        </label>
        <textarea
          id="ask"
          value={input}
          onChange={(e) => setInput(e.target.value.slice(0, LIMIT))}
          onKeyDown={onKeyDown}
          placeholder="Ask anything"
          rows={1}
          className="max-h-52 min-h-11 flex-1 resize-none bg-transparent py-2 text-[17px] text-plate-ink outline-none [field-sizing:content] placeholder:text-plate-ink-2"
        />
        {/* The limit only matters once it is close */}
        {input.length > LIMIT - 500 && <span className="pb-2.5 text-[15px] tabular-nums text-plate-ink-2">{LIMIT - input.length}</span>}
        <button type="submit" className="btn btn-primary btn-icon" disabled={!input.trim() || isLoading} aria-label="Send">
          {isLoading ? <Loader2 className="animate-spin" /> : <ArrowUp />}
        </button>
      </form>
      <div ref={end} className="h-px scroll-mb-40" />
    </div>
  );
}

/** Waiting for the answer: current runs along one trace. */
function Working() {
  return (
    <div role="status" className="flex h-7 items-center gap-3 text-ink-2">
      <svg width="96" height="16" viewBox="0 0 96 16" fill="none" aria-hidden>
        <path d="M2 12H34L44 4H94" stroke="var(--line-strong)" strokeWidth="2.5" />
        <path d="M2 12H34L44 4H94" stroke="var(--signal)" strokeWidth="2.5" pathLength={100} className="current" />
      </svg>
      Thinking
    </div>
  );
}
