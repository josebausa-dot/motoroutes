import { useState, type JSX } from 'react';
import { WelcomeMotorcycleStep } from './components/welcome/WelcomeMotorcycleStep';
import {
  WelcomeIntroStep,
  WelcomeLocationStep,
  WelcomeSafetyStep,
  type WelcomeStepProps,
} from './components/welcome/WelcomeSteps';

export type WelcomeStep = 'intro' | 'location' | 'safety' | 'motorcycle';

/** Every screen of the first-time welcome, in order. */
export const ALL_WELCOME_STEPS: readonly WelcomeStep[] = ['intro', 'location', 'safety', 'motorcycle'];

const stepComponents: Record<WelcomeStep, (props: WelcomeStepProps) => JSX.Element> = {
  intro: WelcomeIntroStep,
  location: WelcomeLocationStep,
  safety: WelcomeSafetyStep,
  motorcycle: WelcomeMotorcycleStep,
};

interface WelcomeScreenProps {
  /** All four screens, or only 'safety' when SAFETY_NOTICE_VERSION went up. */
  steps: readonly WelcomeStep[];
  onFinish: () => void;
}

/**
 * First-time welcome (Figma "Bienvenida" 1–4). It is not part of the navigation:
 * App shows it instead of the tabs the first time, or over them afterwards.
 */
export default function WelcomeScreen({ steps, onFinish }: WelcomeScreenProps) {
  const [index, setIndex] = useState(0);
  const Step = stepComponents[steps[index]];
  const onNext = () => (index + 1 < steps.length ? setIndex(index + 1) : onFinish());
  return (
    <Step
      key={steps[index]}
      progress={steps.length > 1 ? { step: index, total: steps.length } : null}
      onNext={onNext}
    />
  );
}
