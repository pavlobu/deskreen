import type React from 'react';
import { useTranslation } from 'react-i18next';
import Icon from '@renderer/ui/Icon';
import { stepPreview, type TutorialDef } from './content';
import { StageView } from './StageView';
import type { TutorialTexts } from './words';

interface TutorialStepsProps {
	tutorial: TutorialDef;
	texts: TutorialTexts;
	onTry?: (index: number) => void;
}

/** All steps of a tutorial at once, each with its picture. */
const TutorialSteps: React.FC<TutorialStepsProps> = ({
	tutorial,
	texts: { words, translate },
	onTry,
}) => {
	const { t } = useTranslation();
	return (
		<div className="ob-vg-steps">
			{tutorial.steps.map((step, index) => (
				<article className="ob-vg-step" key={step.t}>
					<div className="ob-vg-pic">
						<StageView
							scene={{ ...stepPreview(step), tap: null }}
							words={words}
							isThumb
						/>
					</div>
					<div className="ob-vg-step-body">
						<b>{`${index + 1}. ${translate(step.t)}`}</b>
						<p>{translate(step.x)}</p>
						<span className="ob-vg-step-do">
							<Icon name={step.free ? 'player-play' : 'pointer'} size={14} />
							<span>{translate(step.h)}</span>
						</span>
						{step.tip && <p className="ob-vg-step-tip">{translate(step.tip)}</p>}
						{onTry && (
							<button
								type="button"
								className="dk-button dk-button--tertiary dk-button--sm"
								onClick={() => onTry(index)}
							>
								{t('onboarding-try-step')}
							</button>
						)}
					</div>
				</article>
			))}
		</div>
	);
};

export default TutorialSteps;
