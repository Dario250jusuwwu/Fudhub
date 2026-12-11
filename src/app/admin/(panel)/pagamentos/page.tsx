import { paymentProviders } from "@/lib/payments";
import { SettingsForm } from "@/components/admin/SettingsForm";
import { PendingPayments } from "./PendingPayments";

export const dynamic = "force-dynamic";

export default function PaymentsAdmin() {
  const providers = paymentProviders();
  return (
    <div className="space-y-6">
      <div className="card p-5">
        <h2 className="text-xl font-bold mb-3">Métodos de pagamento (modo manual)</h2>
        <ul className="space-y-2">
          {providers.map((p) => (
            <li key={p.id} className="flex justify-between gap-3 border-b border-white/5 pb-2">
              <span>{p.label}</span>
              {p.kind === "cash" ? <span className="chip bg-green-600/30 text-green-300">Activo</span>
                : <span className="chip bg-green-600/30 text-green-300">Manual · API desligada</span>}
            </li>
          ))}
        </ul>
        <p className="text-sm text-white/60 mt-3">O cliente transfere o total para o número da loja e escreve a referência da transacção. Confirme aqui depois de ver o dinheiro no seu M-Pesa / e-Mola. Só a confirmação entra no caixa (uma única vez).</p>
      </div>
      <SettingsForm title="Número para receber transferências" fields={[
        { key: "payments_mobile_number", label: "Número M-Pesa / e-Mola", type: "text", isPublic: true, help: "Por defeito 853806180 (85 380 6180). Aparece no checkout e na mensagem do WhatsApp." },
        { key: "payments_mobile_name", label: "Nome do titular mostrado ao cliente", type: "text", isPublic: true, help: "Por defeito FUD HUB." },
        { key: "payments_mpesa_manual_enabled", label: "M-Pesa (manual) visível no checkout", type: "bool", isPublic: true },
        { key: "payments_emola_manual_enabled", label: "e-Mola (manual) visível no checkout", type: "bool", isPublic: true },
      ]} />
      <PendingPayments />
    </div>
  );
}
