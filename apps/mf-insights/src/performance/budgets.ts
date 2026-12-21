declare const __BUDGETS__: readonly (readonly [name: string, limit: string])[];

/** Budgets que hace cumplir CI (add-insight-pages, D7): los de `.size-limit.json`, inyectados en el build. */
export const budgets = __BUDGETS__;
