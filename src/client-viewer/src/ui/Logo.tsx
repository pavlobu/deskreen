import { useId } from 'react';
import type React from 'react';

/** Deskreen CE app icon: the Deskreen mark with a CE corner. The letters go below 28 px, the bezel line below 48 px. */
const Logo: React.FC<{ size?: number; className?: string }> = ({
	size = 34,
	className,
}) => {
	const id = useId().replace(/\W/g, '');
	const showBezel = size >= 48;
	const showLetters = size >= 28;
	return (
		<svg
			aria-hidden="true"
			className={className}
			viewBox="0 0 1024 1024"
			width={size}
			height={size}
			style={{ display: 'block', flexShrink: 0 }}
		>
			<defs>
				<linearGradient
					id={`${id}d`}
					x1="355.4"
					y1="0"
					x2="901.4"
					y2="0"
					gradientUnits="userSpaceOnUse"
				>
					<stop offset="0" stopColor="#0156FC" />
					<stop offset=".5" stopColor="#2A69F8" />
					<stop offset="1" stopColor="#7290F9" />
				</linearGradient>
				<linearGradient
					id={`${id}m`}
					x1="0"
					y1="708.9"
					x2="0"
					y2="823.9"
					gradientUnits="userSpaceOnUse"
				>
					<stop offset="0" stopColor="#8EEDE0" />
					<stop offset="1" stopColor="#76D9CC" />
				</linearGradient>
				<linearGradient
					id={`${id}c`}
					x1="440"
					y1="440"
					x2="1024"
					y2="1024"
					gradientUnits="userSpaceOnUse"
				>
					<stop offset="0" stopColor="#2CF1E4" />
					<stop offset="1" stopColor="#19CFE0" />
				</linearGradient>
			</defs>
			<rect width="1024" height="1024" rx="229.1" fill="#050E23" />
			<g
				transform={
					showLetters ? 'translate(14 14) scale(.8)' : 'scale(.82)'
				}
			>
				<path
					d="M171.9 264.6A64.4 64.4 0 0 1 236.3 200.1L419 200.1L266.6 823.9L236.3 823.9A64.4 64.4 0 0 1 171.9 759.4Z"
					fill="#2CF1E4"
				/>
				<path
					d="M171.9 712.1L293.9 712.1L266.6 823.9L236.3 823.9A64.4 64.4 0 0 1 171.9 759.4Z"
					fill={`url(#${id}m)`}
				/>
				<path
					d="M171.9 705.7L295.5 705.7L293.9 712.1L171.9 712.1Z"
					fill="#0C847F"
				/>
				{showBezel && (
					<path
						d="M191.6 705.7L191.6 264.6A44.8 44.8 0 0 1 236.3 219.8L414.2 219.8"
						fill="none"
						stroke="#0A8781"
						strokeWidth="6.4"
					/>
				)}
				<path
					d="M455.7 200.1L602.4 200.1C835.1 200.1 901 397.4 901 512C901 626.6 835.1 823.9 602.4 823.9L303.3 823.9L350.5 630.9L706.2 630.9A60.9 60.9 0 0 0 767.1 570L767.1 454A60.9 60.9 0 0 0 706.2 393.1L408.5 393.1Z"
					fill={`url(#${id}d)`}
				/>
				<rect
					x="723.2"
					y="462.8"
					width={showBezel ? '19.7' : '26'}
					height="98.5"
					rx="11"
					fill="#1778FA"
				/>
			</g>
			<path
				d="M1024 440L1024 794.9A229.1 229.1 0 0 1 794.9 1024L440 1024Z"
				fill={`url(#${id}c)`}
			/>
			{showLetters && (
				<path
					transform="translate(818 818) rotate(-45) scale(.235) translate(-646 352)"
					d="M386 -710Q511 -710 600 -644Q689 -578 719 -464H531Q510 -508 472 -531Q433 -554 384 -554Q305 -554 256 -499Q207 -444 207 -352Q207 -260 256 -205Q305 -150 384 -150Q433 -150 472 -173Q510 -196 531 -240H719Q689 -126 600 -60Q511 5 386 5Q284 5 204 -40Q123 -86 78 -167Q33 -248 33 -352Q33 -456 78 -538Q123 -619 204 -664Q284 -710 386 -710ZM985 -565V-423H1214V-291H985V-137H1244V0H814V-702H1244V-565Z"
					fill="#050E23"
				/>
			)}
		</svg>
	);
};

export default Logo;
