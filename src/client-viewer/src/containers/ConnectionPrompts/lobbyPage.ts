import {
	ErrorMessage,
	type ErrorMessageType,
} from '../../components/ErrorDialog/ErrorMessageEnum';

export type ProblemPage = 'denied' | 'ended' | 'network' | 'unknown';
export type LobbyPage = 'open' | 'ask' | 'ok' | 'pick' | ProblemPage;

export interface LobbyState {
	/** The problem that stopped the connection, or null while everything goes on. */
	problem: ErrorMessageType | null;
	/** 1: waiting for host allow, 2: host allowed this device, 3: host choosing what to share. */
	step: number;
	/** The host answered and told this device its IP address. */
	isReached: boolean;
}

function problemPage(problem: ErrorMessageType): ProblemPage {
	switch (problem) {
		case ErrorMessage.DENY_TO_CONNECT:
			return 'denied';
		case ErrorMessage.DISCONNECTED:
			return 'ended';
		case ErrorMessage.WEBRTC_ERROR:
			return 'network';
		default:
			return 'unknown';
	}
}

/** The lobby page that fits what is known about the connection now. */
export function lobbyPage(state: LobbyState): LobbyPage {
	const { problem, step, isReached } = state;
	if (problem) return problemPage(problem);
	if (step >= 3) return 'pick';
	if (step === 2) return 'ok';
	return isReached ? 'ask' : 'open';
}
