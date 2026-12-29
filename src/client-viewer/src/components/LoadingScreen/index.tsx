import type React from 'react';
import Logo from '../../ui/Logo';

const LoadingScreen: React.FC = () => {
	return (
		<div className="vw-load" role="status" aria-label="Loading">
			<div className="vw-load-l">
				<i aria-hidden="true" />
				<Logo size={58} />
			</div>
		</div>
	);
};

export default LoadingScreen;
