"use client";

import { useId } from "react";
import { CONCERNS, MAX_NOTES, MAX_WATER, MOODS, SKIN_FEELS, WATER_GOAL, fromKey, type DiaryEntry } from "@/lib/diary/model";
import type { RoutineStep } from "@/lib/skin/routine";
import { CheckIcon, DropFace, GlassIcon, MoonIcon, SunIcon } from "./icons";

interface Props {
  entry: DiaryEntry;
  isToday: boolean;
  am: RoutineStep[];
  pm: RoutineStep[];
  onChange: (e: DiaryEntry) => void;
  /** Rendered next to the routine heading (e.g. a skin type picker). */
  routineExtra?: React.ReactNode;
}

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

function Checklist({
  time,
  steps,
  done,
  onToggle,
}: {
  time: "am" | "pm";
  steps: RoutineStep[];
  done: string[];
  onToggle: (id: string) => void;
}) {
  const count = steps.filter((s) => done.includes(s.step)).length;
  return (
    <fieldset className={`dy-routine dy-routine-${time}`}>
      <legend>
        <span className="dy-routine-icon">{time === "am" ? <SunIcon /> : <MoonIcon />}</span>
        {time === "am" ? "Morning" : "Night"}
        <span className="dy-routine-count">
          {count}/{steps.length}
        </span>
      </legend>
      <div className="dy-routine-bar" aria-hidden>
        <span style={{ width: `${steps.length ? (count / steps.length) * 100 : 0}%` }} />
      </div>
      <ul>
        {steps.map((s) => {
          const on = done.includes(s.step);
          return (
            <li key={s.step}>
              <label className={`dy-step${on ? " is-on" : ""}`}>
                <input type="checkbox" checked={on} onChange={() => onToggle(s.step)} />
                <span className="dy-step-box" aria-hidden>
                  {on && <CheckIcon />}
                </span>
                <span className="dy-step-text">
                  <span className="dy-step-title">{s.title}</span>
                  <span className="dy-step-product">
                    {s.product.brand} {s.product.name}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

export default function EntryEditor({ entry, isToday, am, pm, onChange, routineExtra }: Props) {
  const id = useId();
  const set = (patch: Partial<DiaryEntry>) => onChange({ ...entry, ...patch });
  const d = fromKey(entry.date);
  const weekday = d.toLocaleDateString(undefined, { weekday: "long" });
  const date = d.toLocaleDateString(undefined, { month: "long", day: "numeric" });
  const feel = SKIN_FEELS.find((f) => f.value === entry.skinFeel);

  return (
    <article className="dy-page" aria-labelledby={`${id}-title`}>
      <header className="dy-page-head">
        <div>
          <p className="dy-eyebrow">{isToday ? "Today" : "Looking back"}</p>
          <h2 id={`${id}-title`} className="dy-page-title">
            {weekday}, <em>{date}</em>
          </h2>
        </div>
        {feel && (
          <span className="dy-page-mood" aria-hidden>
            <DropFace value={feel.value} color={feel.color} size={44} />
          </span>
        )}
      </header>

      <fieldset className="dy-block dy-feel">
        <legend className="dy-label">How does your skin feel?</legend>
        <div className="dy-feel-row">
          {SKIN_FEELS.map((f) => (
            <label key={f.value} className={`dy-feel-opt${entry.skinFeel === f.value ? " is-on" : ""}`}>
              <input
                type="radio"
                name={`${id}-feel`}
                value={f.value}
                checked={entry.skinFeel === f.value}
                onChange={() => set({ skinFeel: f.value })}
              />
              <DropFace value={f.value} color={f.color} />
              <span>{f.label}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="dy-block">
        <legend className="dy-label">Anything going on?</legend>
        <div className="dy-chips">
          {CONCERNS.map((c) => {
            const on = entry.concerns.includes(c.id);
            return (
              <label key={c.id} className={`dy-chip${on ? " is-on" : ""}${c.id === "glowing" ? " is-glow" : ""}`}>
                <input type="checkbox" checked={on} onChange={() => set({ concerns: toggle(entry.concerns, c.id) })} />
                {c.label}
              </label>
            );
          })}
        </div>
      </fieldset>

      <section className="dy-block" aria-labelledby={`${id}-routine`}>
        <div className="dy-label-row">
          <h3 id={`${id}-routine`} className="dy-label">
            Your routine
          </h3>
          {routineExtra}
        </div>
        <div className="dy-routines">
          <Checklist time="am" steps={am} done={entry.amDone} onToggle={(s) => set({ amDone: toggle(entry.amDone, s) })} />
          <Checklist time="pm" steps={pm} done={entry.pmDone} onToggle={(s) => set({ pmDone: toggle(entry.pmDone, s) })} />
        </div>
      </section>

      <div className="dy-habits">
        <section className="dy-block dy-habit" aria-labelledby={`${id}-water`}>
          <h3 id={`${id}-water`} className="dy-label">
            Water <span className="dy-hint">{entry.water} of {WATER_GOAL} glasses</span>
          </h3>
          <div className="dy-water" role="group" aria-label="Glasses of water">
            {Array.from({ length: Math.max(WATER_GOAL, Math.min(MAX_WATER, entry.water + 1)) }, (_, i) => {
              const n = i + 1;
              const full = entry.water >= n;
              return (
                <button
                  key={n}
                  type="button"
                  className={`dy-glass${full ? " is-full" : ""}`}
                  aria-label={`${n} ${n === 1 ? "glass" : "glasses"}`}
                  aria-pressed={full}
                  onClick={() => set({ water: entry.water === n ? n - 1 : n })}
                >
                  <GlassIcon full={full} />
                </button>
              );
            })}
          </div>
        </section>

        <section className="dy-block dy-habit" aria-labelledby={`${id}-sleep`}>
          <h3 id={`${id}-sleep`} className="dy-label">
            Sleep
          </h3>
          <div className="dy-stepper">
            <button
              type="button"
              aria-label="Less sleep"
              disabled={entry.sleep === 0}
              onClick={() => set({ sleep: Math.max(0, (entry.sleep ?? 8) - 0.5) })}
            >
              −
            </button>
            <output aria-live="polite" aria-label="Hours of sleep">
              {entry.sleep == null ? (
                <span className="dy-muted">—</span>
              ) : (
                <>
                  <strong>{entry.sleep}</strong> h
                </>
              )}
            </output>
            <button
              type="button"
              aria-label="More sleep"
              disabled={entry.sleep === 24}
              onClick={() => set({ sleep: Math.min(24, entry.sleep == null ? 7.5 : entry.sleep + 0.5) })}
            >
              +
            </button>
          </div>
        </section>

        <section className="dy-block dy-habit" aria-labelledby={`${id}-period`}>
          <h3 id={`${id}-period`} className="dy-label">
            Cycle
          </h3>
          <button
            type="button"
            role="switch"
            aria-checked={entry.periodDay}
            aria-labelledby={`${id}-period ${id}-period-text`}
            className={`dy-switch${entry.periodDay ? " is-on" : ""}`}
            onClick={() => set({ periodDay: !entry.periodDay })}
          >
            <span className="dy-switch-track" aria-hidden>
              <span className="dy-switch-thumb" />
            </span>
            <span id={`${id}-period-text`}>Period day</span>
          </button>
        </section>
      </div>

      <section className="dy-block" aria-labelledby={`${id}-mood`}>
        <h3 id={`${id}-mood`} className="dy-label">
          And you? <span className="dy-hint">Mood</span>
        </h3>
        <div className="dy-chips" role="group" aria-labelledby={`${id}-mood`}>
          {MOODS.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`dy-chip dy-mood${entry.mood === m.id ? " is-on" : ""}`}
              aria-pressed={entry.mood === m.id}
              onClick={() => set({ mood: entry.mood === m.id ? null : m.id })}
            >
              <span aria-hidden>{m.emoji}</span> {m.label}
            </button>
          ))}
        </div>
      </section>

      <div className="dy-block dy-notes">
        <label htmlFor={`${id}-notes`} className="dy-label">
          Notes <span className="dy-hint">New products, reactions, little wins</span>
        </label>
        <textarea
          id={`${id}-notes`}
          value={entry.notes}
          maxLength={MAX_NOTES}
          rows={4}
          placeholder={isToday ? "Tried a new serum tonight, skin felt calm…" : "What do you remember about this day?"}
          onChange={(e) => set({ notes: e.target.value.slice(0, MAX_NOTES) })}
          aria-describedby={`${id}-count`}
        />
        <span id={`${id}-count`} className="dy-count">
          {entry.notes.length}/{MAX_NOTES}
        </span>
      </div>
    </article>
  );
}
