"use client";
import { useEffect, useMemo, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

export interface SettingField { key: string; label: string; type: "text" | "textarea" | "bool" | "money" | "date" | "video"; help?: string; isPublic: boolean; disabled?: boolean }

/** Edita chaves da tabela settings (valores JSON). Nada é inventado: vazio = por configurar. */
export function SettingsForm({ title, fields }: { title: string; fields: SettingField[] }) {
  const sb = useMemo(() => supabaseBrowser(), []);
  const [vals, setVals] = useState<Record<string, unknown>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const keys = fields.map((f) => f.key).join(",");
  useEffect(() => {
    sb.from("settings").select("key,value").in("key", keys.split(",")).then(({ data }) => {
      setVals(Object.fromEntries((data ?? []).map((r) => [r.key, r.value])));
    });
  }, [sb, keys]);
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    const rows = fields.filter((f) => !f.disabled).map((f) => {
      let v = vals[f.key];
      if (f.type === "bool") v = Boolean(v === true || v === "true");
      else if (f.type === "money") v = v === "" || v == null ? null : Number(v);
      else v = v === "" || v == null ? null : String(v);
      return { key: f.key, value: v, is_public: f.isPublic, updated_at: new Date().toISOString() };
    });
    const { error } = await sb.from("settings").upsert(rows, { onConflict: "key" });
    setMsg(error ? error.message : "Guardado.");
  }
  async function upload(key: string, file: File) {
    const path = `site/${Date.now()}-${file.name.replace(/[^a-z0-9.]+/gi, "-")}`;
    const { error } = await sb.storage.from("media").upload(path, file, { contentType: file.type });
    if (error) { setMsg(error.message); return; }
    setVals((v) => ({ ...v, [key]: sb.storage.from("media").getPublicUrl(path).data.publicUrl }));
  }
  return (
    <form onSubmit={save} className="card p-5 space-y-3">
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((f) => {
          const v = vals[f.key];
          return (
            <div key={f.key} className={f.type === "textarea" || f.type === "video" ? "sm:col-span-2" : ""}>
              <label className="label" htmlFor={`s-${f.key}`}>{f.label}</label>
              {f.type === "textarea" ? <textarea id={`s-${f.key}`} className="input" rows={3} value={String(v ?? "")} onChange={(e) => setVals((x) => ({ ...x, [f.key]: e.target.value }))} />
                : f.type === "bool" ? <label className="flex items-center gap-2 min-h-[44px]"><input id={`s-${f.key}`} type="checkbox" disabled={f.disabled} className="w-5 h-5 accent-brand-red" checked={v === true || v === "true"} onChange={(e) => setVals((x) => ({ ...x, [f.key]: e.target.checked }))} /> Sim</label>
                : f.type === "video" ? <div className="space-y-2"><input type="file" accept="video/mp4,video/webm" onChange={(e) => e.target.files?.[0] && upload(f.key, e.target.files[0])} /><input id={`s-${f.key}`} className="input" value={String(v ?? "")} placeholder="URL do vídeo" onChange={(e) => setVals((x) => ({ ...x, [f.key]: e.target.value }))} /></div>
                : <input id={`s-${f.key}`} className="input" type={f.type === "money" ? "number" : f.type === "date" ? "date" : "text"} step="0.01" value={String(v ?? "")} onChange={(e) => setVals((x) => ({ ...x, [f.key]: e.target.value }))} />}
              {f.help && <p className="text-xs text-white/50 mt-1">{f.help}</p>}
            </div>
          );
        })}
      </div>
      <div className="flex items-center gap-3"><button className="btn-red">Guardar</button>{msg && <span className="text-sm text-brand-yellow">{msg}</span>}</div>
    </form>
  );
}
