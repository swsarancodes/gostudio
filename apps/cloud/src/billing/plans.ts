/* The plans the website lists (apps/www/src/lib/Pricing.svelte). Free is the absence of a plan: no credits.
   `forSale`: offered and bought now. goStudio Agent isn't yet (owner, 2026-11-26); its subscriptions, if any, still resolve. */
export type PlanId = 'goagentlite' | 'goagent';
/** `lookupKey` is only what stripe-setup names the price it creates; the Worker never resolves a plan by it. */
export interface Plan { id: PlanId; name: string; priceCents: number; credits: number; lookupKey: string; envPrice: 'STRIPE_PRICE_GOAGENTLITE' | 'STRIPE_PRICE_GOAGENT'; forSale: boolean }
export const PLANS: readonly Plan[] = [
  { id: 'goagentlite', name: 'goStudio Agent Lite', priceCents: 999, credits: 1000, lookupKey: 'gostudio_goagentlite_monthly', envPrice: 'STRIPE_PRICE_GOAGENTLITE', forSale: true },
  { id: 'goagent', name: 'goStudio Agent', priceCents: 1999, credits: 2500, lookupKey: 'gostudio_goagent_monthly', envPrice: 'STRIPE_PRICE_GOAGENT', forSale: false },
];
export const isPlanId = (value: unknown): value is PlanId => PLANS.some(plan => plan.id === value);
export const isForSale = (value: unknown): value is PlanId => PLANS.some(plan => plan.id === value && plan.forSale);
export const planById = (id: PlanId): Plan => PLANS.find(plan => plan.id === id)!;

/** The plan a Stripe price sells: only by the exact price id configured for it (STRIPE_PRICE_*). Lookup keys and
    metadata are anyone's to set on a price in the account, so they never decide a plan. */
export function planForPrice(env: CloudflareBindings, price: { id: string } | string): Plan | null {
  const id = typeof price === 'string' ? price : price.id;
  return PLANS.find(plan => env[plan.envPrice] !== undefined && env[plan.envPrice] !== '' && env[plan.envPrice] === id) ?? null;
}
