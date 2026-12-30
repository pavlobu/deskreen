import { useId } from 'react';

/** Small drawings of what a host can share. They stand in the pictures of the connection pages. */
export type MiniScreenKind = 'desk' | 'slides' | 'web' | 'notes';

export default function MiniScreen({ kind }: { kind: MiniScreenKind }) {
	const id = useId().replace(/\W/g, '');
	const skyId = `${id}sky`;
	const glowId = `${id}glow`;

	return (
		<svg
			aria-hidden="true"
			className="vw-mini"
			viewBox="0 0 80 50"
			preserveAspectRatio="xMidYMid slice"
		>
			<defs>
				<linearGradient id={skyId} x1="0" y1="0" x2="1" y2="1">
					<stop stopColor="#5b7cf5" />
					<stop offset="1" stopColor="#8f5bf0" />
				</linearGradient>
				<radialGradient id={glowId} cx="1" cy="0" r="1">
					<stop stopColor="#5a6bff" stopOpacity=".7" />
					<stop offset="1" stopColor="#5a6bff" stopOpacity="0" />
				</radialGradient>
			</defs>
			{kind === 'desk' ? (
				<>
					<rect width="80" height="50" fill={`url(#${skyId})`} />
					<rect x="8" y="8" width="44" height="29" rx="3" fill="#fff" />
					<rect x="8" y="8" width="44" height="6" rx="3" fill="#dfe4f3" />
					<path
						d="M14 21h20M14 26h30M14 31h24"
						stroke="#9aa4c4"
						strokeWidth="2.4"
						strokeLinecap="round"
					/>
					<rect x="45" y="19" width="27" height="22" rx="3" fill="#1e2233" />
					<path
						d="M50 26h12M50 31h17M50 36h9"
						stroke="#8fa6ff"
						strokeWidth="2.2"
						strokeLinecap="round"
					/>
					<rect
						x="24"
						y="44"
						width="32"
						height="4"
						rx="2"
						fill="#fff"
						opacity=".7"
					/>
				</>
			) : kind === 'slides' ? (
				<>
					<rect width="80" height="50" fill="#1b2350" />
					<rect width="80" height="50" fill={`url(#${glowId})`} />
					<path
						d="M9 13h15"
						stroke="#9fe1f5"
						strokeWidth="2.4"
						strokeLinecap="round"
					/>
					<path
						d="M9 21h30M9 27h21"
						stroke="#fff"
						strokeWidth="4"
						strokeLinecap="round"
					/>
					<path
						d="M9 36h24"
						stroke="#aab4e6"
						strokeWidth="2.2"
						strokeLinecap="round"
					/>
					<path
						d="M50 42v-8M57 42V29M64 42v-17M71 42V14"
						stroke="#7f9bff"
						strokeWidth="4.4"
						strokeLinecap="round"
					/>
				</>
			) : kind === 'web' ? (
				<>
					<rect width="80" height="50" fill="#fff" />
					<rect width="80" height="9" fill="#e6eaf6" />
					<rect x="16" y="2.6" width="48" height="4" rx="2" fill="#fff" />
					<rect x="7" y="15" width="31" height="21" rx="2.5" fill="#a9c4ff" />
					<path
						d="M45 18h27M45 24h21M45 30h25M7 42h50"
						stroke="#b7bfd8"
						strokeWidth="2.4"
						strokeLinecap="round"
					/>
				</>
			) : (
				<>
					<rect width="80" height="50" fill="#fff6dc" />
					<rect width="22" height="50" fill="#f4e3b4" />
					<path
						d="M5 10h12M5 18h9M5 26h11"
						stroke="#c79c3a"
						strokeWidth="2.2"
						strokeLinecap="round"
					/>
					<path
						d="M29 12h27"
						stroke="#6b5a2c"
						strokeWidth="3.2"
						strokeLinecap="round"
					/>
					<path
						d="M29 21h42M29 28h36M29 35h40"
						stroke="#cbb888"
						strokeWidth="2.2"
						strokeLinecap="round"
					/>
				</>
			)}
		</svg>
	);
}
