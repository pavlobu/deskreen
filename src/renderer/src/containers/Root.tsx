import type React from 'react';
import HomePage from '@renderer/containers/HomePage';
import { SettingsProvider } from './SettingsProvider';

const Root: React.FC = () => {
	return (
		<SettingsProvider>
			<HomePage />
		</SettingsProvider>
	);
};

export default Root;
