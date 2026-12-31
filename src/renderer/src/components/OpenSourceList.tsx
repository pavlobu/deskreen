import type React from 'react';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import AppDialog from '@renderer/ui/AppDialog';
import projects from '../../../shared/openSource.json';

/** The last, quiet line under About, and the list behind it. Names only, no links. scripts/open-source.mjs writes them. */
const OpenSourceList: React.FC = () => {
	const { t } = useTranslation();
	const [isOpen, setIsOpen] = useState(false);
	const close = (): void => setIsOpen(false);
	return (
		<>
			<button
				type="button"
				className="ce-open-source__link"
				aria-haspopup="dialog"
				onClick={() => setIsOpen(true)}
			>
				{t('open-source-title')}
			</button>
			{isOpen
				? createPortal(
						<AppDialog
							className="ce-dialog-backdrop"
							onDismiss={close}
							aria-labelledby="open-source-title"
							aria-describedby="open-source-line"
						>
							<div className="ce-dialog-panel ce-open-source">
								<div className="dk-dialog__heading">
									<h2 id="open-source-title" className="dk-dialog__title">
										{t('open-source-title')}
									</h2>
									<p id="open-source-line" className="dk-dialog__text">
										{t('open-source-line')}
									</p>
								</div>
								<ul
									className="ce-open-source__list"
									tabIndex={0}
									aria-labelledby="open-source-title"
									translate="no"
								>
									{projects.map((name) => (
										<li key={name}>{name}</li>
									))}
								</ul>
								<div className="dk-dialog__actions">
									<button
										type="button"
										className="dk-button dk-button--secondary"
										data-initial-focus=""
										onClick={close}
									>
										{t('close')}
									</button>
								</div>
							</div>
						</AppDialog>,
						document.body,
					)
				: null}
		</>
	);
};

export default OpenSourceList;
