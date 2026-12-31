export type PaidPlan = 'pro' | 'teams' | 'conference';

const PORTAL_URL = 'https://app.deskreen.com';

/**
 * The page of the account portal that says why this plan is more than the Community Edition.
 * The portal reads `from=ce`, see src/lib/checkout-links.ts there.
 */
export function getPlanUrl(plan: PaidPlan, language: string): string {
	const lang = language.replace('_', '-') || 'en';
	return `${PORTAL_URL}/${lang}?click_ver=${plan}&from=ce`;
}
