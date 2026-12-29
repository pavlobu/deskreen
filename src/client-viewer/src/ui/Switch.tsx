import type React from 'react';

interface SwitchProps {
	checked: boolean;
	disabled?: boolean;
	ariaLabel: string;
	onChange: (next: boolean) => void;
}

const Switch: React.FC<SwitchProps> = ({
	checked,
	disabled = false,
	ariaLabel,
	onChange,
}) => (
	<button
		type="button"
		role="switch"
		aria-checked={checked}
		aria-label={ariaLabel}
		disabled={disabled}
		className={`vw-switch${checked ? ' on' : ''}`}
		onClick={() => {
			if (!disabled) onChange(!checked);
		}}
	>
		<span />
	</button>
);

export default Switch;
