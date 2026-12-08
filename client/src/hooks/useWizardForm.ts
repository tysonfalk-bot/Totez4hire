import { useState, useCallback } from "react";
import type { UseFormReturn, FieldValues, Path } from "react-hook-form";

export interface WizardStep<T extends FieldValues> {
  id: string;
  title: string;
  description?: string;
  fields: Path<T>[]; // Fields to validate for this step
}

export interface UseWizardFormOptions<T extends FieldValues> {
  form: UseFormReturn<T>;
  steps: WizardStep<T>[];
  onComplete?: (data: T) => void | Promise<void>;
}

export interface UseWizardFormReturn<T extends FieldValues> {
  currentStep: number;
  currentStepData: WizardStep<T>;
  isFirstStep: boolean;
  isLastStep: boolean;
  canGoNext: boolean;
  canGoBack: boolean;
  progress: number;
  totalSteps: number;
  goToStep: (stepIndex: number) => Promise<boolean>;
  nextStep: () => Promise<boolean>;
  prevStep: () => void;
  handleSubmit: () => Promise<void>;
}

/**
 * Custom hook for managing multi-step wizard forms with react-hook-form
 * 
 * Features:
 * - Step-by-step navigation with validation
 * - Progress tracking
 * - Field validation per step
 * - Form data persistence across steps
 * 
 * @example
 * const form = useForm<ToteFormData>();
 * const wizard = useWizardForm({
 *   form,
 *   steps: [
 *     { id: 'item', title: 'Item Details', fields: ['itemDescription', 'itemSize'] },
 *     { id: 'pickup', title: 'Pickup Location', fields: ['pickupCity', 'pickupAddress'] },
 *   ],
 *   onComplete: async (data) => { await createTote(data); }
 * });
 */
export function useWizardForm<T extends FieldValues>({
  form,
  steps,
  onComplete,
}: UseWizardFormOptions<T>): UseWizardFormReturn<T> {
  const [currentStep, setCurrentStep] = useState(0);

  const currentStepData = steps[currentStep];
  const isFirstStep = currentStep === 0;
  const isLastStep = currentStep === steps.length - 1;
  const totalSteps = steps.length;
  const progress = ((currentStep + 1) / totalSteps) * 100;

  /**
   * Validate fields for a specific step
   */
  const validateStep = useCallback(
    async (stepIndex: number): Promise<boolean> => {
      const step = steps[stepIndex];
      if (!step || step.fields.length === 0) return true;

      // Trigger validation for step fields
      const result = await form.trigger(step.fields as any);
      return result;
    },
    [form, steps]
  );

  /**
   * Navigate to a specific step
   * Validates current step before allowing navigation forward
   */
  const goToStep = useCallback(
    async (stepIndex: number): Promise<boolean> => {
      if (stepIndex < 0 || stepIndex >= steps.length) {
        return false;
      }

      // Allow backward navigation without validation
      if (stepIndex < currentStep) {
        setCurrentStep(stepIndex);
        return true;
      }

      // For forward navigation, validate all intermediate steps
      for (let i = currentStep; i < stepIndex; i++) {
        const isValid = await validateStep(i);
        if (!isValid) {
          // Stay on the first invalid step
          setCurrentStep(i);
          return false;
        }
      }

      setCurrentStep(stepIndex);
      return true;
    },
    [currentStep, steps.length, validateStep]
  );

  /**
   * Navigate to next step with validation
   */
  const nextStep = useCallback(async (): Promise<boolean> => {
    if (isLastStep) return false;

    const isValid = await validateStep(currentStep);
    if (!isValid) return false;

    setCurrentStep((prev) => Math.min(prev + 1, steps.length - 1));
    return true;
  }, [currentStep, isLastStep, steps.length, validateStep]);

  /**
   * Navigate to previous step (no validation needed)
   */
  const prevStep = useCallback(() => {
    setCurrentStep((prev) => Math.max(prev - 1, 0));
  }, []);

  /**
   * Handle final form submission
   */
  const handleSubmit = useCallback(async () => {
    // Validate all steps
    const isValid = await form.trigger();
    if (!isValid) {
      // Find first invalid step
      for (let i = 0; i < steps.length; i++) {
        const stepValid = await validateStep(i);
        if (!stepValid) {
          setCurrentStep(i);
          return;
        }
      }
      return;
    }

    // Execute onComplete callback
    if (onComplete) {
      await onComplete(form.getValues());
    }
  }, [form, steps, validateStep, onComplete]);

  const canGoNext = !isLastStep;
  const canGoBack = !isFirstStep;

  return {
    currentStep,
    currentStepData,
    isFirstStep,
    isLastStep,
    canGoNext,
    canGoBack,
    progress,
    totalSteps,
    goToStep,
    nextStep,
    prevStep,
    handleSubmit,
  };
}

