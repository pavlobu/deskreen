import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
	getViewerDeviceKind,
	type ViewerDeviceKind,
} from '../../ui/deviceKind';
import Icon, { type ViewerIconName } from '../../ui/Icon';
import Logo from '../../ui/Logo';
import MiniScreen from '../../ui/MiniScreen';

export type HostScreen = 'logo' | 'request' | 'choices' | 'slides' | 'off';

const HOST_SCREENS: Record<HostScreen, ReactNode> = {
	logo: (
		<span className="vw-lk-c">
			<Logo size={36} />
		</span>
	),
	request: (
		<span className="vw-lk-dlg">
			<b />
			<i />
			<span>
				<em />
				<em className="y">
					<Icon name="check" size={12} />
				</em>
			</span>
		</span>
	),
	choices: (
		<span className="vw-lk-picks">
			<i>
				<MiniScreen kind="slides" />
			</i>
			<i>
				<MiniScreen kind="web" />
			</i>
			<i>
				<MiniScreen kind="desk" />
			</i>
			<i>
				<MiniScreen kind="notes" />
			</i>
		</span>
	),
	slides: <MiniScreen kind="slides" />,
	off: null,
};

interface ConnectionDrawingProps {
	/** Classes for the line between the two devices, such as `is-go`, `is-ask`, `is-ok`, or `is-cut`. */
	state: string;
	screen: HostScreen;
	icon?: ViewerIconName;
	deviceKind?: ViewerDeviceKind;
}

/** The host computer, the way between, and this device. It shows how far the connection got, and where a problem is. */
export default function ConnectionDrawing({
	state,
	screen,
	icon,
	deviceKind,
}: ConnectionDrawingProps) {
	const { t } = useTranslation();
	const resolvedDeviceKind = deviceKind ?? getViewerDeviceKind();

	return (
		<div className={`vw-lk ${state}`} aria-hidden="true">
			<div className="vw-lk-n">
				<div className="vw-lk-host">
					<div className="vw-lk-scr">{HOST_SCREENS[screen]}</div>
					<i className="vw-lk-base" />
				</div>
				<small>{t('vw-host-computer')}</small>
			</div>
			<div className="vw-lk-line">
				<span className="vw-lk-dots">
					{Array.from({ length: 7 }, (_, index) => (
						<i key={index} />
					))}
				</span>
				<span className="vw-lk-b">{icon ? <Icon name={icon} /> : null}</span>
			</div>
			<div className="vw-lk-n">
				<div className={`vw-lk-me is-${resolvedDeviceKind}`}>
					<div className="vw-lk-scr" />
					<i className="vw-lk-base" />
				</div>
				<small>{t('vw-this-device')}</small>
			</div>
		</div>
	);
}
