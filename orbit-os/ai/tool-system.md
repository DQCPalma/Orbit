# Tool System

**Version:** 1.0  
**Status:** Architectural

## Purpose

Tools are typed, permission-aware interfaces through which AI reads or changes Orbit and connected systems. Models never receive direct infrastructure access.

## Contracts

Each tool defines intent, inputs, outputs, authority, idempotency, side effects, latency, errors, and audit requirements. Names and descriptions resist ambiguous use.

## Execution

A trusted runtime validates arguments and authorization, applies policy, manages credentials, invokes the domain service, and records the outcome.

## Safety

Separate read, propose, and act capabilities. Consequential tools require confirmation, scoped grants, simulation, or review based on risk.

## Ecosystem

External tools run within isolation, quotas, monitoring, and revocation. Tool availability is selected for the task rather than exposed wholesale.
