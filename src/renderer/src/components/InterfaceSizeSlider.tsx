import { useContext, type SyntheticEvent } from 'react';
import { SettingsContext } from '@renderer/contexts/SettingsContext';
import Icon from '@renderer/ui/Icon';
import {
	INTERFACE_SIZE_STEPS,
	type InterfaceSizeStep,
} from '@renderer/ui/theme';

interface Props {
	id: string;
	compact?: boolean;
	describedBy?: string;
	draft: InterfaceSizeStep | null;
	setDraft: (size: InterfaceSizeStep | null) => void;
}

export default function InterfaceSizeSlider({
	id,
	compact,
	describedBy,
	draft,
	setDraft,
}: Props) {
	const { interfaceSize, setInterfaceSize } = useContext(SettingsContext);
	const size = draft ?? interfaceSize;
	const index = INTERFACE_SIZE_STEPS.indexOf(size);
	const max = INTERFACE_SIZE_STEPS.length - 1;
	// Zooming while dragging would move the track out from under the pointer.
	const commit = (event: SyntheticEvent<HTMLInputElement>) => {
		const next = INTERFACE_SIZE_STEPS[event.currentTarget.valueAsNumber];
		setDraft(null);
		if (next !== undefined && next !== interfaceSize) setInterfaceSize(next);
	};
	return (
		<div
			className={compact ? 'look-slider look-slider--compact' : 'look-slider'}
		>
			<span className="look-letter" aria-hidden="true">
				<Icon name="app-window" size={15} />
			</span>
			<span className="look-slider__track">
				<span className="look-slider__ticks" aria-hidden="true">
					{INTERFACE_SIZE_STEPS.map((step) => (
						<i key={step} data-standard={step === 100 ? '' : undefined} />
					))}
				</span>
				<input
					id={id}
					type="range"
					min={0}
					max={max}
					step={1}
					value={index}
					aria-valuetext={`${size}%`}
					aria-describedby={describedBy}
					style={{ ['--fill' as string]: `${(index / max) * 100}%` }}
					onChange={(event) =>
						setDraft(INTERFACE_SIZE_STEPS[event.currentTarget.valueAsNumber])
					}
					onPointerUp={commit}
					onPointerCancel={() => setDraft(null)}
					onKeyUp={commit}
					onBlur={commit}
				/>
			</span>
			<span className="look-letter look-letter--large" aria-hidden="true">
				<Icon name="app-window" size={23} />
			</span>
			<output
				className="look-slider__value"
				htmlFor={id}
				translate="no"
			>{`${size}%`}</output>
		</div>
	);
}
