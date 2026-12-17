"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FOCUS_AREAS, GLOWUP_STYLES } from "@/lib/glowup-styles";
import { EMPTY_PROFILE, type Profile } from "@/lib/profile";
import { useAuth } from "../AuthProvider";
import AuthShell, { NotConfigured } from "../AuthShell";

const SKIN: { id: Profile["skinType"]; label: string; hint: string }[] = [
  { id: "dry", label: "Dry", hint: "Feels tight, flaky patches" },
  { id: "oily", label: "Oily", hint: "Shiny by midday" },
  { id: "combination", label: "Combination", hint: "Oily T-zone, drier cheeks" },
  { id: "normal", label: "Normal", hint: "Mostly balanced" },
  { id: "sensitive", label: "Sensitive", hint: "Reacts easily, redness" },
];
const EXPERIENCE: { id: Profile["experience"]; label: string; hint: string }[] = [
  { id: "beginner", label: "Just starting", hint: "Show me the basics" },
  { id: "some", label: "I know my way around", hint: "Everyday looks" },
  { id: "pro", label: "Makeup pro", hint: "Give me the full glam" },
];

const STEPS = ["name", "skin", "experience", "vibe", "focus"] as const;

/** First-time setup after sign-up: a few questions that personalise glow-ups. */
export default function Onboarding() {
  const router = useRouter();
  const { configured, loading, user, profile, saveProfile } = useAuth();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (configured && !loading && !user) router.replace("/login?next=/onboarding");
  }, [configured, loading, user, router]);

  const p = draft ?? { ...EMPTY_PROFILE, ...profile };
  const set = (patch: Partial<Profile>) => setDraft({ ...p, ...patch });
  const toggle = (key: "vibe" | "focusAreas", v: string) =>
    set({ [key]: p[key].includes(v) ? p[key].filter((x) => x !== v) : [...p[key], v] });

  if (!configured) {
    return (
      <AuthShell title="Let's set you up">
        <NotConfigured />
      </AuthShell>
    );
  }
  if (loading || !user) return <AuthShell title="Loading…" />;

  const id = STEPS[step];
  const canNext = id === "name" ? p.name.trim().length > 0 : id === "skin" ? !!p.skinType : id === "experience" ? !!p.experience : true;

  const finish = async () => {
    setBusy(true);
    setError("");
    const err = await saveProfile({ ...p, name: p.name.trim(), onboarded: true });
    setBusy(false);
    if (err) return setError(err);
    router.replace("/");
  };

  return (
    <AuthShell
      title={
        id === "name"
          ? "What should we call you?"
          : id === "skin"
            ? `Hey ${p.name.trim() || "gorgeous"}, what's your skin like?`
            : id === "experience"
              ? "How comfy are you with makeup?"
              : id === "vibe"
                ? "Which looks are you into?"
                : "Anything you'd like to focus on?"
      }
      subtitle={
        id === "vibe"
          ? "Pick as many as you like. We'll lead with these."
          : id === "focus"
            ? "Optional. Your glow-ups will give these extra attention, and we'll include the products for them."
            : undefined
      }
      footer={<Link href="/">Skip for now</Link>}
    >
      <div className="progress" aria-label={`Step ${step + 1} of ${STEPS.length}`}>
        {STEPS.map((s, i) => (
          <span key={s} className={i <= step ? "on" : ""} />
        ))}
      </div>

      {id === "name" && (
        <label className="field">
          <span>First name</span>
          <input className="input" autoFocus maxLength={40} value={p.name} onChange={(e) => set({ name: e.target.value })} />
        </label>
      )}
      {id === "skin" && (
        <div className="option-list" role="radiogroup">
          {SKIN.map((o) => (
            <button key={o.id} role="radio" aria-checked={p.skinType === o.id} className={`option ${p.skinType === o.id ? "on" : ""}`} onClick={() => set({ skinType: o.id })}>
              <strong>{o.label}</strong>
              <span>{o.hint}</span>
            </button>
          ))}
        </div>
      )}
      {id === "experience" && (
        <div className="option-list" role="radiogroup">
          {EXPERIENCE.map((o) => (
            <button key={o.id} role="radio" aria-checked={p.experience === o.id} className={`option ${p.experience === o.id ? "on" : ""}`} onClick={() => set({ experience: o.id })}>
              <strong>{o.label}</strong>
              <span>{o.hint}</span>
            </button>
          ))}
        </div>
      )}
      {id === "vibe" && (
        <div className="chips">
          {Object.entries(GLOWUP_STYLES).map(([k, v]) => (
            <button key={k} aria-pressed={p.vibe.includes(k)} className={`chip ${p.vibe.includes(k) ? "on" : ""}`} onClick={() => toggle("vibe", k)} title={v.blurb}>
              {v.label}
            </button>
          ))}
        </div>
      )}
      {id === "focus" && (
        <div className="chips">
          {Object.entries(FOCUS_AREAS).map(([k, v]) => (
            <button key={k} aria-pressed={p.focusAreas.includes(k)} className={`chip ${p.focusAreas.includes(k) ? "on" : ""}`} onClick={() => toggle("focusAreas", k)}>
              {v.label}
            </button>
          ))}
        </div>
      )}

      {error && (
        <p className="auth-error" role="alert">
          {error}
        </p>
      )}
      <div className="row gap auth-nav">
        {step > 0 && (
          <button className="btn btn-ghost" onClick={() => setStep(step - 1)}>
            Back
          </button>
        )}
        {step < STEPS.length - 1 ? (
          <button className="btn btn-primary grow" disabled={!canNext} onClick={() => setStep(step + 1)}>
            Next
          </button>
        ) : (
          <button className="btn btn-primary grow" disabled={busy} onClick={finish}>
            {busy ? "Saving…" : "Start my glow-up"}
          </button>
        )}
      </div>
    </AuthShell>
  );
}
