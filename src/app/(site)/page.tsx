import Link from "next/link";
import { getCatalog } from "@/lib/data";
import { ProductCard } from "@/components/ProductCard";
import { AdsCarousel } from "@/components/AdsCarousel";
import { SetupNotice } from "@/components/SetupNotice";
import { WhatsAppIcon } from "@/components/WhatsAppFab";
import { whatsappLink } from "@/lib/whatsapp";
import { formatMT } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function Home() {
  const cat = await getCatalog();
  const bySlug = (slug: string) => cat.categories.find((c) => c.slug === slug);
  const burgers = cat.products.filter((p) => p.category_id === bySlug("hamburgueres")?.id);
  const fries = cat.products.filter((p) => p.category_id === bySlug("batatas-fritas")?.id);
  const plainFries = fries.filter((p) => p.slug === "batata-frita");
  const combos = fries.filter((p) => p.slug !== "batata-frita");
  const others = cat.categories.filter((c) => !["hamburgueres", "batatas-fritas"].includes(c.slug));
  const productSlugs = Object.fromEntries(cat.products.map((p) => [p.id, p.slug]));
  const s = cat.settings;
  const offers = cat.promotions;

  return (
    <>
      <AdsCarousel ads={cat.ads} productSlugs={productSlugs} />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          {s.hero_video_mp4 || s.hero_video_webm ? (
            <video className="w-full h-full object-cover" autoPlay muted loop playsInline poster="/products/hero.webp">
              {s.hero_video_webm && <source src={s.hero_video_webm} type="video/webm" />}
              {s.hero_video_mp4 && <source src={s.hero_video_mp4} type="video/mp4" />}
            </video>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/products/hero.webp" alt="" className="w-full h-full object-cover object-right animate-kenburns" fetchPriority="high" />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-brand-black via-brand-black/70 to-transparent" />
        </div>
        <div className="relative mx-auto max-w-6xl px-4 py-20 sm:py-32">
          <p className="chip bg-brand-yellow text-brand-black mb-4">Moçambique · Preços em MT</p>
          <h1 className="h-display text-5xl sm:text-7xl leading-[0.95] max-w-xl">
            Pedidos rápidos.<br /><span className="text-brand-red">Comida deliciosa.</span><br />Entrega fácil.
          </h1>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/menu" className="btn-red text-lg">Encomendar agora</Link>
            <a href={whatsappLink("Olá FUD HUB! Quero fazer um pedido.")} target="_blank" rel="noopener noreferrer" className="btn bg-[#25D366] text-white text-lg">
              <WhatsAppIcon /> WhatsApp
            </a>
          </div>
          {!s.store_open && <p className="mt-4 chip bg-white/15 text-white">Loja fechada neste momento</p>}
        </div>
      </section>

      {!cat.configured && <SetupNotice />}

      <Section id="hamburgueres" title="Hambúrgueres" subtitle="Grelhados na hora, montados camada a camada.">
        <Grid>{burgers.map((p) => <ProductCard key={p.id} p={p} unavailable={!p.available || cat.outOfStock.includes(p.id)} />)}</Grid>
      </Section>

      <Section id="batatas" title="Batatas fritas" subtitle="Douradas por fora, macias por dentro.">
        <Grid>{plainFries.map((p) => <ProductCard key={p.id} p={p} unavailable={!p.available || cat.outOfStock.includes(p.id)} />)}</Grid>
      </Section>

      <Section id="combinacoes" title="Combinações especiais" subtitle="Batata com salada, ovo, Rachel — ou tudo junto.">
        <Grid>{combos.map((p) => <ProductCard key={p.id} p={p} unavailable={!p.available || cat.outOfStock.includes(p.id)} />)}</Grid>
      </Section>

      {others.map((c) => (
        <Section key={c.id} id={c.slug} title={c.name} subtitle={c.description ?? undefined}>
          <Grid>{cat.products.filter((p) => p.category_id === c.id).map((p) => <ProductCard key={p.id} p={p} unavailable={!p.available || cat.outOfStock.includes(p.id)} />)}</Grid>
        </Section>
      ))}

      <Section id="promocoes" title="Promoções" subtitle="Ofertas em vigor.">
        {offers.length === 0 ? (
          <p className="text-white/60">Sem promoções activas de momento. Volte em breve!</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {offers.map((o) => (
              <div key={o.id} className="card p-5 border-brand-yellow/30 brush-red">
                <p className="h-display text-2xl text-brand-yellow">{o.name}</p>
                {o.description && <p className="text-white/75 mt-1">{o.description}</p>}
                <p className="text-sm text-white/60 mt-2">
                  {o.kind === "percent" && `${Number(o.value)}% de desconto`}
                  {o.kind === "fixed" && `${formatMT(o.value)} de desconto`}
                  {o.kind === "combo_price" && `Combo por ${formatMT(o.value)}`}
                  {Number(o.min_subtotal) > 0 && ` · a partir de ${formatMT(o.min_subtotal)}`}
                  {o.ends_at && ` · até ${new Date(o.ends_at).toLocaleDateString("pt-PT", { timeZone: "Africa/Maputo" })}`}
                </p>
              </div>
            ))}
          </div>
        )}
      </Section>

      <Section id="contactos" title="Contactos e horário">
        <div className="grid gap-4 sm:grid-cols-3">
          <Info title="Horário de funcionamento" value={s.opening_hours} />
          <Info title="Morada / levantamento" value={[s.pickup_address ?? s.contact_address, s.pickup_instructions].filter(Boolean).join(" — ") || null} />
          <div className="card p-5">
            <p className="text-sm text-white/60">WhatsApp oficial</p>
            <a href={whatsappLink()} className="text-xl font-bold text-[#25D366]" target="_blank" rel="noopener noreferrer">+258 85 380 6180</a>
            {s.contact_phone && <p className="text-white/75 mt-1">Telefone: {s.contact_phone}</p>}
          </div>
        </div>
      </Section>
    </>
  );
}

function Section({ id, title, subtitle, children }: { id: string; title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mx-auto max-w-6xl px-4 py-10 scroll-mt-20">
      <div className="mb-6">
        <h2 className="h-display text-3xl sm:text-4xl"><span className="border-b-4 border-brand-yellow">{title}</span></h2>
        {subtitle && <p className="text-white/60 mt-2">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}
function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid gap-4 grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-4">{children}</div>;
}
function Info({ title, value }: { title: string; value: string | null }) {
  return (
    <div className="card p-5">
      <p className="text-sm text-white/60">{title}</p>
      <p className="font-semibold whitespace-pre-line">{value ?? "A definir pela loja."}</p>
    </div>
  );
}
