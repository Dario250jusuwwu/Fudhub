/** Dinheiro: cálculos em cêntimos inteiros para evitar erros de vírgula flutuante. */
export const toCents = (v: number | string | null | undefined): number => Math.round(Number(v ?? 0) * 100);
export const fromCents = (c: number): number => c / 100;
export const round2 = (v: number): number => fromCents(toCents(v));
export const sumMoney = (values: Array<number | string | null | undefined>): number =>
  fromCents(values.reduce<number>((acc, v) => acc + toCents(v), 0));

export function formatMT(v: number | string | null | undefined): string {
  const n = Number(v ?? 0);
  const s = n.toLocaleString("pt-PT", { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
  return `${s} MT`;
}
