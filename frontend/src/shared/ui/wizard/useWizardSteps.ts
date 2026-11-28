import { useState } from 'react'

/**
 * Step navigation of a wizard whose last step is „Prüfen“: a step opened from the review leads
 * straight back there with „Weiter“, while „Zurück“ walks the steps one by one again.
 */
export function useWizardSteps(stepCount: number) {
  const [activeStep, setActiveStep] = useState(0)
  const [returnToReview, setReturnToReview] = useState(false)
  const reviewStep = stepCount - 1

  return {
    activeStep,
    setActiveStep,
    reviewStep,
    isReview: activeStep === reviewStep,
    /** Makes the next „Weiter“ lead back to the review. */
    returnToReviewNext: () => setReturnToReview(true),
    next() {
      setActiveStep((step) => (returnToReview ? reviewStep : step + 1))
      setReturnToReview(false)
    },
    back() {
      setReturnToReview(false)
      setActiveStep((step) => step - 1)
    },
    /** Opens `step` from the review. */
    changeAt(step: number) {
      setReturnToReview(true)
      setActiveStep(step)
    },
  }
}
