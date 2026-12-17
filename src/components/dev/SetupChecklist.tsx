"use client";

import { useEffect, useState } from "react";

interface Service {
  id: string;
  label: string;
  ok: boolean;
  keys: string;
}

/**
 * While developing only: a small panel listing which services are connected
 * and which keys to add to .env.local. Hidden once everything is set, hidden
 * on the live site, and dismissible.
 */
export default function SetupChecklist() {
  const [services, setServices] = useState<Service[] | null>(null);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    if (sessionStorage.getItem("baddies.setup.hidden") === "1") {
      queueMicrotask(() => setHidden(true));
      return;
    }
    fetch("/api/setup-status")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setServices(j.services))
      .catch(() => undefined);
  }, []);

  if (process.env.NODE_ENV === "production" || hidden || !services) return null;
  const missing = services.filter((s) => !s.ok);
  if (!missing.length) return null;

  return (
    <aside className="setup-check" aria-label="Site setup">
      <button className="setup-toggle" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="setup-dot" aria-hidden />
        Setup: {services.length - missing.length}/{services.length} connected
      </button>
      {open && (
        <div className="setup-body">
          <p>
            Only you see this, while developing. Add the missing keys to <code>.env.local</code>, then restart{" "}
            <code>npm run dev</code>. Where to find each one: <code>docs/SETUP.md</code>.
          </p>
          <ul>
            {services.map((s) => (
              <li key={s.id} className={s.ok ? "ok" : "missing"}>
                <span aria-hidden>{s.ok ? "✓" : "○"}</span>
                <div>
                  <strong>{s.label}</strong>
                  {!s.ok && <code>{s.keys}</code>}
                </div>
              </li>
            ))}
          </ul>
          <button
            className="btn btn-ghost sm"
            onClick={() => {
              sessionStorage.setItem("baddies.setup.hidden", "1");
              setHidden(true);
            }}
          >
            Hide for now
          </button>
        </div>
      )}
    </aside>
  );
}
