# Motion

**Version:** 1.0  
**Status:** Foundational

Motion in Orbit exists to explain change, provide feedback, and preserve orientation. It must never exist only because it looks appealing.

## Purpose

Use motion to:

- Connect an action to its result.
- Show where an element came from or went.
- Clarify hierarchy when surfaces open or close.
- Indicate progress or direct attention to a meaningful change.
- Support manipulation such as dragging or reordering.

If motion does not improve understanding, remove it.

## Performance

Interaction feedback should begin immediately and remain smooth on supported devices. Motion must not delay input, block navigation, or make the interface feel heavier.

Prefer simple transitions that can perform consistently. Degrade gracefully when devices, browsers, or workload cannot sustain the intended effect.

## Feedback

Pressed, selected, expanded, moved, saved, and failed states should be perceptible. Feedback should occur near the source of action and match the certainty of the result.

Animation must not turn an unverified outcome into apparent success.

## Timing

Most transitions should be brief enough to preserve momentum. Entering or expanding may be slightly slower than leaving or dismissing because users need to understand new context.

Use consistent timing families rather than arbitrary durations. Long-running operations require progress communication, not a longer decorative animation.

## Spatial Logic

Movement should follow a coherent origin and destination. Overlays, panels, and shared elements should behave consistently so users can build a stable mental model.

Avoid simultaneous movement in several regions unless the changes are causally related.

## Reduced Motion

Respect system reduced-motion preferences and provide experiences that retain all information without spatial animation. Replace large movement, parallax, zoom, and repeated pulsing with immediate changes or subtle fades where appropriate.

Reduced motion support is part of the initial behavior specification, not a later override.

## Prohibited Uses

Do not use motion to decorate idle screens, manufacture urgency, prolong success, hide latency, or demand attention repeatedly.
