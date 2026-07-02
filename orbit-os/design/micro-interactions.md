# Micro-Interactions

**Version:** 1.0  
**Status:** Foundational

Micro-interactions are small moments in which Orbit acknowledges intent, explains state, or helps users recover. Together they determine whether the product feels responsive and trustworthy.

They should be immediate, quiet, consistent, and proportional to consequence.

## Hover

Hover may reveal interactivity, secondary context, or optional actions on pointer devices. It should not move layout or become the only way to discover essential information.

Hover treatment remains subordinate to keyboard focus and selection.

## Press and Selection

Controls should acknowledge press immediately. Selection must remain visible after the pointer or focus moves away.

Feedback should identify the affected object and must not imply completion before the underlying action succeeds.

## Loading

Local actions receive local feedback. Preserve surrounding context and avoid replacing entire views when only one region is updating.

Short waits should not flicker. Longer waits should communicate what is happening and allow safe cancellation when possible. Skeletons should predict real structure rather than decorate delay.

## Success

Confirm meaningful completed outcomes near the place they occurred. Routine autosave may use quiet persistent state; consequential actions may require a concise confirmation.

Do not celebrate ordinary administration or interrupt the next action with unnecessary ceremony.

## Errors

Keep the user's work, identify what failed, and explain how to proceed. Place errors near their source and provide a summary only when several issues require orientation.

Retry should be safe, and repeated failure should offer a different recovery path.

## Notifications

Notifications exist for relevant change that users cannot reasonably observe in context. Use the least interruptive channel appropriate to urgency and consequence.

Group related updates, avoid duplicate messages across channels, and make notification controls understandable. Product promotion is not an operational notification.

## Dragging

Dragging should make the selected object, valid destinations, and resulting change clear. Movement should feel direct and remain smooth.

Provide a keyboard and discrete-action alternative. Commit consequential changes only when the destination is unambiguous, and allow reversal where practical.

## Scheduling

Selecting a time should reveal availability and conflicts without making the user calculate across time zones or participants. Tentative selection, validation, and confirmation must be distinct states.

When availability changes during the flow, explain what changed and preserve the user's intent by offering suitable alternatives.

## Saving and Autosave

Autosave should reduce effort without creating uncertainty. Show whether changes are unsaved, saving, saved, or failed when that distinction matters.

Leaving a view must not silently discard meaningful work.

## AI Interactions

AI should begin with the user's intent, not an open-ended performance. Suggestions should be clearly distinguished from facts and completed actions.

Show relevant assumptions, constraints, and authority at the point of decision. Users can accept, edit, reject, or stop AI work without penalty. Streaming or typing effects are used only when they reduce perceived waiting and never to imitate a person.

When AI acts, Orbit should record what initiated the action, what context was used, and what changed.

## The Orbit Feel

A well-designed micro-interaction says, quietly: the product heard you, understands the scope, and will not make you supervise it.
