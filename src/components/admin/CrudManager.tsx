"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";
import { formatMT } from "@/lib/money";
import { humanizeError } from "@/lib/order-status";

/** Gestor genérico (listar / criar / editar / apagar) sobre uma tabela do Supabase.
 *  Todas as operações passam pela RLS: só administradores conseguem escrever. */
export type FieldType = "text" | "textarea" | "number" | "money" | "bool" | "select" | "date" | "datetime" | "relation" | "relations" | "file" | "options";
export interface Field {
  key: string; label: string; type: FieldType; required?: boolean; help?: string;
  choices?: Array<{ value: string; label: string }>;
  relation?: { table: string; labelKey: string; filter?: Record<string, unknown> };
  bucket?: string; accept?: string; folder?: string; storePath?: boolean;
  hideInTable?: boolean; hideInForm?: boolean; step?: string;
}
type Row = Record<string, unknown> & { id: string };

function toInput(type: FieldType, v: unknown): unknown {
  if (v == null) return type === "bool" ? false : type === "relations" ? [] : type === "options" ? [] : "";
  if (type === "datetime" && typeof v === "string") {
    const d = new Date(v); const off = d.getTimezoneOffset();
    return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
  }
  return v;
}
function fromInput(f: Field, v: unknown): unknown {
  if (f.type === "bool") return Boolean(v);
  if (f.type === "relations" || f.type === "options") return v ?? [];
  if (v === "" || v === undefined) return null;
  if (f.type === "number" || f.type === "money") return Number(v);
  if (f.type === "datetime") return new Date(String(v)).toISOString();
  return v;
}

export function CrudManager({ table, title, fields, orderBy = "created_at", ascending = false, defaults = {}, filter, searchKeys = [], extraActions, select = "*", canDelete = true, onChanged }: {
  table: string; title: string; fields: Field[]; orderBy?: string; ascending?: boolean; defaults?: Record<string, unknown>;
  filter?: Record<string, unknown>; searchKeys?: string[]; extraActions?: (row: Row, reload: () => void) => React.ReactNode;
  select?: string; canDelete?: boolean; onChanged?: () => void;
}) {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [rows, setRows] = useState<Row[]>([]);
  const [rel, setRel] = useState<Record<string, Array<{ id: string; label: string }>>>({});
  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const filterKey = JSON.stringify(filter ?? {});

  const load = useCallback(async () => {
    let query = sb.from(table).select(select).order(orderBy, { ascending }).limit(500);
    for (const [k, v] of Object.entries(JSON.parse(filterKey) as Record<string, unknown>)) query = query.eq(k, v as string);
    const { data, error } = await query;
    if (error) setMsg(error.message); else setRows((data ?? []) as unknown as Row[]);
  }, [sb, table, select, orderBy, ascending, filterKey]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    (async () => {
      const out: Record<string, Array<{ id: string; label: string }>> = {};
      for (const f of fields.filter((x) => x.relation)) {
        let qq = sb.from(f.relation!.table).select(`id, ${f.relation!.labelKey}`).order(f.relation!.labelKey).limit(500);
        for (const [k, v] of Object.entries(f.relation!.filter ?? {})) qq = qq.eq(k, v as string);
        const { data } = await qq;
        out[f.key] = ((data ?? []) as unknown as Array<Record<string, string>>).map((r) => ({ id: r.id, label: r[f.relation!.labelKey] }));
      }
      setRel(out);
    })();
  }, [sb, fields]);

  const visible = rows.filter((r) => !q || searchKeys.some((k) => String(r[k] ?? "").toLowerCase().includes(q.toLowerCase())));

  async function save(e: React.FormEvent) {
    e.preventDefault(); if (!editing) return;
    setBusy(true); setMsg(null);
    const payload: Record<string, unknown> = {};
    for (const f of fields.filter((x) => !x.hideInForm)) payload[f.key] = fromInput(f, editing[f.key]);
    const id = editing.id as string | undefined;
    const { error } = id ? await sb.from(table).update(payload).eq("id", id) : await sb.from(table).insert({ ...defaults, ...payload });
    setBusy(false);
    if (error) { setMsg(error.message.includes("FH:") ? humanizeError(error.message) : error.message); return; }
    setEditing(null); setMsg("Guardado."); load(); onChanged?.();
  }
  async function del(r: Row) {
    if (!confirm("Apagar este registo? A acção fica no histórico de actividades.")) return;
    const { error } = await sb.from(table).delete().eq("id", r.id);
    if (error) setMsg(error.message.includes("foreign key") ? "Não é possível apagar: está em uso. Pode desactivá-lo." : error.message);
    else { load(); onChanged?.(); }
  }
  async function upload(f: Field, file: File) {
    setBusy(true); setMsg(null);
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "bin";
    const path = `${f.folder ?? table}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { error } = await sb.storage.from(f.bucket!).upload(path, file, { upsert: false, contentType: file.type, cacheControl: "31536000" });
    setBusy(false);
    if (error) { setMsg("Falha no carregamento: " + error.message); return; }
    const value = f.storePath ? path : sb.storage.from(f.bucket!).getPublicUrl(path).data.publicUrl;
    setEditing((x) => ({ ...x, [f.key]: value }));
  }

  const cell = (f: Field, v: unknown) => {
    if (v == null || v === "") return <span className="text-white/30">—</span>;
    if (f.type === "bool") return v ? "✓" : "✗";
    if (f.type === "money") return formatMT(v as number);
    if (f.type === "relation") return rel[f.key]?.find((x) => x.id === v)?.label ?? "…";
    if (f.type === "relations") return (v as string[]).map((id) => rel[f.key]?.find((x) => x.id === id)?.label).filter(Boolean).join(", ");
    if (f.type === "select") return f.choices?.find((c) => c.value === v)?.label ?? String(v);
    if (f.type === "datetime") return new Date(String(v)).toLocaleString("pt-PT", { timeZone: "Africa/Maputo" });
    if (f.type === "file") return f.storePath ? "ficheiro" : /\.(mp4|webm)$/i.test(String(v)) ? "🎬 vídeo" : (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={String(v)} alt="" className="w-12 h-12 object-cover rounded" />);
    if (f.type === "options") return (v as Array<{ name: string }>).map((o) => o.name).join(", ");
    const s = String(v); return s.length > 60 ? s.slice(0, 60) + "…" : s;
  };

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-xl font-bold mr-auto">{title}</h2>
        {searchKeys.length > 0 && <input className="input max-w-xs py-2" placeholder="Pesquisar…" value={q} onChange={(e) => setQ(e.target.value)} />}
        <button className="btn-red btn-sm" onClick={() => setEditing({ ...Object.fromEntries(fields.map((f) => [f.key, toInput(f.type, defaults[f.key])])) })}>+ Adicionar</button>
      </div>
      {msg && <p className="text-sm text-brand-yellow" role="status">{msg}</p>}
      <div className="card overflow-x-auto">
        <table className="tbl">
          <thead><tr>{fields.filter((f) => !f.hideInTable).map((f) => <th key={f.key}>{f.label}</th>)}<th /></tr></thead>
          <tbody>
            {visible.length === 0 && <tr><td colSpan={fields.length + 1} className="text-white/50 py-6 text-center">Sem registos.</td></tr>}
            {visible.map((r) => (
              <tr key={r.id}>
                {fields.filter((f) => !f.hideInTable).map((f) => <td key={f.key}>{cell(f, r[f.key])}</td>)}
                <td className="whitespace-nowrap text-right space-x-1">
                  {extraActions?.(r, load)}
                  <button className="btn-ghost btn-sm" onClick={() => setEditing(Object.fromEntries([["id", r.id], ...fields.map((f) => [f.key, toInput(f.type, r[f.key])])]))}>Editar</button>
                  {canDelete && <button className="btn-ghost btn-sm text-brand-red" onClick={() => del(r)}>Apagar</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/80 grid place-items-center p-3" role="dialog" aria-modal="true">
          <form onSubmit={save} className="card p-5 w-full max-w-2xl max-h-[92vh] overflow-y-auto space-y-3">
            <h3 className="text-lg font-bold">{editing.id ? "Editar" : "Adicionar"} — {title}</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {fields.filter((f) => !f.hideInForm).map((f) => (
                <FieldInput key={f.key} f={f} value={editing[f.key]} rel={rel[f.key] ?? []} onChange={(v) => setEditing((x) => ({ ...x, [f.key]: v }))} onUpload={(file) => upload(f, file)} />
              ))}
            </div>
            <div className="flex gap-2 justify-end pt-2">
              <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>Cancelar</button>
              <button className="btn-red" disabled={busy}>{busy ? "A guardar…" : "Guardar"}</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

function FieldInput({ f, value, rel, onChange, onUpload }: { f: Field; value: unknown; rel: Array<{ id: string; label: string }>; onChange: (v: unknown) => void; onUpload: (file: File) => void }) {
  const id = `f-${f.key}`;
  const wide = ["textarea", "relations", "file", "options"].includes(f.type);
  const label = <label className="label" htmlFor={id}>{f.label}{f.required ? " *" : ""}</label>;
  let input: React.ReactNode;
  switch (f.type) {
    case "textarea": input = <textarea id={id} className="input" rows={3} value={String(value ?? "")} required={f.required} onChange={(e) => onChange(e.target.value)} />; break;
    case "number": case "money": input = <input id={id} type="number" step={f.step ?? (f.type === "money" ? "0.01" : "any")} min={0} className="input" value={String(value ?? "")} required={f.required} onChange={(e) => onChange(e.target.value)} />; break;
    case "bool": input = <label className="flex items-center gap-2 min-h-[44px]"><input id={id} type="checkbox" className="w-5 h-5 accent-brand-red" checked={Boolean(value)} onChange={(e) => onChange(e.target.checked)} /> Sim</label>; break;
    case "select": input = <select id={id} className="input" value={String(value ?? "")} required={f.required} onChange={(e) => onChange(e.target.value)}>{!f.required && <option value="">—</option>}{f.choices!.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select>; break;
    case "relation": input = <select id={id} className="input" value={String(value ?? "")} required={f.required} onChange={(e) => onChange(e.target.value)}><option value="">—</option>{rel.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}</select>; break;
    case "relations": {
      const arr = (value as string[]) ?? [];
      input = <div className="flex flex-wrap gap-2">{rel.map((r) => (
        <label key={r.id} className={`chip cursor-pointer py-1.5 ${arr.includes(r.id) ? "bg-brand-yellow text-brand-black" : "bg-white/10"}`}>
          <input type="checkbox" className="sr-only" checked={arr.includes(r.id)} onChange={() => onChange(arr.includes(r.id) ? arr.filter((x) => x !== r.id) : [...arr, r.id])} />{r.label}
        </label>))}</div>;
      break;
    }
    case "date": input = <input id={id} type="date" className="input" value={String(value ?? "")} required={f.required} onChange={(e) => onChange(e.target.value)} />; break;
    case "datetime": input = <input id={id} type="datetime-local" className="input" value={String(value ?? "")} required={f.required} onChange={(e) => onChange(e.target.value)} />; break;
    case "file": input = (
      <div className="space-y-2">
        <input id={id} type="file" accept={f.accept} className="block text-sm" onChange={(e) => e.target.files?.[0] && onUpload(e.target.files[0])} />
        <input className="input text-sm py-2" placeholder="ou cole um URL" value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />
        {value && !f.storePath ? (/\.(mp4|webm)(\?|$)/i.test(String(value))
          ? <video src={String(value)} className="h-28 rounded" muted autoPlay loop playsInline />
          // eslint-disable-next-line @next/next/no-img-element
          : <img src={String(value)} alt="" className="h-28 rounded object-cover" />) : null}
        {value ? <button type="button" className="text-xs text-brand-red underline" onClick={() => onChange("")}>Remover</button> : null}
      </div>); break;
    case "options": {
      const opts = (value as Array<{ name: string; price: number }>) ?? [];
      input = (
        <div className="space-y-2">
          {opts.map((o, i) => (
            <div key={i} className="flex gap-2">
              <input className="input py-2" placeholder="Nome (ex.: Sem cebola)" value={o.name} onChange={(e) => onChange(opts.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} />
              <input className="input py-2 w-32" type="number" min={0} step="0.01" placeholder="+ MT" value={o.price} onChange={(e) => onChange(opts.map((x, j) => j === i ? { ...x, price: Number(e.target.value) } : x))} />
              <button type="button" className="btn-ghost btn-sm" onClick={() => onChange(opts.filter((_, j) => j !== i))}>✕</button>
            </div>
          ))}
          <button type="button" className="btn-ghost btn-sm" onClick={() => onChange([...opts, { name: "", price: 0 }])}>+ Opção</button>
        </div>); break;
    }
    default: input = <input id={id} className="input" value={String(value ?? "")} required={f.required} onChange={(e) => onChange(e.target.value)} />;
  }
  return <div className={wide ? "sm:col-span-2" : ""}>{label}{input}{f.help && <p className="text-xs text-white/50 mt-1">{f.help}</p>}</div>;
}
