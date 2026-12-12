"use client";

import React, { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Mic,
  MicOff,
  PhoneOff,
  PhoneCall,
  Volume2,
  ArrowLeft,
  Loader2,
} from "lucide-react";
import type { BoardState, Executive } from "@/lib/types";

interface SpeechRecognitionEventLike {
  results: {
    [index: number]: {
      isFinal: boolean;
      [subIndex: number]: { transcript: string };
    };
    length: number;
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function LiveCallInner() {
  const searchParams = useSearchParams();
  const execParam = searchParams.get("exec") || "ceo";

  const [state, setState] = useState<BoardState | null>(null);
  const [exec, setExec] = useState<Executive | null>(null);
  const [callActive, setCallActive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [status, setStatus] = useState<"idle" | "speaking" | "listening" | "thinking">("idle");
  const [transcriptLog, setTranscriptLog] = useState<Array<{ who: string; text: string }>>([]);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const callActiveRef = useRef(false);
  const mutedRef = useRef(false);
  const busyRef = useRef(false);

  useEffect(() => {
    fetch("/api/board", { cache: "no-store" })
      .then((r) => r.json())
      .then((data: BoardState) => {
        setState(data);
        const found =
          data.executives.find((e) => e.id === execParam) ?? data.executives[0];
        setExec(found ?? null);
      })
      .catch(() => {});
  }, [execParam]);

  const speakText = useCallback((text: string): Promise<void> => {
    return new Promise((resolve) => {
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        resolve();
        return;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.03;
      utter.pitch = 1.0;
      setStatus("speaking");
      utter.onend = () => resolve();
      utter.onerror = () => resolve();
      window.speechSynthesis.speak(utter);
    });
  }, []);

  const startListening = useCallback(() => {
    if (!callActiveRef.current || mutedRef.current || busyRef.current) return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      setStatus("idle");
      return;
    }

    const rec = new Rec();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = "en-US";
    recognitionRef.current = rec;
    setStatus("listening");

    rec.onresult = async (ev) => {
      const last = ev.results[ev.results.length - 1];
      const spoken = last?.[0]?.transcript?.trim();
      if (!spoken || !callActiveRef.current) return;

      busyRef.current = true;
      setStatus("thinking");
      setTranscriptLog((prev) => [...prev, { who: "You", text: spoken }]);

      try {
        const res = await fetch("/api/board/command", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: spoken,
            targetExecutiveId: execParam === "ceo" ? undefined : execParam,
            channel: "boardroom",
          }),
        });
        const data = await res.json();
        const msgs = (data.messages ?? []) as Array<{
          senderType: string;
          executiveRole?: string;
          content: string;
        }>;
        const execReplies = msgs.filter((m) => m.senderType === "executive");
        const replyText =
          execReplies.map((m) => `${m.executiveRole}: ${m.content}`).join(" ") ||
          "Done. I have updated the boardroom.";

        setTranscriptLog((prev) => [
          ...prev,
          { who: execReplies[0]?.executiveRole ?? "Board", text: replyText },
        ]);
        await speakText(replyText);
      } catch {
        await speakText("Sorry, I hit a network hiccup. Please repeat that.");
      } finally {
        busyRef.current = false;
        if (callActiveRef.current && !mutedRef.current) {
          startListening();
        } else {
          setStatus("idle");
        }
      }
    };

    rec.onerror = () => {
      if (callActiveRef.current && !mutedRef.current && !busyRef.current) {
        setTimeout(() => startListening(), 600);
      }
    };

    rec.onend = () => {
      if (callActiveRef.current && !mutedRef.current && !busyRef.current) {
        setTimeout(() => startListening(), 300);
      }
    };

    try {
      rec.start();
    } catch {
      // Ignore already-started race
    }
  }, [execParam, speakText]);

  const handleStartCall = async () => {
    if (!state || !exec) return;
    callActiveRef.current = true;
    setCallActive(true);

    const pendingCount = state.proposals.filter((p) => p.status === "pending").length;
    const recentIdeas = (state.ideas ?? [])
      .slice(0, 2)
      .map((i) => i.refinedTitle)
      .join(", ");

    const intro = `Hi ${state.settings.founderName}, this is ${exec.name}, your ${exec.role} at ${state.settings.companyName}. You have ${pendingCount} pending approval${pendingCount === 1 ? "" : "s"} in your decision queue.${recentIdeas ? ` Latest verified ideas include ${recentIdeas}.` : ""} What would you like us to handle?`;

    setTranscriptLog([{ who: exec.role, text: intro }]);
    await speakText(intro);
    startListening();
  };

  const handleEndCall = () => {
    callActiveRef.current = false;
    setCallActive(false);
    setStatus("idle");
    recognitionRef.current?.stop();
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  };

  const toggleMute = () => {
    const next = !muted;
    mutedRef.current = next;
    setMuted(next);
    if (next) {
      recognitionRef.current?.stop();
      setStatus("idle");
    } else if (callActiveRef.current && !busyRef.current) {
      startListening();
    }
  };

  return (
    <div className="min-h-screen bg-[#07090e] text-zinc-100 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-lg rounded-3xl border border-white/[0.08] bg-[#0b0e16] p-6 shadow-2xl space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Boardroom
          </Link>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
            Free Zero-Key Voice
          </span>
        </div>

        <div className="flex flex-col items-center text-center space-y-3 py-2">
          <div
            className={`flex h-20 w-20 items-center justify-center rounded-full text-xl font-bold border-2 transition-all ${
              status === "speaking"
                ? "border-emerald-400 shadow-lg shadow-emerald-500/30 scale-105"
                : status === "listening"
                  ? "border-indigo-400 shadow-lg shadow-indigo-500/30 animate-pulse"
                  : "border-white/15"
            }`}
            style={{
              backgroundColor: `${exec?.avatarColor ?? "#6366f1"}25`,
              color: exec?.avatarColor ?? "#818cf8",
            }}
          >
            {exec?.role ?? "CEO"}
          </div>
          <div>
            <h1 className="text-lg font-semibold text-zinc-100">
              {exec ? `${exec.name} · ${exec.title}` : "Executive Briefing Call"}
            </h1>
            <p className="text-xs text-zinc-400 mt-0.5">
              {status === "speaking"
                ? "Speaking briefing..."
                : status === "listening"
                  ? "Listening to you..."
                  : status === "thinking"
                    ? "Coordinating with boardroom..."
                    : callActive
                      ? "Connected"
                      : "Ready to start live voice briefing"}
            </p>
          </div>
        </div>

        {transcriptLog.length > 0 && (
          <div className="max-h-56 overflow-y-auto rounded-2xl border border-white/[0.06] bg-[#07090e] p-3.5 space-y-2.5 text-xs">
            {transcriptLog.map((item, idx) => (
              <div key={idx}>
                <span className="font-semibold text-indigo-300">{item.who}: </span>
                <span className="text-zinc-300">{item.text}</span>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-center gap-3">
          {!callActive ? (
            <button
              type="button"
              disabled={!exec}
              onClick={handleStartCall}
              className="inline-flex items-center gap-2 rounded-2xl bg-emerald-500 px-6 py-3 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors disabled:opacity-50"
            >
              {!exec ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PhoneCall className="h-4 w-4" />
              )}
              Start Live Briefing Call
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={toggleMute}
                className={`inline-flex items-center gap-2 rounded-2xl border px-4 py-3 text-xs font-semibold transition-colors ${
                  muted
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                    : "border-white/10 bg-white/[0.05] text-zinc-200 hover:bg-white/[0.1]"
                }`}
              >
                {muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {muted ? "Unmute" : "Mute"}
              </button>
              <div className="inline-flex items-center gap-1.5 rounded-2xl border border-white/[0.06] bg-white/[0.03] px-3 py-3 text-xs text-zinc-400">
                <Volume2 className="h-4 w-4 text-emerald-400" />
                <span className="capitalize">{status}</span>
              </div>
              <button
                type="button"
                onClick={handleEndCall}
                className="inline-flex items-center gap-2 rounded-2xl bg-rose-500 px-5 py-3 text-xs font-semibold text-white hover:bg-rose-400 transition-colors"
              >
                <PhoneOff className="h-4 w-4" />
                End Call
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LiveCallPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#07090e] flex items-center justify-center text-zinc-400 text-xs">
          Loading voice call room...
        </div>
      }
    >
      <LiveCallInner />
    </Suspense>
  );
}
