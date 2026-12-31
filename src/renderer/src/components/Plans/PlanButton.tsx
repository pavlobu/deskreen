import type React from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '@renderer/ui/Icon';
import {
	getPlanName,
	openPlan,
	PLAN_ICONS,
	type PaidPlan,
	type Plan,
} from '@renderer/ui/plans';

interface PlanButtonProps {
	plan: PaidPlan;
	isSmall?: boolean;
	id?: string;
}

/** opens the page of the plan in the account portal */
export const PlanButton: React.FC<PlanButtonProps> = ({
	plan,
	isSmall = false,
	id,
}) => {
	const { t } = useTranslation();
	return (
		<button
			type="button"
			id={id}
			className={`dk-button edition-get${isSmall ? ' dk-button--sm' : ''}`}
			data-plan={plan}
			onClick={() => openPlan(plan)}
		>
			<Icon name={PLAN_ICONS[plan]} size={isSmall ? 16 : 18} />
			<span>{t(`ce-get-${plan}`)}</span>
			<Icon name="external-link" size={isSmall ? 13 : 15} />
		</button>
	);
};

/** the name of the plan that adds a page. in the folded sidebar only its icon is left. */
export const PlanBadge: React.FC<{ plan: Plan }> = ({ plan }) => {
	const { t } = useTranslation();
	const name = getPlanName(plan, t);
	return (
		<span className="edition-badge" data-plan={plan} title={name}>
			<Icon name={PLAN_ICONS[plan]} size={12} />
			<span>{name}</span>
		</span>
	);
};
