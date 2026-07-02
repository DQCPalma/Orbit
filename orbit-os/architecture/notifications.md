# Notifications Architecture

**Version:** 1.0  
**Status:** Architectural

## Role

Notifications communicate relevant changes users cannot reasonably observe in context. They are operational outputs of domain events, not an engagement channel.

## Pipeline

Domains emit durable events; notification policy determines audience, urgency, channel, locale, deduplication, and preference. Delivery adapters handle provider-specific work asynchronously.

## Channels

Begin with email and in-product feedback, then add channels only when user need is clear. Each channel shares one semantic event and consistent state.

## Reliability

Deliveries are idempotent, retryable, observable, and recorded without storing unnecessary message content. Provider acceptance is distinguished from user delivery.

## Control

Respect workspace policy, user preference, quiet periods, legal requirements, and unavoidable transactional notices.
