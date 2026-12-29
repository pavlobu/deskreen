import type { Socket } from 'socket.io-client';
import { connectSocket } from '../../../../common/connectSocket';
import DesktopCapturerSourceType from '../../../../common/DesktopCapturerSourceType';
import type { Device } from '../../../../common/Device';
import getAppLanguage from '../../../../common/getAppLanguage';
import { IpcEvents } from '../../../../common/IpcEvents.enum';
import type { LocalPeerUser } from '../../../../common/LocalPeerUser';
import type { SendEncryptedMessagePayload } from '../../../../common/SendEncryptedMessagePayload';
import type WebRTCPeer from '../../../../shared/webrtc/WebRTCPeer';
import type { WebRtcVideoCodecMode } from '../../../../shared/webrtc/videoCodecAdaptation';
import { handleRecieveEncryptedMessage } from '../../utils/handleRecieveEncryptedMessage';
import { prepare as prepareMessage } from '../../utils/message';
import CompatibleFrameSender from './CompatibleFrameSender';
import getDesktopSourceStreamBySourceID, {
	type CaptureResolutionCap,
} from './getDesktopSourceStreamBySourceID';
import handleCreatePeer from './handleCreatePeer';
import handleSelfDestroy from './handleSelfDestroy';
import setDisplaySizeFromLocalStream from './handleSetDisplaySizeFromLocalStream';
import handleSocket from './handleSocket';
import NullUser from './NullUser';

type DisplaySize = { width: number; height: number };

export interface PartnerPeerUser {
	username: string;
}

export interface HostCaptureOptions {
	minFrameRate: number;
	maxFrameRate: number;
	cap?: CaptureResolutionCap;
}

export default class PeerConnection {
	sharingSessionID: string;
	roomID: string;
	socket: Socket;
	user: LocalPeerUser;
	partner: PartnerPeerUser;
	peer: WebRTCPeer | null;
	videoCodecMode: WebRtcVideoCodecMode;
	preferCompatibleImages = false;
	compatibleFrameSender: CompatibleFrameSender;
	desktopCapturerSourceID: string;
	localStream: MediaStream | null;
	isSocketRoomLocked: boolean;
	partnerDeviceDetails = {
		id: '',
		sharingSessionID: '',
		deviceOS: '',
		deviceType: '',
		deviceIP: '',
		deviceBrowser: '',
		deviceScreenWidth: 0,
		deviceScreenHeight: 0,
	} as Device;
	signalsDataToCallUser: string[];
	isCallStarted: boolean;
	onDeviceConnectedCallback: (device: Device) => void;
	displayID: string;
	sourceDisplaySize: DisplaySize | undefined;
	beforeunloadHandler: (() => void) | null = null;
	private sendQueue: Promise<void> = Promise.resolve();

	constructor(
		roomID: string,
		sharingSessionID: string,
		user: LocalPeerUser,
		port: string,
	) {
		this.sharingSessionID = sharingSessionID;
		this.isSocketRoomLocked = false;
		this.roomID = encodeURI(roomID);
		this.socket = connectSocket(port, this.roomID);
		this.user = user;
		this.partner = NullUser;
		this.peer = null;
		this.videoCodecMode = 'auto';
		this.compatibleFrameSender = new CompatibleFrameSender();
		this.desktopCapturerSourceID = '';
		this.signalsDataToCallUser = [];
		this.isCallStarted = false;
		this.localStream = null;
		this.displayID = '';
		this.sourceDisplaySize = undefined;
		this.onDeviceConnectedCallback = () => {
			// noop until UI layer registers callback
		};

		handleSocket(this);

		this.beforeunloadHandler = () => {
			this.socket.emit('USER_DISCONNECT');
		};
		window.addEventListener('beforeunload', this.beforeunloadHandler);
	}

	getCaptureOptions(): HostCaptureOptions {
		if (
			this.preferCompatibleImages ||
			this.videoCodecMode === 'vp8-compat' ||
			this.videoCodecMode === 'h264-baseline'
		) {
			return {
				minFrameRate: 15,
				maxFrameRate: 30,
				cap: {
					maxWidth: 1920,
					maxHeight: 1080,
				},
			};
		}
		return {
			minFrameRate: 15,
			maxFrameRate: 60,
		};
	}

	notifyClientWithNewLanguage(): void {
		setTimeout(async () => {
			await this.sendEncryptedMessage({
				type: 'APP_LANGUAGE',
				payload: {
					value: await getAppLanguage(),
				},
			});
		}, 1000);
	}

	async setDesktopCapturerSourceID(id: string): Promise<void> {
		this.desktopCapturerSourceID = id;
		if (process.env.RUN_MODE === 'test') return;

		// clear old display size when switching sources to ensure new source uses correct dimensions
		this.sourceDisplaySize = undefined;
		this.displayID = '';

		await this.setDisplayIDByDesktopCapturerSourceID();

		await this.handleCreatePeerAfterDesktopCapturerSourceIDWasSet();
	}

	async setDisplayIDByDesktopCapturerSourceID(): Promise<void> {
		if (
			!this.desktopCapturerSourceID.includes(DesktopCapturerSourceType.SCREEN)
		) {
			// clear display size for window sources
			this.sourceDisplaySize = undefined;
			return;
		}

		this.displayID = await window.electron.ipcRenderer.invoke(
			IpcEvents.GetSourceDisplayIDByDesktopCapturerSourceID,
			this.desktopCapturerSourceID,
		);

		if (this.displayID !== '') {
			// await to ensure sourceDisplaySize is set before creating stream
			await this.setDisplaySizeRetreivedFromMainProcess();
		}
	}

	async setDisplaySizeRetreivedFromMainProcess(): Promise<void> {
		const size: DisplaySize | 'undefined' =
			await window.electron.ipcRenderer.invoke(
				'get-display-size-by-display-id',
				this.displayID,
			);
		if (size !== 'undefined') {
			this.sourceDisplaySize = size;
		}
	}

	async handleCreatePeerAfterDesktopCapturerSourceIDWasSet(): Promise<void> {
		// If peer already exists, replace the track instead of tearing down WebRTC
		if (this.peer !== null && this.localStream) {
			try {
				const oldTrack = this.localStream.getVideoTracks()[0];
				if (!oldTrack) {
					await this.createPeer();
					if (!this.sourceDisplaySize) {
						setDisplaySizeFromLocalStream(this);
					}
					return;
				}

				const captureOptions = this.getCaptureOptions();
				const newStream = await getDesktopSourceStreamBySourceID(
					this.desktopCapturerSourceID,
					this.sourceDisplaySize?.width,
					this.sourceDisplaySize?.height,
					0.5,
					1,
					captureOptions.minFrameRate,
					captureOptions.maxFrameRate,
					captureOptions.cap,
				);
				const newVideoTrack = newStream.getVideoTracks()[0];

				if (!newVideoTrack) {
					await this.createPeer();
					if (!this.sourceDisplaySize) {
						setDisplaySizeFromLocalStream(this);
					}
					return;
				}

				const oldStream = this.localStream;

				if (!this.preferCompatibleImages) {
					await this.peer.replaceTrack(oldTrack, newVideoTrack, oldStream);
				}

				oldTrack.stop();
				oldStream.getTracks().forEach((track) => {
					if (track.id !== newVideoTrack.id) {
						track.stop();
					}
				});

				this.localStream = newStream;
				this.compatibleFrameSender.setStream(newStream);

				if (
					this.desktopCapturerSourceID.includes(
						DesktopCapturerSourceType.SCREEN,
					)
				) {
					setDisplaySizeFromLocalStream(this);
				} else {
					this.sourceDisplaySize = undefined;
				}
			} catch (error) {
				console.error('Failed to replace stream track:', error);
				await this.createPeer();
				if (!this.sourceDisplaySize) {
					setDisplaySizeFromLocalStream(this);
				}
			}
		} else {
			await this.createPeer();
			if (!this.sourceDisplaySize) {
				setDisplaySizeFromLocalStream(this);
			}
		}
	}

	setOnDeviceConnectedCallback(callback: (device: Device) => void): void {
		this.onDeviceConnectedCallback = callback;
	}

	async denyConnectionForPartner(): Promise<void> {
		await this.sendEncryptedMessage({
			type: 'DENY_TO_CONNECT',
			payload: {},
		});
		this.disconnectPartner();
	}

	sendUserAllowedToConnect(): void {
		void this.sendEncryptedMessage({
			type: 'ALLOWED_TO_CONNECT',
			payload: {},
		});
	}

	async disconnectByHostMachineUser(deviceId: string): Promise<void> {
		if (this.partnerDeviceDetails.id !== deviceId) {
			return;
		}
		await this.sendEncryptedMessage({
			type: 'DISCONNECT_BY_HOST_MACHINE_USER',
			payload: {},
		});
		this.disconnectPartner();
		this.selfDestroy();
	}

	disconnectPartner(): void {
		this.socket.emit('DISCONNECT_SOCKET_BY_DEVICE_IP', {
			ip: this.partnerDeviceDetails.deviceIP,
		});

		this.partnerDeviceDetails = {} as Device;
	}

	selfDestroy(): void {
		handleSelfDestroy(this);
	}

	emitUserEnter(): void {
		this.socket.emit('USER_ENTER', {
			username: this.user.username,
		});
	}

	sendEncryptedMessage(payload: SendEncryptedMessagePayload): Promise<void> {
		this.sendQueue = this.sendQueue
			.then(async () => {
				if (!this.socket || !this.user || !this.partner?.username) return;
				const msg = await prepareMessage(payload, this.user);
				this.socket.emit('MESSAGE', msg.toSend);
			})
			.catch((error: unknown) => {
				console.error('Failed to send serialized socket message:', error);
			});
		return this.sendQueue;
	}

	receiveEncryptedMessage(payload: ReceiveEncryptedMessagePayload): void {
		if (!this.user) return;
		void handleRecieveEncryptedMessage(this, payload);
	}

	callPeer(): void {
		if (process.env.RUN_MODE === 'test') return;
		if (this.isCallStarted) return;
		this.isCallStarted = true;

		const queuedSignals = this.signalsDataToCallUser.splice(0);
		for (const data of queuedSignals) {
			void this.sendEncryptedMessage({
				type: 'CALL_USER',
				payload: {
					signalData: data,
				},
			});
		}
	}

	createPeer(): Promise<void> {
		return handleCreatePeer(this);
	}

	toggleLockRoom(isConnected: boolean): void {
		this.socket.emit('TOGGLE_LOCK_ROOM');
		this.isSocketRoomLocked = isConnected;
	}
}
