export const billingPlans = [
  {
    key: "starter",
    name: "Starter",
    monthlyPrice: 27,
    audience: "For an individual or small team evaluating task-level cost visibility.",
  },
  {
    key: "team",
    name: "Team",
    monthlyPrice: 87,
    audience: "For engineering teams operating multiple agent workflows.",
  },
  {
    key: "agency",
    name: "Agency",
    monthlyPrice: 237,
    audience: "For consultancies managing agent workflows across multiple client projects.",
  },
] as const;

export type BillingPlanKey = (typeof billingPlans)[number]["key"];

export const TRIAL_DAYS = 7;
