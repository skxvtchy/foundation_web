"use client";

import { useState } from "react";
import { LOOK_PRESETS, type LookPreset } from "@/lib/makeup/catalog";
import type { SavedLook } from "@/lib/storage";
import { IconSave, IconTrash } from "./icons";
import { TutorialCta } from "./tutorial/TutorialPanel";

interface Props {
  saved: SavedLook[];
  /** Look id → image of the user's own face wearing it. */
  previews?: Record<string, string>;
  hasLayers: boolean;
  onPreset: (preset: LookPreset) => void;
  onApplySaved: (look: SavedLook) => void;
  onDeleteSaved: (id: string) => void;
  onSave: (name: string) => void;
  onClear: () => void;
  /** Learn a look step by step (no preset = open the tutorial picker). */
  onTutorial?: (preset?: LookPreset) => void;
}

export default function LooksPanel({
  saved,
  previews = {},
  hasLayers,
  onPreset,
  onApplySaved,
  onDeleteSaved,
  onSave,
  onClear,
  onTutorial,
}: Props) {
  const [name, setName] = useState("");

  return (
    <div className="looks">
      {onTutorial && (
        <div className="looks-cta">
          <TutorialCta onStart={() => onTutorial()} />
        </div>
      )}
      <p className="panel-intro">
        Here&rsquo;s each look on your own face. Tap one to put it on, then fine-tune any product.
      </p>
      <div className="look-grid">
        {LOOK_PRESETS.map((look) => (
          <div key={look.id} className="look-card-wrap">
            <button className="look-card" onClick={() => onPreset(look)}>
              <span className={`look-preview ${previews[look.id] ? "ready" : ""}`}>
                {previews[look.id] ? (
                  // eslint-disable-next-line @next/next/no-img-element -- generated on device
                  <img src={previews[look.id]} alt={`You wearing the ${look.name} look`} />
                ) : (
                  <span className="spinner sm" aria-label="Making preview" />
                )}
              </span>
              <span className="look-palette" aria-hidden>
                {look.palette.map((c) => (
                  <span key={c} style={{ background: c }} />
                ))}
              </span>
              <strong>{look.name}</strong>
              <span>{look.description}</span>
            </button>
            {onTutorial && (
              <button
                className="look-steps-btn"
                onClick={() => onTutorial(look)}
                aria-label={`Learn ${look.name} step by step`}
              >
                Step by step →
              </button>
            )}
          </div>
        ))}
      </div>

      <h3 className="panel-subhead">Your saved looks</h3>
      <form
        className="save-look"
        onSubmit={(e) => {
          e.preventDefault();
          if (!hasLayers) return;
          onSave(name.trim() || `Look ${saved.length + 1}`);
          setName("");
        }}
      >
        <input
          className="input"
          placeholder="Name this look"
          value={name}
          maxLength={40}
          onChange={(e) => setName(e.target.value)}
          aria-label="Look name"
        />
        <button className="btn btn-primary sm" disabled={!hasLayers} type="submit">
          <IconSave /> Save
        </button>
      </form>
      {saved.length === 0 ? (
        <p className="empty">Looks you save stay on this device and work on any scan.</p>
      ) : (
        <ul className="saved-list">
          {saved.map((l) => (
            <li key={l.id}>
              <button className="saved-apply" onClick={() => onApplySaved(l)}>
                <strong>{l.name}</strong>
                <span>{Object.keys(l.layers).length} products</span>
              </button>
              <button className="icon-btn sm" onClick={() => onDeleteSaved(l.id)} aria-label={`Delete ${l.name}`}>
                <IconTrash />
              </button>
            </li>
          ))}
        </ul>
      )}

      <button className="btn btn-ghost full" onClick={onClear} disabled={!hasLayers}>
        Remove all makeup
      </button>
    </div>
  );
}
