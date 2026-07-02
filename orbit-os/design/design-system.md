# Design System

**Version:** 1.0  
**Status:** Foundational

Orbit's design system is a shared language for building calm, fast, and trustworthy interfaces. It should reduce design and engineering decisions while preserving enough flexibility for different coordination tasks.

The system is governed by meaning and behavior before visual style.

## Layout Philosophy

Layouts should establish one clear primary region and a small number of supporting regions. Content width, density, and alignment should follow the task: reading benefits from restraint; schedules and operational lists may use more space.

Responsive layouts should recompose by priority rather than merely shrink.

## Grid

Use a consistent underlying grid to align navigation, content, controls, and data. The grid should support readable text widths, dense operational views, and responsive transitions without visible rigidity.

Alignment should create relationships. Elements that do not share meaning should not appear grouped through accidental alignment.

## Border Radius

Radius communicates grouping and affordance. Use a restrained scale with smaller radii for compact controls and modestly larger radii for containers or temporary surfaces.

Excessive rounding makes operational software feel imprecise and weakens hierarchy. Similar components should use consistent shapes.

## Elevation

Elevation represents spatial or interaction hierarchy, not importance. Most content should remain on a flat plane.

Use elevation for temporary surfaces, overlays, menus, and objects actively moving above the page. Prefer structure, spacing, and borders before adding depth.

## Shadows

Shadows should be subtle, physically coherent, and rare. They may separate floating surfaces from content but should not decorate static cards or compensate for weak hierarchy.

## Cards

Cards are appropriate when content is independently selectable, movable, or grouped as a distinct object. Do not place every section inside a card.

A card should have clear internal hierarchy, predictable actions, and enough boundary to communicate grouping without visual weight.

## Forms

Forms should follow the user's mental sequence and ask only for information required at that moment. Use clear labels, sensible defaults, inline guidance, and validation near the source.

Preserve entered data across recoverable errors. Group related fields and divide long configuration into meaningful stages rather than arbitrary pages.

## Inputs

Inputs should look interactive, expose their state, and remain legible at every density. Labels remain visible beyond focus; placeholders provide examples, not identity.

Formatting, constraints, and errors should be communicated before or during entry when possible. Touch targets and keyboard behavior must match the input's purpose.

## Buttons

Buttons represent actions. Their label should describe the outcome with a verb and use a hierarchy that makes the primary action clear without hiding alternatives.

Use one primary action per decision region. Destructive actions require distinct language and treatment proportional to consequence. Disabled controls should not replace an explanation when users need to know how to proceed.

## Lists

Lists are the default structure for comparable or repeated operational information. Rows should align common attributes, support scanning, and keep frequent actions predictable.

Density should adapt to context and input method. Selection, focus, hover, unread, and changed states must remain distinguishable without relying on color alone.

## Empty States

Empty states should explain the current condition and, when appropriate, offer the most useful next action. They should not use celebration or illustration to disguise missing value.

Distinguish a genuinely empty state from no search results, unavailable data, filtered content, and permission restrictions.

## Loading States

Loading feedback should preserve layout and communicate progress without causing visual instability. Use immediate local feedback for actions, skeletons only when they meaningfully predict structure, and explicit progress for longer work.

Do not show a success state before success is known. If loading fails, preserve context and offer a clear recovery path.

## System Standard

Every pattern should specify its purpose, anatomy, states, behavior, content guidance, accessibility, and responsive adaptation. A design system component is complete only when those parts agree.
