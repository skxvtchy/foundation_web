"use client";

import { useEffect, useRef, useState } from "react";
import { LOOK_PRESETS, TYPES, productSource, type LookPreset } from "@/lib/makeup/catalog";
import { makeupStepCount, type TutorialStep } from "@/lib/makeup/tutorial";
import { track } from "@/lib/analytics/track";
import { AMAZON_DISCLOSURE } from "@/lib/affiliate";
import Swatch from "../Swatch";
import ProductShop from "../home/ProductShop";
import { IconCheck, IconSave, IconSparkle } from "../icons";

export interface TutorialRun {
  /** Look id ("glowup" for the AI glow-up look). */
  id: string;
  name: string;
  source: "tutorial_tab" | "looks" | "glowup";
}

interface PickerProps {
  previews: Record<string, string>;
  /** Number of products in the glow-up look, or 0 when there isn't one yet. */
  glowupCount: number;
  onPick: (preset: LookPreset) => void;
  onPickGlowup: () => void;
  onOpenGlowup: () => void;
}

/** Choose a look to learn; each card shows it on the user's own face. */
export function TutorialPicker({ previews, glowupCount, onPick, onPickGlowup, onOpenGlowup }: PickerProps) {
  return (
    <div className="tutorial">
      <div className="tutorial-hero">
        <span className="tutorial-kicker">Step-by-step tutorial</span>
        <h2>Learn a look on your own face</h2>
        <p>
          Pick a look. We&rsquo;ll walk you through it one product at a time, and you&rsquo;ll see each step land on
          your photo as you go.
        </p>
      </div>

      {glowupCount > 0 && (
        <button className="tutorial-glowup" onClick={onPickGlowup} data-testid="tutorial-glowup">
          <IconSparkle width={20} height={20} />
          <span>
            <strong>Learn my glow-up look</strong>
            <span>{glowupCount} steps, made from your AI glow-up</span>
          </span>
          <span className="tutorial-go" aria-hidden>
            →
          </span>
        </button>
      )}
      <h3 className="panel-subhead">Choose a look</h3>
      <div className="tutorial-picks">
        {LOOK_PRESETS.map((look) => (
          <button
            key={look.id}
            className="tutorial-pick"
            onClick={() => onPick(look)}
            data-testid={`tutorial-pick-${look.id}`}
            aria-label={`Start the ${look.name} tutorial`}
          >
            <span className={`look-preview ${previews[look.id] ? "ready" : ""}`}>
              {previews[look.id] ? (
                // eslint-disable-next-line @next/next/no-img-element -- generated on device
                <img src={previews[look.id]} alt="" />
              ) : (
                <span className="spinner sm" aria-label="Making preview" />
              )}
            </span>
            <strong>{look.name}</strong>
            <span className="tutorial-pick-meta">{Object.keys(look.items).length} steps</span>
          </button>
        ))}
      </div>
      {glowupCount === 0 && (
        <button className="tutorial-glowup quiet" onClick={onOpenGlowup}>
          <IconSparkle width={20} height={20} />
          <span>
            <strong>Want a look made for you?</strong>
            <span>Create an AI glow-up, then learn it here step by step.</span>
          </span>
          <span className="tutorial-go" aria-hidden>
            →
          </span>
        </button>
      )}
    </div>
  );
}

interface PlayerProps {
  run: TutorialRun;
  steps: TutorialStep[];
  /** Current step; steps.length = the finish card. */
  index: number;
  onIndex: (i: number) => void;
  onExit: () => void;
  onOpenSkin: () => void;
  onApplyWhole: () => void;
  onSave?: () => void;
}

/** The running tutorial: one step at a time, then a finish card. */
export function TutorialPlayer({ run, steps, index, onIndex, onExit, onOpenSkin, onApplyWhole, onSave }: PlayerProps) {
  const total = makeupStepCount(steps);
  const done = index >= steps.length;
  const step = done ? null : steps[index];
  const [saved, setSaved] = useState(false);
  const topRef = useRef<HTMLDivElement>(null);

  // Keyboard: ← back, → next.
  const latest = useRef({ index, len: steps.length, onIndex });
  useEffect(() => {
    latest.current = { index, len: steps.length, onIndex };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target.closest("input, select, textarea, [contenteditable]")) return;
      const { index, len, onIndex } = latest.current;
      if (e.key === "ArrowRight" && index < len) {
        e.preventDefault();
        onIndex(index + 1);
      } else if (e.key === "ArrowLeft" && index > 0) {
        e.preventDefault();
        onIndex(index - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Analytics + keep the new step in view on small screens.
  useEffect(() => {
    if (step?.kind === "makeup") track("tutorial_step", { step: step.number, type: step.type, look: run.id });
    else if (step?.kind === "prep") track("tutorial_step", { step: 0, type: "prep", look: run.id });
    else track("tutorial_completed", { look: run.id, steps: total });
    // Desktop: the panel scrolls on its own, so start each step at its top.
    const scroller = topRef.current?.closest(".panel-body");
    if (scroller && scroller.scrollHeight > scroller.clientHeight) scroller.scrollTo({ top: 0 });
    // Only when the step changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const makeupSteps = steps.filter((s) => s.kind === "makeup");
  const current = step?.kind === "makeup" ? step.number : step?.kind === "prep" ? 0 : total;
  const progress = total ? current / total : 1;

  return (
    <div className="tutorial playing" ref={topRef}>
      <div className="tutorial-head">
        <div>
          <span className="tutorial-kicker">Tutorial</span>
          <h2>{run.name}</h2>
        </div>
        <button className="btn btn-ghost sm" onClick={onExit}>
          Exit
        </button>
      </div>

      <div className="tutorial-progress" aria-label={`Step ${current} of ${total}`}>
        <div className="tutorial-bar">
          <span style={{ width: `${progress * 100}%` }} />
        </div>
        <ol className="tutorial-dots">
          {steps.map((s, i) => (
            <li key={s.kind === "prep" ? "prep" : s.type}>
              <button
                className={`${i === index ? "on" : ""} ${i < index ? "done" : ""} ${s.kind === "prep" ? "prep" : ""}`}
                onClick={() => onIndex(i)}
                aria-label={s.title}
                aria-current={i === index ? "step" : undefined}
                title={s.title}
              />
            </li>
          ))}
          <li>
            <button
              className={`finish ${done ? "on" : ""}`}
              onClick={() => onIndex(steps.length)}
              aria-label="Finish"
              title="Finish"
            />
          </li>
        </ol>
      </div>

      {step?.kind === "prep" && (
        <article className="tutorial-step" data-testid="tutorial-step" data-step="prep">
          <h3 className="tutorial-title">{step.title}</h3>
          <div className="tutorial-prep-icons" aria-hidden>
            <span>🧼 Cleanse</span>
            <span>💧 Moisturise</span>
            <span>☀️ SPF</span>
          </div>
          <section className="tutorial-how">
            <h4>How to do it</h4>
            <p>{step.how}</p>
          </section>
          <p className="tutorial-tip">
            <strong>Pro tip</strong> {step.tip}
          </p>
          <button className="btn btn-ghost sm" onClick={onOpenSkin}>
            See my skin routine
          </button>
        </article>
      )}

      {step?.kind === "makeup" && (
        <article className="tutorial-step" data-testid="tutorial-step" data-step={step.type} key={step.type}>
          <span className="tutorial-count">
            Step {step.number} of {total}
          </span>
          <h3 className="tutorial-title">{TYPES[step.type].label}</h3>
          <div className="tutorial-product">
            <Swatch color={step.product.shade} finish={step.product.finish} label={step.product.name} />
            <div>
              <strong>
                {step.product.brand ? `${step.product.brand} ` : ""}
                {step.product.name}
              </strong>
              <span>{productSource(step.product)}</span>
            </div>
          </div>
          <section className="tutorial-how">
            <h4>How to do it</h4>
            <p>{step.how}</p>
          </section>
          <p className="tutorial-tip">
            <strong>Pro tip</strong> {step.tip}
          </p>
          <div className="tutorial-shop">
            <ProductShop product={step.product} />
          </div>
        </article>
      )}

      {done && (
        <article className="tutorial-finish" data-testid="tutorial-finish">
          <span className="tutorial-confetti" aria-hidden>
            ✨
          </span>
          <h3>You did it!</h3>
          <p>
            That&rsquo;s the whole {run.name} look, {total} steps, on your own face. Here&rsquo;s everything you used.
          </p>
          <button className="btn btn-primary full" onClick={onApplyWhole} data-testid="tutorial-apply">
            <IconCheck /> Put the whole look on
          </button>
          {onSave && (
            <button
              className="btn btn-ghost full"
              disabled={saved}
              onClick={() => {
                onSave();
                setSaved(true);
              }}
            >
              <IconSave /> {saved ? "Saved to your looks" : "Save this look"}
            </button>
          )}
          <ul className="tutorial-kit">
            {makeupSteps.map((s) =>
              s.kind === "makeup" ? (
                <li key={s.type}>
                  <Swatch color={s.product.shade} finish={s.product.finish} label={s.product.name} size="sm" />
                  <div>
                    <span className="tutorial-kit-type">{TYPES[s.type].label}</span>
                    <strong>
                      {s.product.brand ? `${s.product.brand} ` : ""}
                      {s.product.name}
                    </strong>
                  </div>
                  <ProductShop product={s.product} compact />
                </li>
              ) : null,
            )}
          </ul>
          <button className="btn btn-ghost full" onClick={() => onIndex(0)}>
            Start over
          </button>
          <p className="disclosure">{AMAZON_DISCLOSURE}</p>
        </article>
      )}

      <nav className="tutorial-nav" aria-label="Tutorial steps">
        <button className="btn btn-ghost" onClick={() => onIndex(index - 1)} disabled={index === 0}>
          ← Back
        </button>
        {!done && (
          <button className="tutorial-skip" onClick={() => onIndex(index + 1)}>
            Skip step
          </button>
        )}
        {!done ? (
          <button className="btn btn-primary" onClick={() => onIndex(index + 1)} data-testid="tutorial-next">
            {index === steps.length - 1 ? "Finish" : step?.kind === "prep" ? "Let's start →" : "Done, next →"}
          </button>
        ) : (
          <button className="btn btn-primary" onClick={onExit}>
            New tutorial
          </button>
        )}
      </nav>
      <p className="tutorial-keys">Tip: use ← and → on your keyboard.</p>
    </div>
  );
}

/** Small card that sends people from other tabs into the tutorial. */
export function TutorialCta({ onStart }: { onStart: () => void }) {
  return (
    <button className="tutorial-cta" onClick={onStart} data-testid="tutorial-cta">
      <span className="tutorial-cta-icon" aria-hidden>
        <IconSparkle width={20} height={20} />
      </span>
      <span>
        <strong>Start a makeup tutorial</strong>
        <span>Learn any look step by step, on your own face.</span>
      </span>
      <span className="tutorial-go" aria-hidden>
        →
      </span>
    </button>
  );
}
