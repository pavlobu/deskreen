import type { TFunction } from 'i18next';
import i18n_client from '@renderer/configs/i18next.config.client';
import type { IconName } from '@renderer/ui/Icon';
import { IpcEvents } from '../../../common/IpcEvents.enum';
import { getPlanUrl, type PaidPlan } from '../../../shared/planLinks';

export type { PaidPlan };
export type Plan = 'community' | PaidPlan;

/** how many devices see the screen at once */
export const PLAN_DEVICES: Record<Plan, number> = {
	community: 1,
	pro: 5,
	teams: 25,
	conference: Number.POSITIVE_INFINITY,
};

export const PLANS = Object.keys(PLAN_DEVICES) as Plan[];

export const PLAN_ICONS: Record<Plan, IconName> = {
	community: 'devices',
	pro: 'crown',
	teams: 'users',
	conference: 'building',
};

export const getPlanName = (plan: Plan, t: TFunction): string => {
	if (plan === 'pro') return 'Pro';
	if (plan === 'teams') return 'Teams';
	return t(`subscription-plan-${plan}`);
};

export const getPlanFor = (devices: number): Plan =>
	PLANS.find((plan) => PLAN_DEVICES[plan] >= devices) ?? 'conference';

/** "1 device at a time", "Up to 5 devices at once", "Unlimited viewing devices" */
export const getPlanDevicesText = (plan: Plan, t: TFunction): string => {
	if (plan === 'community') return t('edition-b-one-device');
	if (plan === 'conference') return t('edition-b-no-limit');
	return t('ce-up-to-devices', { count: PLAN_DEVICES[plan] });
};

/** "Everything in Pro": the first line of every bigger plan, empty for the smallest one */
export const getEverythingIn = (plan: Plan, t: TFunction): string => {
	const smaller = PLANS[PLANS.indexOf(plan) - 1];
	return smaller
		? t('edition-b-everything', { plan: getPlanName(smaller, t) })
		: '';
};

export const getPlanBenefits = (plan: Plan, t: TFunction): string[] => {
	const news = {
		community: [
			t('edition-b-share'),
			t('ce-plan-community-b3'),
			t('ce-b-any-browser'),
		],
		pro: [
			t('edition-benefit-displays'),
			t('edition-benefit-control'),
			t('edition-b-password'),
			t('ce-b-old-devices'),
		],
		teams: [
			t('ce-b-present'),
			t('edition-b-guests'),
		],
		conference: [
			t('edition-b-trusted-no-limit'),
			t('edition-b-guests'),
			t('edition-b-offline'),
		],
	}[plan];
	return [getEverythingIn(plan, t), ...news].filter(Boolean);
};

export function openPlan(plan: PaidPlan): void {
	void window.electron.ipcRenderer.invoke(
		IpcEvents.OpenExternalLink,
		getPlanUrl(plan, i18n_client.language || 'en'),
	);
}
