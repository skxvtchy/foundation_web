"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { track } from "@/lib/analytics/track";
import { FOCUS_AREAS, GLOWUP_STYLES } from "@/lib/glowup-styles";
import { type Profile } from "@/lib/profile";
import { nextQuery, queryParam, safeNext } from "@/lib/safe-next";
import { useAuth } from "../AuthProvider";
import AuthShell, { Loading, NotConfigured } from "../AuthShell";
import { FormAlert } from "../fields";
import s from "../auth.module.css";

const SKIN: { id: Profile["skinType"]; label: string; hint: string }[] = [
  { id: "dry", label: "Dry", hint: "Feels tight, flaky patches" },
  { id: "oily", label: "Oily", hint: "Shiny by midday" },
  { id: "combination", label: "Combination", hint: "Oily T-zone, drier cheeks" },
  { id: "normal", label: "Normal", hint: "Mostly balanced" },
  { id: "sensitive", label: "Sensitive", hint: "Reacts easily, redness" },
];
const EXPERIENCE: { id: Profile["experience"]; label: string; hint: string }[] = [
  { id: "beginner", label: "Just starting", hint: "Show me the basics" },
  { id: "some", label: "I know my way around", hint: "Everyday routines and looks" },
  { id: "pro", label: "Skincare & makeup pro", hint: "Give me the full routine" },
];

const STEPS = ["name", "skin", "experience", "vibe", "focus"] as const;

/** Where to go after onboarding: `next`, never back into onboarding. */
const destination = () => {
  const n = safeNext(queryParam("next"));
  return n.startsWith("/onboarding") ? "/" : n;
};

/** First-time setup after sign-up: a few questions that personalise the skin plan and glow-ups. */
export default function Onboarding() {
  const router = useRouter();
  const { configured, loading, user, profile, saveProfile } = useAuth();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Profile | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (configured && !loading && !user && !busy) {
      router.replace(`/login${nextQuery(`/onboarding${nextQuery(destination())}`)}`);
    }
  }, [configured, loading, user, busy, router]);

  // Move focus to the new question so screen readers announce it (not on first load).
  useEffect(() => {
    if (moved.current) headingRef.current?.focus();
  }, [step]);

  if (!configured) {
    return (
      <AuthShell title="Let's set you up">
        <NotConfigured />
      </AuthShell>
    );
  }
  if (loading || !user) return <Loading />;

  // Resume with whatever is already saved.
  const p = draft ?? profile;
  const set = (patch: Partial<Profile>) => setDraft({ ...p, ...patch });
  const toggle = (key: "vibe" | "focusAreas", v: string) =>
    set({ [key]: p[key].includes(v) ? p[key].filter((x) => x !== v) : [...p[key], v] });

  const id = STEPS[step];
  const canNext = id === "name" ? p.name.trim().length > 0 : id === "skin" ? !!p.skinType : id === "experience" ? !!p.experience : true;
  const go = (to: number) => {
    moved.current = true;
    setError("");
    setStep(to);
  };

  const save = async (patch: Partial<Profile>) => {
    setBusy(true);
    setError("");
    const err = await saveProfile({ ...p, ...patch, name: p.name.trim() });
    setBusy(false);
    return err;
  };

  const finish = async () => {
    const err = await save({ onboarded: true, skipped: false });
    if (err) return setError(err);
    track("onboarding_completed", {
      skinType: p.skinType || null,
      experience: p.experience || null,
      vibes: p.vibe.length,
      focusAreas: p.focusAreas.length,
    });
    router.replace(destination());
  };

  const skip = async () => {
    // Remember the choice (and anything answered) so sign-in stops sending them here.
    if (!profile.onboarded) await save({ skipped: true });
    track("onboarding_skipped", { step: id });
    router.replace(destination());
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (step < STEPS.length - 1) {
      if (canNext) go(step + 1);
      else {
        setError(id === "name" ? "Tell us what to call you." : "Pick one to continue.");
        // Put the keyboard where the answer goes.
        (e.currentTarget as HTMLFormElement).querySelector<HTMLInputElement>("input")?.focus();
      }
    } else void finish();
  };

  const radios = (name: "skinType" | "experience", options: { id: string; label: string; hint: string }[], legend: string) => (
    <fieldset className={s.fieldset}>
      <legend className="sr-only">{legend}</legend>
      <div className="option-list">
        {options.map((o) => {
          const on = p[name] === o.id;
          return (
            <label key={o.id} className={`option ${s.optionLabel} ${on ? "on" : ""}`}>
              <input
                type="radio"
                className={s.radio}
                name={name}
                value={o.id}
                checked={on}
                onChange={() => set({ [name]: o.id } as Partial<Profile>)}
              />
              <strong>{o.label}</strong>
              <span>{o.hint}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );

  const title =
    id === "name"
      ? "What should we call you?"
      : id === "skin"
        ? `Hey ${p.name.trim() || "gorgeous"}, what's your skin like?`
        : id === "experience"
          ? "How comfy are you with skincare and makeup?"
          : id === "vibe"
            ? "Which looks are you into?"
            : "What would you like to work on?";

  return (
    <AuthShell
      headingRef={headingRef}
      title={title}
      subtitle={
        id === "skin"
          ? "This shapes your routine and the products we suggest."
          : id === "vibe"
            ? "Pick as many as you like. We'll lead with these."
            : id === "focus"
              ? "Optional. We'll build your plan around these and include the products for them."
              : undefined
      }
      footer={
        <button type="button" className={s.linkBtn} onClick={skip} disabled={busy}>
          Skip for now
        </button>
      }
    >
      <div
        className="progress"
        role="progressbar"
        aria-label="Setup progress"
        aria-valuemin={1}
        aria-valuemax={STEPS.length}
        aria-valuenow={step + 1}
        aria-valuetext={`Step ${step + 1} of ${STEPS.length}`}
      >
        {STEPS.map((st, i) => (
          <span key={st} className={i <= step ? "on" : ""} />
        ))}
      </div>
      <p className={s.stepText}>
        Step {step + 1} of {STEPS.length}
      </p>

      <form className="auth-form" onSubmit={submit} noValidate aria-busy={busy}>
        {id === "name" && (
          <div className="field">
            <label htmlFor="onb-name">First name</label>
            <input
              id="onb-name"
              className="input"
              autoComplete="given-name"
              autoFocus={step === 0}
              maxLength={40}
              value={p.name}
              onChange={(e) => set({ name: e.target.value })}
            />
          </div>
        )}
        {id === "skin" && radios("skinType", SKIN, "Skin type")}
        {id === "experience" && radios("experience", EXPERIENCE, "Experience")}
        {id === "vibe" && (
          <div className="chips" role="group" aria-label="Looks you like">
            {Object.entries(GLOWUP_STYLES).map(([k, v]) => (
              <button
                type="button"
                key={k}
                aria-pressed={p.vibe.includes(k)}
                className={`chip ${p.vibe.includes(k) ? "on" : ""}`}
                onClick={() => toggle("vibe", k)}
                title={v.blurb}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}
        {id === "focus" && (
          <div className="chips" role="group" aria-label="Focus areas">
            {Object.entries(FOCUS_AREAS).map(([k, v]) => (
              <button
                type="button"
                key={k}
                aria-pressed={p.focusAreas.includes(k)}
                className={`chip ${p.focusAreas.includes(k) ? "on" : ""}`}
                onClick={() => toggle("focusAreas", k)}
              >
                {v.label}
              </button>
            ))}
          </div>
        )}

        <FormAlert message={error} />
        <div className="row gap auth-nav">
          {step > 0 && (
            <button type="button" className="btn btn-ghost" onClick={() => go(step - 1)} disabled={busy}>
              Back
            </button>
          )}
          {step < STEPS.length - 1 ? (
            <button type="submit" className="btn btn-primary grow" aria-disabled={!canNext} style={canNext ? undefined : { opacity: 0.6 }}>
              Next
            </button>
          ) : (
            <button type="submit" className="btn btn-primary grow" disabled={busy}>
              {busy ? "Saving…" : "Start my glow-up"}
            </button>
          )}
        </div>
      </form>
    </AuthShell>
  );
}
