import { useId } from 'react';
import type React from 'react';

/** Deskreen CE app icon: the Deskreen mark with a CE corner. The letters go below 28 px, the bezel line below 48 px. */
export const BrandIcon: React.FC<{ size?: number; className?: string }> = ({
	size = 38,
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

/** Official Deskreen wordmark (Poppins Bold 700 outlines, inherits currentColor). */
export const BrandWordmark: React.FC<{
	height?: number;
	className?: string;
}> = ({ height = 16, className }) => {
	const width = Math.round((4538 / 740) * height);
	return (
		<svg
			role="img"
			aria-label="Deskreen"
			className={className}
			viewBox="0 -740 4538 740"
			width={width}
			height={height}
			style={{ display: 'block', flexShrink: 0 }}
		>
			<path
				fill="currentColor"
				d="M693 -351Q693 -248 648 -168Q602 -88 518 -44Q435 0 325 0H62V-702H325Q436 -702 519 -658Q602 -614 648 -534Q693 -455 693 -351ZM519 -351Q519 -448 465 -502Q411 -556 314 -556H233V-148H314Q411 -148 465 -201Q519 -254 519 -351ZM1267 -238H880Q884 -186 914 -158Q943 -131 986 -131Q1050 -131 1075 -185H1257Q1243 -130 1206 -86Q1170 -42 1115 -17Q1060 8 992 8Q910 8 846 -27Q782 -62 746 -127Q710 -192 710 -279Q710 -366 746 -431Q781 -496 845 -531Q909 -566 992 -566Q1073 -566 1136 -532Q1199 -498 1234 -435Q1270 -372 1270 -288Q1270 -264 1267 -238ZM1095 -333Q1095 -377 1065 -403Q1035 -429 990 -429Q947 -429 918 -404Q888 -379 881 -333ZM1285 -183H1454Q1457 -154 1481 -136Q1505 -118 1540 -118Q1572 -118 1590 -130Q1607 -143 1607 -163Q1607 -187 1582 -198Q1557 -210 1501 -224Q1441 -238 1401 -254Q1361 -269 1332 -302Q1303 -336 1303 -393Q1303 -441 1330 -480Q1356 -520 1408 -543Q1459 -566 1530 -566Q1635 -566 1696 -514Q1756 -462 1765 -376H1607Q1603 -405 1582 -422Q1560 -439 1525 -439Q1495 -439 1479 -428Q1463 -416 1463 -396Q1463 -372 1488 -360Q1514 -348 1568 -336Q1630 -320 1669 -304Q1708 -289 1738 -254Q1767 -220 1768 -162Q1768 -113 1740 -74Q1713 -36 1662 -14Q1610 8 1542 8Q1469 8 1412 -17Q1355 -42 1322 -86Q1289 -129 1285 -183ZM2169 0 1999 -234V0H1828V-740H1999V-331L2168 -558H2379L2147 -278L2381 0ZM2747 -564V-383H2700Q2636 -383 2604 -356Q2572 -328 2572 -259V0H2401V-558H2572V-465Q2602 -511 2647 -538Q2692 -564 2747 -564ZM3307 -238H2920Q2924 -186 2954 -158Q2983 -131 3026 -131Q3090 -131 3115 -185H3297Q3283 -130 3246 -86Q3210 -42 3155 -17Q3100 8 3032 8Q2950 8 2886 -27Q2822 -62 2786 -127Q2750 -192 2750 -279Q2750 -366 2786 -431Q2821 -496 2885 -531Q2949 -566 3032 -566Q3113 -566 3176 -532Q3239 -498 3274 -435Q3310 -372 3310 -288Q3310 -264 3307 -238ZM3135 -333Q3135 -377 3105 -403Q3075 -429 3030 -429Q2987 -429 2958 -404Q2928 -379 2921 -333ZM3878 -238H3491Q3495 -186 3524 -158Q3554 -131 3597 -131Q3661 -131 3686 -185H3868Q3854 -130 3818 -86Q3781 -42 3726 -17Q3671 8 3603 8Q3521 8 3457 -27Q3393 -62 3357 -127Q3321 -192 3321 -279Q3321 -366 3356 -431Q3392 -496 3456 -531Q3520 -566 3603 -566Q3684 -566 3747 -532Q3810 -498 3846 -435Q3881 -372 3881 -288Q3881 -264 3878 -238ZM3706 -333Q3706 -377 3676 -403Q3646 -429 3601 -429Q3558 -429 3528 -404Q3499 -379 3492 -333ZM4481 -326V0H4311V-303Q4311 -359 4282 -390Q4253 -421 4204 -421Q4155 -421 4126 -390Q4097 -359 4097 -303V0H3926V-558H4097V-484Q4123 -521 4167 -542Q4211 -564 4266 -564Q4364 -564 4422 -500Q4481 -437 4481 -326Z"
			/>
		</svg>
	);
};
