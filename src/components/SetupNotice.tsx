export function SetupNotice() {
  return (
    <div className="mx-auto max-w-3xl m-6 card p-6 border-brand-yellow/40">
      <h2 className="font-bold text-brand-yellow text-lg">Base de dados por ligar</h2>
      <p className="text-white/75 text-sm mt-1">
        Defina <code>NEXT_PUBLIC_SUPABASE_URL</code> e <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> (ver README) para mostrar o menu e aceitar encomendas.
      </p>
    </div>
  );
}
