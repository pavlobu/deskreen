import type React from 'react';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '@renderer/ui/Icon';
import { getPlanName, PLAN_DEVICES, PLANS } from '@renderer/ui/plans';

type Cell = boolean | string;

/** What every plan can do, side by side. */
const ComparePlans: React.FC = () => {
	const { t } = useTranslation();
	const many = t('edition-no-limit');
	const groups: { title: string; rows: [string, Cell, Cell, Cell, Cell][] }[] =
		[
			{
				title: t('edition-group-connections'),
				rows: [
					[
						t('ce-row-devices'),
						String(PLAN_DEVICES.community),
						String(PLAN_DEVICES.pro),
						String(PLAN_DEVICES.teams),
						many,
					],
					[t('edition-row-password'), false, true, true, true],
					[t('ce-nav-presentation'), false, false, true, true],
					[t('ce-row-old-devices'), false, true, true, true],
				],
			},
			{
				title: t('edition-group-quality'),
				rows: [
					[t('edition-b-share'), true, true, true, true],
					[t('desktop-cursor-highlight'), true, true, true, true],
					[t('edition-row-displays'), false, true, true, true],
					[t('edition-b-resolution'), false, true, true, true],
				],
			},
			{
				title: t('edition-group-access'),
				rows: [
					[t('edition-row-control'), false, true, true, true],
					[t('vpn-access'), false, true, true, true],
					[t('edition-row-bonjour'), false, true, true, true],
					[t('edition-row-port'), false, true, true, true],
					[
						t('edition-addon-offline'),
						false,
						false,
						t('edition-add-on'),
						true,
					],
				],
			},
		];

	return (
		<div className="ce-compare dk-scroll">
			<table>
				<thead>
					<tr>
						<th scope="col">{t('edition-compare-title')}</th>
						{PLANS.map((plan) => (
							<th scope="col" key={plan} data-plan={plan}>
								{getPlanName(plan, t)}
								{plan === 'community' ? (
									<small>{t('ce-current-plan')}</small>
								) : null}
							</th>
						))}
					</tr>
				</thead>
				<tbody>
					{groups.map(({ title, rows }) => (
						<Fragment key={title}>
							<tr className="ce-compare__group">
								<th scope="colgroup" colSpan={PLANS.length + 1}>
									{title}
								</th>
							</tr>
							{rows.map(([label, ...cells]) => (
								<tr key={label}>
									<th scope="row">{label}</th>
									{cells.map((cell, index) => (
										<td key={PLANS[index]} data-plan={PLANS[index]}>
											{typeof cell === 'string' ? (
												<b>{cell}</b>
											) : (
												<span
													role="img"
													aria-label={t(
														cell ? 'edition-included' : 'edition-not-included',
													)}
												>
													<Icon name={cell ? 'check' : 'minus'} size={16} />
												</span>
											)}
										</td>
									))}
								</tr>
							))}
						</Fragment>
					))}
				</tbody>
			</table>
		</div>
	);
};

export default ComparePlans;
