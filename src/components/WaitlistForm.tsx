"use client";

import { useActionState, useEffect, useState, useSyncExternalStore, type CSSProperties } from "react";
import { joinWaitlist, type WaitlistState } from "@/app/actions";

const STORAGE_KEY = "baddies:waitlist";
const EVENT = "baddies:waitlist";

/** Remembers a sign-up in this browser, so every form on the page shows it. */
function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}
const readStored = () => {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
};
function writeStored(value: string | null) {
  try {
    if (value === null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Private mode: the success state still shows for this form.
  }
  window.dispatchEvent(new Event(EVENT));
}

const initial: WaitlistState = { status: "idle" };

export default function WaitlistForm({ source, id }: { source: "hero" | "footer"; id?: string }) {
  const [state, formAction, pending] = useActionState(joinWaitlist, initial);
  const stored = useSyncExternalStore(subscribe, readStored, () => null);
  // The action result they chose to leave behind with "Add another email".
  const [hidden, setHidden] = useState<WaitlistState | null>(null);

  useEffect(() => {
    if (state.status === "joined") {
      writeStored(JSON.stringify({ position: state.position, already: state.already }));
    }
  }, [state]);

  let joined: { position: number | null; already: boolean } | null = null;
  if (state.status === "joined" && state !== hidden) joined = state;
  else if (stored) {
    try {
      joined = JSON.parse(stored);
    } catch {
      joined = null;
    }
  }

  if (joined) {
    return (
      <Joined
        position={joined.position}
        already={joined.already}
        onAnother={() => {
          writeStored(null);
          setHidden(state);
        }}
      />
    );
  }

  const error = state.status === "error" ? state : null;
  const inputId = `${id ?? source}-email`;

  return (
    <form action={formAction} className="waitlist" id={id}>
      <div className={`waitlist-field${error ? " has-error" : ""}`}>
        <label htmlFor={inputId} className="sr-only">
          Email address
        </label>
        <input
          // Remount with what they typed after an error (React resets forms after an action).
          key={error ? `err-${error.email}-${error.message}` : "fresh"}
          id={inputId}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="your@email.com"
          required
          maxLength={254}
          defaultValue={error?.email ?? ""}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${inputId}-status`}
        />
        <input type="hidden" name="source" value={source} />
        <div className="hp" aria-hidden="true">
          <label>
            Company
            <input type="text" name="company" tabIndex={-1} autoComplete="off" />
          </label>
        </div>
        <button type="submit" className="btn btn-gloss" disabled={pending}>
          {pending ? (
            <>
              <span className="spinner" aria-hidden="true" /> Joining…
            </>
          ) : (
            <>Get early access</>
          )}
        </button>
      </div>
      <p id={`${inputId}-status`} className={`waitlist-note${error ? " is-error" : ""}`} aria-live="polite">
        {error ? error.message : "Free early access. No spam, just your invite."}
      </p>
    </form>
  );
}

function Joined({ position, already, onAnother }: { position: number | null; already: boolean; onAnother: () => void }) {
  const [copied, setCopied] = useState(false);

  async function share() {
    const url = window.location.origin;
    const data = { title: "Baddies", text: "Try any makeup look on your own face. Get on the Baddies waitlist with me 💋", url };
    try {
      if (navigator.share) {
        await navigator.share(data);
        return;
      }
      await navigator.clipboard.writeText(`${data.text} ${url}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Share sheet closed: nothing to do.
    }
  }

  return (
    <div className="joined" role="status">
      <div className="joined-burst" aria-hidden="true">
        {Array.from({ length: 10 }, (_, i) => (
          <i key={i} style={{ "--i": i } as CSSProperties} />
        ))}
      </div>
      <p className="joined-kicker">✦ {already ? "Still saved, babe" : "You're in"}</p>
      <p className="joined-title">
        {position ? (
          <>
            You&apos;re <em>#{position.toLocaleString("en-US")}</em> on the list
          </>
        ) : (
          <>You&apos;re on the list</>
        )}
      </p>
      <p className="joined-copy">
        {already
          ? "That email was already on the list. We'll send your invite the moment Baddies drops."
          : "Check your inbox when we launch. Your invite is coming first."}
      </p>
      <div className="joined-actions">
        <button type="button" className="btn btn-gloss" onClick={share}>
          {copied ? "Link copied!" : "Send to your bestie"}
        </button>
        <button type="button" className="btn-link" onClick={onAnother}>
          Add another email
        </button>
      </div>
    </div>
  );
}
