import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { Button } from "./ui";

type Lang = "en-IN" | "ta-IN";
type Phase = "idle" | "listening" | "thinking" | "confirm" | "unsupported" | "denied" | "error";

interface SR {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
}

const T = {
  "en-IN": {
    hello: "Say “emergency”, “find donors”, “my requests”, “availability” or “groups”.",
    confirm: "Do you want to start an emergency blood request now?",
    unknown: "Sorry, I didn't catch that. Try saying emergency or find donors.",
    going: (p: string) => `Opening ${p}.`,
    cancelled: "Okay, I won't start a request.",
  },
  "ta-IN": {
    hello: "“அவசரம்”, “கொடையாளர்”, “என் கோரிக்கைகள்”, “கிடைக்கும் நாட்கள்” அல்லது “குழுக்கள்” என்று சொல்லுங்கள்.",
    confirm: "இப்போது அவசர இரத்த கோரிக்கையைத் தொடங்கவா?",
    unknown: "மன்னிக்கவும், புரியவில்லை. “அவசரம்” அல்லது “கொடையாளர்” என்று சொல்லுங்கள்.",
    going: (p: string) => `${p} திறக்கிறது.`,
    cancelled: "சரி, கோரிக்கை தொடங்கவில்லை.",
  },
} as const;

const ROUTES = [
  { re: /(donor|find|nearby|கொடையாளர்|தானம்|அருகில்)/i, to: "/donors", en: "Find Donors", ta: "கொடையாளர் தேடல்" },
  { re: /(status|my request|requests|கோரிக்கை)/i, to: "/requests", en: "Requests", ta: "கோரிக்கைகள்" },
  { re: /(availab|calendar|schedule|கிடைக்கும்|நாட்காட்டி)/i, to: "/availability", en: "Availability", ta: "கிடைக்கும் நாட்கள்" },
  { re: /(group|communit|சமூக|குழு)/i, to: "/communities", en: "Communities", ta: "குழுக்கள்" },
  { re: /(profile|certificate|சுயவிவரம்|சான்றிதழ்)/i, to: "/profile", en: "Profile", ta: "சுயவிவரம்" },
] as const;
const EMERGENCY = /(emergency|urgent|need blood|blood request|request blood|அவசர|இரத்தம் தேவை|ரத்தம்)/i;

function speak(text: string, lang: Lang) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang;
  const v = window.speechSynthesis.getVoices().find((x) => x.lang.startsWith(lang.slice(0, 2)));
  if (v) u.voice = v;
  window.speechSynthesis.speak(u);
}

export function VoiceAssistant({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [lang, setLang] = useState<Lang>("en-IN");
  const [phase, setPhase] = useState<Phase>("idle");
  const [heard, setHeard] = useState("");
  const [reply, setReply] = useState<string>(T["en-IN"].hello);
  const rec = useRef<SR | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) {
      rec.current?.stop();
      if (typeof window !== "undefined") window.speechSynthesis?.cancel();
      return;
    }
    const Ctor = (window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => SR }).webkitSpeechRecognition;
    if (!Ctor) setPhase("unsupported");
    else setPhase("idle");
    setReply(T[lang].hello);
    setHeard("");
  }, [open, lang]);

  function respond(text: string) {
    setReply(text);
    speak(text, lang);
  }

  function handle(transcript: string) {
    setHeard(transcript);
    if (EMERGENCY.test(transcript)) {
      setPhase("confirm");
      respond(T[lang].confirm);
      return;
    }
    const r = ROUTES.find((x) => x.re.test(transcript));
    if (r) {
      respond(T[lang].going(lang === "en-IN" ? r.en : r.ta));
      setPhase("idle");
      onClose();
      void navigate({ to: r.to });
      return;
    }
    setPhase("idle");
    respond(T[lang].unknown);
  }

  function toggleMic() {
    if (phase === "listening") {
      rec.current?.stop();
      return;
    }
    const W = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const Ctor = W.SpeechRecognition ?? W.webkitSpeechRecognition;
    if (!Ctor) return setPhase("unsupported");
    const r = new Ctor();
    r.lang = lang;
    r.interimResults = true;
    r.continuous = false;
    let finalText = "";
    r.onresult = (e) => {
      const parts = Array.from(e.results);
      const text = parts.map((p) => p[0]?.transcript ?? "").join(" ");
      setHeard(text);
      if (parts.some((p) => p.isFinal)) finalText = text;
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") setPhase("denied");
      else if (e.error !== "no-speech" && e.error !== "aborted") setPhase("error");
    };
    r.onend = () => {
      setPhase((p) => (p === "listening" ? "thinking" : p));
      if (finalText) handle(finalText);
      else setPhase((p) => (p === "thinking" ? "idle" : p));
    };
    rec.current = r;
    window.speechSynthesis?.cancel();
    setPhase("listening");
    r.start();
  }

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-secondary/40 sm:items-center" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Voice assistant"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[480px] rounded-t-[24px] border border-border bg-background p-5 pb-8 sm:rounded-[24px]"
      >
        <div className="flex items-center justify-between">
          <h2 className="font-display text-[22px] font-bold">Voice assistant</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-10 w-10 place-items-center rounded-full border border-border bg-card">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </div>
        <div className="mt-4 grid grid-cols-2 rounded-full border border-border bg-card p-1">
          {(["en-IN", "ta-IN"] as Lang[]).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLang(l)}
              className={cn("h-10 rounded-full text-[14px] font-semibold", lang === l ? "bg-secondary text-secondary-foreground" : "text-muted-foreground")}
            >
              {l === "en-IN" ? "English" : "தமிழ்"}
            </button>
          ))}
        </div>

        <div className="mt-5 space-y-3">
          {heard && (
            <div className="ml-auto max-w-[80%] rounded-[20px] rounded-br-[6px] bg-primary px-4 py-3 text-[14px] leading-[21px] text-primary-foreground">{heard}</div>
          )}
          <div className="mr-auto max-w-[85%] rounded-[20px] rounded-bl-[6px] border border-border bg-card px-4 py-3 text-[14px] leading-[21px]">
            <p>
              {phase === "unsupported"
                ? "Voice commands aren't supported in this browser. Try Chrome or Edge."
                : phase === "denied"
                  ? "Microphone access is blocked. Allow the microphone in your browser settings, then try again."
                  : phase === "error"
                    ? "Something went wrong while listening. Tap the microphone to try again."
                    : reply}
            </p>
            <p className="mt-1 text-[12px] text-muted-foreground">
              {phase === "listening" ? "Listening…" : phase === "thinking" ? "Understanding…" : lang === "en-IN" ? "English" : "Tamil"}
            </p>
          </div>
        </div>

        {phase === "confirm" ? (
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Button
              variant="secondary"
              onClick={() => {
                setPhase("idle");
                respond(T[lang].cancelled);
              }}
            >
              Not now
            </Button>
            <Button
              onClick={() => {
                onClose();
                void navigate({ to: "/request" });
              }}
            >
              Yes, start request
            </Button>
          </div>
        ) : (
          <div className="mt-6 flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={toggleMic}
              disabled={phase === "unsupported"}
              aria-pressed={phase === "listening"}
              aria-label={phase === "listening" ? "Stop listening" : "Start listening"}
              className={cn(
                "grid h-16 w-16 place-items-center rounded-full transition-colors disabled:opacity-40",
                phase === "listening" ? "animate-ruby-pulse bg-primary text-primary-foreground" : "bg-primary-soft text-primary",
              )}
            >
              <svg width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
                <rect x="9" y="3" width="6" height="11" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
            </button>
            <span className="text-[12px] text-muted-foreground">{phase === "listening" ? "Tap to stop" : "Tap to speak"}</span>
          </div>
        )}
      </div>
    </div>
  );
}
