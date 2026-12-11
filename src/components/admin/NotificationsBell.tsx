"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/client";

/** Notificações do painel + do navegador (Notification API). Verifica a cada 20 s e em tempo real quando disponível. */
export function NotificationsBell() {
  const [unread, setUnread] = useState(0);
  const lastId = useRef<number | null>(null);
  useEffect(() => {
    const sb = supabaseBrowser();
    let stop = false;
    async function poll() {
      const { data, count } = await sb.from("notifications").select("id,title,body,kind", { count: "exact" }).is("read_at", null).order("id", { ascending: false }).limit(5);
      if (stop) return;
      setUnread(count ?? 0);
      const newest = data?.[0]?.id ?? null;
      if (lastId.current !== null && newest && newest > lastId.current && typeof Notification !== "undefined" && Notification.permission === "granted") {
        for (const n of (data ?? []).filter((x) => x.id > (lastId.current ?? 0)).reverse())
          new Notification(n.title, { body: n.body ?? "", icon: "/brand/icon-192.png", tag: `fh-${n.id}` });
      }
      if (newest) lastId.current = Math.max(newest, lastId.current ?? 0); else if (lastId.current === null) lastId.current = 0;
    }
    poll();
    const t = setInterval(poll, 20000);
    const ch = sb.channel("fh-notifications").on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, () => poll()).subscribe();
    return () => { stop = true; clearInterval(t); sb.removeChannel(ch); };
  }, []);
  return (
    <div className="flex items-center gap-1">
      {typeof Notification !== "undefined" && Notification.permission === "default" && (
        <button className="btn-ghost btn-sm" onClick={() => Notification.requestPermission()}>Activar alertas</button>
      )}
      <Link href="/admin/notificacoes" className="btn-ghost btn-sm relative" aria-label={`${unread} notificações por ler`}>
        🔔{unread > 0 && <span className="absolute -top-1 -right-1 bg-brand-red text-white rounded-full text-xs min-w-5 h-5 px-1 grid place-items-center font-bold">{unread > 99 ? "99+" : unread}</span>}
      </Link>
    </div>
  );
}
