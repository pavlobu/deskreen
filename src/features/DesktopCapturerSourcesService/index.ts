/* eslint-disable no-async-promise-executor */
/* eslint-disable @typescript-eslint/no-unused-vars */

import { desktopCapturer, DesktopCapturerSource } from 'electron';
import Logger from '../../main/utils/LoggerWithFilePrefix';
import DesktopCapturerSourceType from '../../common/DesktopCapturerSourceType';

export interface DesktopCapturerSourceWithType {
	source: import('electron').DesktopCapturerSource;
	type: import('../../common/DesktopCapturerSourceType').default;
}

export function getSourceTypeFromSourceID(
	id: string,
): DesktopCapturerSourceType {
	if (id.includes(DesktopCapturerSourceType.SCREEN)) {
		return DesktopCapturerSourceType.SCREEN;
	}
	return DesktopCapturerSourceType.WINDOW;
}

type SourcesDisappearListener = (ids: string[]) => void;
type SharingSessionID = string;

class DesktopCapturerSourcesService {
	sources: Map<string, DesktopCapturerSourceWithType>;

	lastAvailableScreenIDs: string[];

	lastAvailableWindowIDs: string[];

	onWindowClosedListeners: Map<SharingSessionID, SourcesDisappearListener[]>;

	onScreenDisconnectedListeners: Map<
		SharingSessionID,
		SourcesDisappearListener[]
	>;

	log = new Logger(__filename);

	private readonly refreshes = new Map<
		DesktopCapturerSourceType,
		Promise<void>
	>();

	portalSelectionPromise: Promise<DesktopCapturerSource | null> | null;

	constructor() {
		this.sources = new Map<string, DesktopCapturerSourceWithType>();
		this.lastAvailableScreenIDs = [];
		this.lastAvailableWindowIDs = [];
		this.onWindowClosedListeners = new Map<
			SharingSessionID,
			SourcesDisappearListener[]
		>();
		this.onScreenDisconnectedListeners = new Map<
			SharingSessionID,
			SourcesDisappearListener[]
		>();
		this.portalSelectionPromise = null;
		this.startPollForInactiveListenersLoop();
	}

	getSourcesMap(): Map<string, DesktopCapturerSourceWithType> {
		return this.sources;
	}

	getScreenSources(): DesktopCapturerSource[] {
		const screenSources: DesktopCapturerSource[] = [];
		[...this.sources.keys()].forEach((key) => {
			const source = this.sources.get(key);
			if (!source) return;
			if (source.type === DesktopCapturerSourceType.SCREEN) {
				screenSources.push(source.source);
			}
		});
		return screenSources;
	}

	getAppWindowSources(): DesktopCapturerSource[] {
		const appWindowSources: DesktopCapturerSource[] = [];
		[...this.sources.keys()].forEach((key) => {
			const source = this.sources.get(key);
			if (!source) return;
			if (source.type === DesktopCapturerSourceType.WINDOW) {
				appWindowSources.push(source.source);
			}
		});
		return appWindowSources;
	}

	getSourceDisplayIDByDisplayCapturerSourceID(sourceID: string): string {
		let displayID = '';
		[...this.sources.keys()].forEach((key) => {
			const source = this.sources.get(key);
			if (!source) return;
			if (source.source.id === sourceID) {
				displayID = source.source.display_id;
			}
		});
		return displayID;
	}

	addWindowClosedListener(
		_sharingSessionID: string,
		_callback: SourcesDisappearListener,
	): void {
		// TODO: implement logic
	}

	addScreenDisconnectedListener(
		_sharingSessionID: string,
		_callback: SourcesDisappearListener,
	): void {
		// TODO: implement logic
	}

	// Opening or refreshing the picker is the only time thumbnails are
	// needed. Polling every window also starts capture sessions during a share.
	private async updateDesktopCapturerSources(
		type: DesktopCapturerSourceType,
	): Promise<void> {
		const capturerSources = await desktopCapturer.getSources({
			types: [type],
			thumbnailSize: { width: 500, height: 500 },
			fetchWindowIcons: type === DesktopCapturerSourceType.WINDOW,
		});
		for (const [id, entry] of this.sources) {
			if (entry.type === type) this.sources.delete(id);
		}
		capturerSources.forEach((source) => {
			this.sources.set(source.id, { type, source });
		});
	}

	refreshDesktopCapturerSources(
		type: DesktopCapturerSourceType,
	): Promise<void> {
		const pending = this.refreshes.get(type);
		if (pending) return pending;
		const refresh = this.updateDesktopCapturerSources(type)
			.catch((error) => {
				this.log.error(error);
			})
			.finally(() => this.refreshes.delete(type));
		this.refreshes.set(type, refresh);
		return refresh;
	}

	async requestPortalSource(
		types: DesktopCapturerSourceType[],
	): Promise<DesktopCapturerSource | null> {
		if (this.portalSelectionPromise) {
			return this.portalSelectionPromise;
		}

		this.portalSelectionPromise = (async () => {
			try {
				const sources = await desktopCapturer.getSources({
					types,
					thumbnailSize: { width: 500, height: 500 },
					fetchWindowIcons: types.includes(DesktopCapturerSourceType.WINDOW),
				});
				if (sources.length === 0) {
					return null;
				}
				const selectedSourcesMap = new Map<
					string,
					DesktopCapturerSourceWithType
				>(this.sources);
				const defaultType = types.length === 1 ? types[0] : undefined;

				sources.forEach((source) => {
					selectedSourcesMap.set(source.id, {
						type: defaultType ?? getSourceTypeFromSourceID(source.id),
						source,
					});
				});

				this.sources = selectedSourcesMap;

				return sources[0];
			} catch (error) {
				this.log.error(error);
				return null;
			} finally {
				this.portalSelectionPromise = null;
			}
		})();

		return this.portalSelectionPromise;
	}

	startPollForInactiveListenersLoop(): void {
		setInterval(
			() => {
				// TODO: implement logic
				// if session ID no longer exists in SharingSessionsService -> remove its listener object
			},
			1000 * 60 * 60,
		); // runs every hour in infinite loop
	}

	checkForClosedWindows(): void {
		// TODO: implement logic
		// const isSomeWindowsClosed = false;
		// const closedWindowsIDs: string[] = [];
		// if (isSomeWindowsClosed) {
		//   this.notifyOnWindowsClosedListeners(closedWindowsIDs);
		// }
	}

	notifyOnWindowsClosedListeners(_closedWindowsIDs: string[]): void {
		// TODO: implement logic
	}

	checkForScreensDisconnected(): void {
		// TODO: implement logic
		// const isSomeScreensDisconnected = false;
		// const disconnectedScreensIDs: string[] = [];
		// if (isSomeScreensDisconnected) {
		//   this.notifyOnScreensDisconnectedListeners(disconnectedScreensIDs);
		// }
	}

	notifyOnScreensDisconnectedListeners(
		_disconnectedScreensIDs: string[],
	): void {
		// TODO: implement logic
	}
}

export default DesktopCapturerSourcesService;
