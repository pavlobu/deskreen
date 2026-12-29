import { resolve } from 'path';
import {
	defineConfig,
	externalizeDepsPlugin,
	bytecodePlugin,
} from 'electron-vite';
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-ignore
import react from '@vitejs/plugin-react';
import fs from 'fs-extra';
import { scaleTextPlugin } from './src/renderer/scaleTextPlugin';

// Custom Vite plugin to copy the 'client-viewer/dist' directory
const copyClientViewerStaticFiles = () => {
	return {
		name: 'copy-client-viewer-static-files', // A unique name for your plugin
		// The 'writeBundle' hook runs after the bundles have been written to disk
		async writeBundle() {
			const sourceDir = resolve(__dirname, 'src/client-viewer/dist');
			const destDir = resolve(__dirname, 'out/client-viewer');

			console.log(`Attempting to copy static files from: ${sourceDir}`);
			console.log(`To destination: ${destDir}`);

			try {
				// Ensure the destination directory exists and is empty before copying
				await fs.emptyDir(destDir);
				// Copy the entire contents of the source directory to the destination
				await fs.copy(sourceDir, destDir);
				console.log(
					'Successfully copied client-viewer/dist to out/client-viewer',
				);
			} catch (err) {
				console.error(`Error copying static files: ${err}`);
			}
		},
	};
};

export default defineConfig({
	main: {
		plugins: [externalizeDepsPlugin(), bytecodePlugin()],
	},
	preload: {
		build: {
			rollupOptions: {
				input: {
					index: resolve(__dirname, 'src/preload/index.ts'),
					helperRenderer: resolve(__dirname, 'src/preload/index.ts'),
					// webview: resolve(__dirname, 'src/preload/webview.js')
				},
			},
		},
		plugins: [externalizeDepsPlugin(), bytecodePlugin()],
	},
	renderer: {
		build: {
			rollupOptions: {
				input: {
					index: resolve(__dirname, 'src/renderer/index.html'),
					helperRenderer: resolve(
						__dirname,
						'src/renderer/peerConnectionHelperRendererWindowIndex.html',
					),
				},
			},
		},
		resolve: {
			alias: {
				'@renderer': resolve('src/renderer/src'),
				'@common': resolve('src/common'),
			},
		},
		plugins: [
			scaleTextPlugin(),
			react(),
			copyClientViewerStaticFiles(),
		],
	},
});
