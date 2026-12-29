import { useId } from 'react';
import type React from 'react';

/** Official Deskreen navy-tile SVG icon. */
const Logo: React.FC<{ size?: number; className?: string }> = ({
	size = 34,
	className,
}) => {
	const id = useId().replace(/\W/g, '');
	const showBezel = size >= 48;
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
			</defs>
			<rect width="1024" height="1024" rx="229.1" fill="#050E23" />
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
		</svg>
	);
};

export default Logo;
