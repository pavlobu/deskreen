import type React from 'react';
import { useTranslation } from 'react-i18next';
import type { ErrorMessageType } from './ErrorMessageEnum';
import Icon from '../../ui/Icon';
import ModalOverlay from '../../ui/ModalOverlay';

interface ErrorDialogProps {
	isOpen: boolean;
	setIsOpen: (isOpen: boolean) => void;
	errorMessage: ErrorMessageType;
}

const ErrorDialog: React.FC<ErrorDialogProps> = ({ isOpen, errorMessage }) => {
	const { t } = useTranslation();

	if (!isOpen) return null;

	return (
		<ModalOverlay
			isOpen={isOpen}
			role="alertdialog"
			ariaLabel={t(errorMessage)}
		>
			<div className="vw-lost" style={{ position: 'static', transform: 'none' }}>
				<span className="vw-ic warn" aria-hidden="true">
					<Icon name="alert-triangle" size={26} />
				</span>
				<h2>{t(errorMessage)}</h2>
				<p>{t('You may close this browser window then try to connect again')}</p>
				<div className="vw-acts" style={{ gridTemplateColumns: '1fr' }}>
					<button
						type="button"
						className="vw-btn pri"
						autoFocus
						onClick={() => window.location.reload()}
					>
						<Icon name="refresh" size={18} />
						<span>{t('re-initiate-connection')}</span>
					</button>
				</div>
			</div>
		</ModalOverlay>
	);
};

export default ErrorDialog;
