import type { PaidPlan } from '@renderer/ui/plans';

export interface CoachStep {
	/** the element with this word in data-coach */
	find: string;
	title: string;
	text: string;
	side: 'right' | 'below' | 'above';
	wait?: string;
	isEnd?: boolean;
	opensTutorials?: boolean;
	/** the plan that adds this, with a way to get it */
	plan?: PaidPlan;
	/** what the other plans do here, below the text */
	more?: string;
	/** the tutorial that shows it */
	tutorial?: string;
}

export type CoachId = 'ui-tour' | 'first-share';

interface CoachDef {
	name: string;
	/** a tour moves with its own buttons, live hints follow what the person does */
	isTour: boolean;
	steps: CoachStep[];
}

const tour = (
	find: string,
	title: string,
	text: string,
	side: CoachStep['side'] = 'right',
	extra: Partial<CoachStep> = {},
): CoachStep => ({
	find,
	title,
	text: `onboarding-tour-${text}-text`,
	side,
	opensTutorials: find === 'nav-tutorial',
	...extra,
});

const offer = (plan: 'pro' | 'teams'): CoachStep => ({
	find: `nav-get-${plan}`,
	title: `ce-get-${plan}`,
	text: `ce-tour-get-${plan}-text`,
	side: 'right',
	plan,
});

const hint = (
	n: number,
	find: string,
	side: CoachStep['side'],
	extra: Partial<CoachStep> = {},
): CoachStep => ({
	find,
	title: `hint-first-share-${n}-title`,
	text: `hint-first-share-${n}-text`,
	side,
	...extra,
});

export const COACHES: Record<CoachId, CoachDef> = {
	'ui-tour': {
		name: 'onboarding-tour-title',
		isTour: true,
		steps: [
			tour('nav-home', 'onboarding-tour-home-title', 'home'),
			tour(
				'nav-sidebar-toggle',
				'onboarding-tour-sidebar-toggle-title',
				'sidebar-toggle',
			),
			tour('nav-presentation', 'ce-nav-presentation', 'presentation', 'right', {
				plan: 'teams',
				tutorial: 'present',
			}),
			{
				find: 'nav-trusted',
				title: 'ce-nav-trusted-devices',
				text: 'ce-trusted-devices-desc',
				side: 'right',
			},
			tour('nav-connected', 'connected-devices', 'connected', 'right', {
				plan: 'pro',
				more: 'ce-tour-connected-plans',
				tutorial: 'connected',
			}),
			tour('nav-displays', 'ce-nav-virtual-displays', 'displays', 'right', {
				plan: 'pro',
				tutorial: 'second-monitor',
			}),
			offer('pro'),
			offer('teams'),
			tour('nav-tutorial', 'onboarding-tutorials', 'tutorials'),
			tour('nav-help', 'ce-help-support', 'help'),
			tour('nav-settings', 'settings', 'settings'),
			tour(
				'header-devices',
				'onboarding-tour-header-devices-title',
				'header-devices',
				'below',
			),
			tour(
				'header-notifications',
				'ce-notifications',
				'notifications',
				'below',
			),
		],
	},
	'first-share': {
		name: 'tutorial-first-share-name',
		isTour: false,
		steps: [
			hint(1, 'qr', 'right', { wait: 'hint-first-share-1-waiting' }),
			hint(2, 'ip', 'below'),
			hint(3, 'pick', 'below'),
			hint(4, 'confirm', 'above'),
			hint(5, 'live', 'below', { isEnd: true }),
		],
	},
};
