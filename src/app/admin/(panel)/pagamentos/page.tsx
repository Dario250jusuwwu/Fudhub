import { paymentProviders } from "@/lib/payments";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { PendingPayments } from "./PendingPayments";

export const dynamic = "force-dynamic";

export default function PaymentsAdmin() {
  const providers = paymentProviders();
  const mpesa = providers.find((p) => p.id === "mpesa")!;
  const emola = providers.find((p) => p.id === "emola")!;
  return (
    <div className="space-y-6">
      <div className="card p-5">
        <h2 className="text-xl font-bold mb-3">Métodos de pagamento</h2>
        <ul className="space-y-2">
          {providers.map((p) => (
            <li key={p.id} className="flex justify-between border-b border-white/5 pb-2">
              <span>{p.label}</span>
              {p.kind === "cash" ? <span className="chip bg-green-600/30 text-green-300">Activo</span>
                : p.configured ? <span className="chip bg-brand-yellow/20 text-brand-yellow">Credenciais presentes</span>
                : <span className="chip bg-white/10 text-white/60">Não configurado</span>}
            </li>
          ))}
        </ul>
        <p className="text-sm text-white/60 mt-3">M-Pesa e e-Mola só podem ser activados depois do contrato e das credenciais oficiais (variáveis MPESA_* / EMOLA_*). Nenhum pagamento é marcado como recebido sem confirmação.</p>
      </div>
      <SettingsForm title="Activar pagamentos digitais para clientes" fields={[
        { key: "payments_mpesa_enabled", label: "M-Pesa visível no checkout", type: "bool", isPublic: true, disabled: !mpesa.configured, help: mpesa.configured ? undefined : "Bloqueado: credenciais em falta." },
        { key: "payments_emola_enabled", label: "e-Mola visível no checkout", type: "bool", isPublic: true, disabled: !emola.configured, help: emola.configured ? undefined : "Bloqueado: credenciais em falta." },
      ]} />
      <PendingPayments />
    </div>
  );
}
