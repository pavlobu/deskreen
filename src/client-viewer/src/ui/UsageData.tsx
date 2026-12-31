import type React from 'react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Icon from './Icon';

/** what the anonymous usage data holds and what it never holds, the same list in the question and in the settings */
const UsageData: React.FC = () => {
	const { t } = useTranslation();
	const [isWhyOpen, setIsWhyOpen] = useState(false);
	return (
		<>
			<div className="vw-data">
				<div className="y">
					<b>
						<Icon name="chart-bar" size={17} />
						<span>{t('vw-data-collected')}</span>
					</b>
					<ul>
						<li>{t('vw-data-pages')}</li>
						<li>{t('vw-data-browser')}</li>
						<li>{t('vw-data-version')}</li>
						<li>{t('vw-data-ip')}</li>
					</ul>
				</div>
				<div className="n">
					<b>
						<Icon name="shield-check" size={17} />
						<span>{t('vw-data-never')}</span>
					</b>
					<ul>
						<li>{t('vw-data-never-personal')}</li>
						<li>{t('vw-data-never-location')}</li>
						<li>{t('vw-data-never-screen')}</li>
					</ul>
				</div>
			</div>
			<div>
				<button
					type="button"
					className="vw-fold"
					aria-expanded={isWhyOpen}
					onClick={() => setIsWhyOpen((prev) => !prev)}
				>
					<span>{t('vw-data-why')}</span>
					<Icon name="chevron-down" size={18} />
				</button>
				{isWhyOpen ? (
					<div className="vw-why">
						<p>{t('vw-data-why-ip')}</p>
						<p>
							{t('vw-data-why-google')}{' '}
							<a
								href="https://policies.google.com/privacy"
								target="_blank"
								rel="noopener noreferrer"
							>
								<span>{t('vw-data-google-policy')}</span>
								<Icon name="external-link" size={14} />
							</a>
						</p>
					</div>
				) : null}
			</div>
		</>
	);
};

export default UsageData;
