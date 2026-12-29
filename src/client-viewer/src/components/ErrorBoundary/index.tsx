import React from 'react';

interface ErrorBoundaryState {
	hasError: boolean;
	errorMessage: string;
}

export default class ErrorBoundary extends React.Component<
	{ children: React.ReactNode },
	ErrorBoundaryState
> {
	constructor(props: { children: React.ReactNode }) {
		super(props);
		this.state = { hasError: false, errorMessage: '' };
	}

	static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
		return {
			hasError: true,
			errorMessage:
				error instanceof Error ? error.message : String(error ?? ''),
		};
	}

	componentDidCatch(error: unknown): void {
		console.error('[Deskreen Viewer] Uncaught UI error:', error);
	}

	render(): React.ReactNode {
		if (!this.state.hasError) {
			return this.props.children;
		}
		return (
			<div className="vw-lobby">
				<div className="vw-lost" role="alertdialog" aria-label="Viewer error">
					<h2>Something went wrong</h2>
					<p>
						{this.state.errorMessage ||
							'Please reload this page to reconnect to Deskreen CE.'}
					</p>
					<div className="vw-acts">
						<button
							type="button"
							className="vw-btn pri"
							onClick={() => window.location.reload()}
						>
							Reload
						</button>
					</div>
				</div>
			</div>
		);
	}
}
