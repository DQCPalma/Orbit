# Conceptual Contracts

**Version:** 0.1  
**Status:** Non-runtime reference

These TypeScript-style interfaces communicate boundaries and semantics. They are not production types and do not prescribe storage, transport, or framework choices.

```ts
type ID = string;
type Instant = string;
type Confidence = number; // 0..1

interface CoordinateRequest {
  requestId: ID;
  actorId: ID;
  intent: Intent | { text: string };
  context?: Context;
  requestedMode: "advise" | "decide" | "execute";
  authority: AuthorityScope;
  idempotencyKey?: string;
}

interface CoordinateResponse {
  requestId: ID;
  intent: Intent;
  contextRevision?: ID;
  options: CoordinationOption[];
  decision?: Decision;
  plan?: Plan;
  results?: ExecutionResult[];
  questions: ClarificationQuestion[];
  status: "needs-context" | "needs-decision" | "planned" | "executing" | "completed" | "failed";
}

interface Intent {
  id: ID;
  kind: string;
  objective: string;
  actorId: ID;
  participantIds: ID[];
  successCriteria: string[];
  urgency?: "low" | "normal" | "high";
  ambiguity: string[];
  confidence: Confidence;
  createdAt: Instant;
}

interface Context {
  id: ID;
  intentId: ID;
  revision: number;
  facts: ContextFact[];
  constraints: Constraint[];
  preferences: Preference[];
  resources: ResourceRef[];
  gaps: string[];
  assembledAt: Instant;
}

interface ContextFact {
  key: string;
  value: unknown;
  source: SourceRef;
  observedAt: Instant;
  validUntil?: Instant;
}

interface Constraint {
  id: ID;
  ownerId: ID;
  kind: string;
  rule: unknown;
  strength: "hard" | "soft";
  source: SourceRef;
  validUntil?: Instant;
}

interface Preference {
  id: ID;
  ownerId: ID;
  kind: string;
  value: unknown;
  weight: number;
  source: SourceRef;
  validUntil?: Instant;
}

interface CoordinationOption {
  id: ID;
  intentId: ID;
  revision: number;
  summary: string;
  proposedOutcome: unknown;
  satisfiedConstraintIds: ID[];
  unsatisfiedConstraintIds: ID[];
  preferenceScore?: number;
  assumptions: string[];
  tradeOffs: string[];
  expiresAt?: Instant;
}

interface Decision {
  id: ID;
  intentId: ID;
  optionId?: ID;
  optionRevision?: number;
  decisionMakerId: ID;
  outcome: "selected" | "rejected" | "needs-more-information";
  authority: AuthorityScope;
  rationale?: string;
  approvalState: "not-required" | "pending" | "approved" | "denied";
  decidedAt: Instant;
}

interface Plan {
  id: ID;
  decisionId: ID;
  revision: number;
  actions: Action[];
  completionCriteria: string[];
  reviewPoints: string[];
  status: "draft" | "approved" | "running" | "completed" | "failed" | "cancelled";
}

interface Action {
  id: ID;
  planId: ID;
  kind: string;
  executor: "orbit" | "human" | "agent" | "provider";
  adapterId?: ID;
  input: unknown;
  dependsOn: ID[];
  preconditions: string[];
  idempotencyKey: string;
  approvalRequired: boolean;
}

interface ExecutionResult {
  id: ID;
  actionId: ID;
  attempt: number;
  status: "succeeded" | "partial" | "rejected" | "retryable-failure" | "permanent-failure" | "cancelled" | "unknown";
  output?: unknown;
  providerReference?: string;
  errorCode?: string;
  safeMessage?: string;
  observedAt: Instant;
}

interface ProviderAdapter {
  id: ID;
  provider: string;
  capabilities(): Promise<AdapterCapability[]>;
  validate(action: Action): Promise<ValidationResult>;
  execute(action: Action, credentialRef: ID): Promise<ExecutionResult>;
  reconcile(providerReference: string): Promise<ExecutionResult>;
  compensate?(result: ExecutionResult): Promise<ExecutionResult>;
}

interface AuthorityScope {
  subjectId: ID;
  permissions: string[];
  boundaries: string[];
  expiresAt?: Instant;
}

interface SourceRef { type: string; id: string; }
interface ResourceRef { type: string; id: string; }
interface AdapterCapability { kind: string; operations: string[]; }
interface ValidationResult { valid: boolean; issues: string[]; }
interface ClarificationQuestion { id: ID; question: string; required: boolean; }
```

## Contract rules

- Contract versions change explicitly; consumers do not depend on incidental fields.
- Domain objects are projected into Core contracts rather than replaced by them.
- Provider payloads remain behind adapters.
- Sensitive credentials are referenced, never embedded.
- All write requests carry actor, authority, and idempotency context.
- Execution results are append-only observations; reconciliation may supersede status but not erase history.
