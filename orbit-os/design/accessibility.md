# Accessibility

**Version:** 1.0  
**Status:** Foundational

Accessibility is a condition of product quality. Orbit should support people with different visual, auditory, motor, cognitive, and situational needs without requiring a separate experience.

The goal is equivalent understanding, control, and outcome—not merely technical compliance.

## Keyboard Navigation

Every essential action and interactive element must be operable by keyboard alone. Focus order should follow the visual and logical sequence, and focus should move intentionally when context changes.

Custom shortcuts must be discoverable, remappable or avoidable where necessary, and must not interfere with text entry, browsers, or assistive technology.

## Focus States

Keyboard focus must always be visible and distinguishable from hover, selection, and error. Focus indicators should remain clear across themes, surfaces, and component states.

Do not remove focus without placing it somewhere meaningful. Dialogs and temporary surfaces must manage focus predictably and return it on close.

## Screen Readers

Use semantic structure and native controls whenever possible. Names, roles, values, relationships, errors, and live changes must be available programmatically.

Announcements should be concise and timely. Routine updates should not interrupt; consequential state changes and failures must be communicated.

## Contrast and Color

Text, controls, focus indicators, icons, and meaningful boundaries must meet appropriate contrast standards in every supported theme and state.

Color must never carry meaning alone. Pair it with text, shape, iconography, or structure.

## Touch and Motor Access

Targets should be large enough and separated enough to activate reliably. Essential actions must not depend on precision, complex gestures, dragging, or a time limit.

Where dragging is useful, provide an equivalent discrete action.

## Cognitive Accessibility

Use plain, consistent language and predictable patterns. Break complex tasks into meaningful stages, preserve entered information, and explain errors with a recovery path.

Avoid unnecessary animation, urgent messaging, dense choices, and memory-dependent flows.

## Responsive and Adaptive Use

Orbit must remain usable with browser zoom, text enlargement, high-contrast settings, reduced motion, different orientations, and reflow on narrow screens.

Content should not be clipped or require two-dimensional scrolling except where the content itself is inherently spatial.

## Inclusive Design

Test with varied abilities, devices, network conditions, languages, names, time formats, and cultural expectations. Do not assume one body, one input method, one household, or one working pattern.

Accessibility decisions should involve people affected by them. Automated checks support this work but cannot replace human evaluation.

## Standard

Accessibility requirements belong in component definitions, design review, implementation, and verification. A feature is not complete when its essential journey excludes users.
