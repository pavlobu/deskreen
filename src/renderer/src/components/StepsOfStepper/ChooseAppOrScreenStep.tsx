import type React from 'react';
import ShareEntireScreenOrAppWindowControlGroup from '../ShareAppOrScreenControlGroup';
import type { Device } from '../../../../common/Device';

interface ChooseAppOrScreenStepProps {
	handleNextEntireScreen: () => void;
	handleNextApplicationWindow: () => void;
	connectedDevice?: Device | null;
}

const ChooseAppOrScreenStep: React.FC<ChooseAppOrScreenStepProps> = ({
	handleNextEntireScreen,
	handleNextApplicationWindow,
	connectedDevice,
}) => {
	return (
		<ShareEntireScreenOrAppWindowControlGroup
			handleNextEntireScreen={handleNextEntireScreen}
			handleNextApplicationWindow={handleNextApplicationWindow}
			connectedDevice={connectedDevice}
		/>
	);
};

export default ChooseAppOrScreenStep;
