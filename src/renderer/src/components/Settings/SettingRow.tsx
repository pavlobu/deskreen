import type React from 'react';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PlanButton } from '@renderer/components/Plans/PlanButton';
import Icon, { type IconName } from '@renderer/ui/Icon';
import { getPlanName, type PaidPlan } from '@renderer/ui/plans';

interface SettingRowProps {
	icon?: IconName;
	title: string;
	text?: string;
	id?: string;
	children?: React.ReactNode;
}

export const SettingRow: React.FC<SettingRowProps> = ({
	icon,
	title,
	text,
	id,
	children,
}) => (
	<div className="dk-row-setting">
		{icon ? (
			<span className="ce-setting-icon" aria-hidden="true">
				<Icon name={icon} size={18} />
			</span>
		) : null}
		<div className="dk-row-setting__text">
			<div className="dk-row-setting__title" id={id}>
				{title}
			</div>
			{text ? <div className="dk-row-setting__desc">{text}</div> : null}
		</div>
		{children}
	</div>
);

interface SwitchRowProps extends Omit<SettingRowProps, 'children'> {
	isOn: boolean;
	isDisabled?: boolean;
	onChange: (isOn: boolean) => void;
}

export const SwitchRow: React.FC<SwitchRowProps> = ({
	isOn,
	isDisabled = false,
	onChange,
	...row
}) => {
	const id = useId();
	return (
		<SettingRow {...row} id={id}>
			<button
				type="button"
				role="switch"
				className="dk-switch"
				aria-checked={isOn}
				aria-labelledby={id}
				disabled={isDisabled}
				onClick={() => onChange(!isOn)}
			>
				<span className="dk-switch__knob" />
			</button>
		</SettingRow>
	);
};

interface LockedRowProps extends Omit<SettingRowProps, 'children' | 'text'> {
	text: string;
	plan?: PaidPlan;
	/** what the bigger plan does with it, shown after a click on the badge */
	benefit?: string;
	value?: string;
	hasSwitch?: boolean;
}

/** Shows what a bigger plan adds, right where people look for it. */
export const LockedRow: React.FC<LockedRowProps> = ({
	plan = 'pro',
	benefit,
	value,
	hasSwitch = false,
	...row
}) => {
	const { t } = useTranslation();
	const [isOpen, setIsOpen] = useState(false);
	const offerId = useId();
	const name = getPlanName(plan, t);
	return (
		<div className="ce-locked" data-open={isOpen}>
			<SettingRow {...row}>
				<div className="ce-locked__side">
					<button
						type="button"
						className="edition-badge ce-locked__badge"
						data-plan={plan}
						aria-expanded={isOpen}
						aria-controls={offerId}
						aria-label={`${row.title}: ${t('edition-included-with', { plan: name })}`}
						onClick={() => setIsOpen((previous) => !previous)}
					>
						<Icon name="lock" size={12} />
						<span>{name}</span>
					</button>
					{value ? <span className="ce-locked__value">{value}</span> : null}
					{hasSwitch ? (
						<span className="dk-switch" aria-disabled="true" aria-hidden="true">
							<span className="dk-switch__knob" />
						</span>
					) : null}
				</div>
			</SettingRow>
			{isOpen ? (
				<div className="ce-locked__offer" id={offerId} data-plan={plan}>
					<Icon name="info-circle" size={16} />
					<span>{benefit ?? row.text}</span>
					<PlanButton plan={plan} isSmall />
				</div>
			) : null}
		</div>
	);
};
