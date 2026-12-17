"use client";

import { useState } from "react";
import { TYPES, type Finish, type Product, type ProductType } from "@/lib/makeup/catalog";
import Swatch from "./Swatch";
import { IconPlus, IconTrash } from "./icons";

interface Props {
  kit: Product[];
  onAdd: (product: Product, apply: boolean) => void;
  onDelete: (id: string) => void;
  onApply: (product: Product) => void;
}

const SUGGESTED: Partial<Record<ProductType, string>> = {
  lipstick: "#b8324f",
  blush: "#e8838f",
  eyeshadow: "#7a5c8f",
  foundation: "#d2a07c",
};

/** The user's own products: add any shade, in any finish, to any product type. */
export default function KitPanel({ kit, onAdd, onDelete, onApply }: Props) {
  const [type, setType] = useState<ProductType>("lipstick");
  const [name, setName] = useState("");
  const [shade, setShade] = useState(SUGGESTED.lipstick!);
  const [finish, setFinish] = useState<Finish>("satin");
  const finishes = TYPES[type].finishes;

  const changeType = (t: ProductType) => {
    setType(t);
    if (SUGGESTED[t]) setShade(SUGGESTED[t]!);
    if (!TYPES[t].finishes.includes(finish)) setFinish(TYPES[t].finishes[0]);
  };

  const submit = (apply: boolean) => {
    const product: Product = {
      id: `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      name: name.trim() || `My ${TYPES[type].label.toLowerCase()}`,
      shade,
      finish: finishes.includes(finish) ? finish : finishes[0],
      custom: true,
    };
    onAdd(product, apply);
    setName("");
  };

  return (
    <div className="kit">
      <p className="panel-intro">
        Add a product you own — or one you&rsquo;re eyeing — and try it on your model.
      </p>

      <form
        className="add-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit(true);
        }}
      >
        <div className="add-preview">
          <Swatch color={shade} finish={finishes.includes(finish) ? finish : finishes[0]} label="Preview" />
          <div>
            <strong>{name.trim() || `My ${TYPES[type].label.toLowerCase()}`}</strong>
            <span>
              {TYPES[type].label} · {finishes.includes(finish) ? finish : finishes[0]} · {shade.toUpperCase()}
            </span>
          </div>
        </div>

        <label className="field">
          <span>Product type</span>
          <select className="input" value={type} onChange={(e) => changeType(e.target.value as ProductType)}>
            {Object.values(TYPES).map((t) => (
              <option key={t.type} value={t.type}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Name</span>
          <input
            className="input"
            value={name}
            maxLength={32}
            placeholder="e.g. Velvet Fig"
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div className="field-row">
          <label className="field">
            <span>Shade</span>
            <span className="color-field">
              <input type="color" value={shade} onChange={(e) => setShade(e.target.value)} aria-label="Pick shade" />
              <input
                className="input"
                value={shade}
                onChange={(e) => {
                  const v = e.target.value.trim();
                  if (/^#?[0-9a-f]{0,6}$/i.test(v)) setShade(v.startsWith("#") ? v : `#${v}`);
                }}
                aria-label="Hex colour"
                maxLength={7}
              />
            </span>
          </label>
          <label className="field">
            <span>Finish</span>
            <select
              className="input"
              value={finishes.includes(finish) ? finish : finishes[0]}
              onChange={(e) => setFinish(e.target.value as Finish)}
            >
              {finishes.map((f) => (
                <option key={f} value={f}>
                  {f[0].toUpperCase() + f.slice(1)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="row gap">
          <button className="btn btn-primary" type="submit" disabled={!/^#[0-9a-f]{6}$/i.test(shade)}>
            <IconPlus /> Add &amp; apply
          </button>
          <button
            className="btn btn-ghost"
            type="button"
            disabled={!/^#[0-9a-f]{6}$/i.test(shade)}
            onClick={() => submit(false)}
          >
            Add to kit
          </button>
        </div>
      </form>

      <h3 className="panel-subhead">My kit {kit.length > 0 && <span className="count">{kit.length}</span>}</h3>
      {kit.length === 0 ? (
        <p className="empty">Products you add appear here and alongside the shades in each category.</p>
      ) : (
        <ul className="kit-list">
          {kit.map((p) => (
            <li key={p.id}>
              <Swatch color={p.shade} finish={p.finish} label={p.name} size="sm" onClick={() => onApply(p)} />
              <button className="kit-apply" onClick={() => onApply(p)}>
                <strong>{p.name}</strong>
                <span>
                  {TYPES[p.type].label} · {p.finish}
                </span>
              </button>
              <button className="icon-btn sm" onClick={() => onDelete(p.id)} aria-label={`Delete ${p.name}`}>
                <IconTrash />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
