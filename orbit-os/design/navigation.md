# Navigation

**Version:** 1.0  
**Status:** Foundational

Navigation should help people answer three questions without effort: where am I, what can I do here, and how do I reach the next relevant place?

Orbit should organize navigation around stable user concepts—workspaces, commitments, availability, people, and settings—not around internal product architecture.

## Global Navigation

Global navigation contains destinations that remain relevant across the product. It should be small, stable, and ordered by frequency and importance.

Switching identity or workspace must be explicit because it changes context and authority. Global actions should not compete with the primary work of the current view.

## Workspace Navigation

Workspace navigation reflects the active workspace and the user's role within it. It should expose shared scheduling, members, and configuration only when available and permitted.

Personal identity and active workspace must remain visually and conceptually distinct. Hiding an unavailable action is a convenience; permissions remain enforced by the system.

## Progressive Disclosure

Show the common path first. Secondary views, advanced filters, configuration, and infrequent actions should appear when context indicates that they are relevant.

Disclosure should preserve orientation. Opening more detail must not make users lose the object or decision they were working with.

## Search-First Thinking

Search should provide a direct path to known people, commitments, meeting types, settings, and actions. It should reduce navigation cost, not become the only way to discover the product.

Search results should be grouped by meaning, respect workspace and permission boundaries, and support keyboard use. Commands may accelerate familiar actions, but must use the same language and rules as the visible interface.

## Desktop Navigation

Desktop layouts may keep stable global and workspace navigation visible when space allows. The content area should remain primary and adapt to the task rather than fill the screen with permanent panels.

Keyboard navigation and shortcuts should support frequent workflows. Shortcuts must be discoverable, avoid conflict with assistive technology and browsers, and never be required.

## Mobile Navigation

Mobile navigation should prioritize the few destinations and actions needed while moving. It should not reproduce the desktop sidebar at a smaller size.

Primary destinations should remain reachable with one hand. Secondary navigation may use contextual menus or drill-in flows, with clear titles and dependable back behavior. Scheduling and booking must work completely without horizontal overflow or precision gestures.

## Navigation Rules

- Preserve location and relevant state when users move away and return.
- Use one stable name for each destination and concept.
- Avoid navigation for actions that can complete safely in context.
- Make destructive, administrative, and cross-workspace transitions explicit.
- Never use hidden gestures as the only path to essential functionality.
- Prefer a shallow, coherent structure over many parallel destinations.
