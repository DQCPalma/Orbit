const actionType = title => {
  if (/reschedule/i.test(title)) return 'calendar.reschedule';
  if (/calendar|focus block|book appointment/i.test(title)) return 'calendar.create';
  if (/invite|confirm participant|confirm group/i.test(title)) return 'invite.prepare';
  if (/email|confirmation/i.test(title)) return 'email.prepare';
  if (/notification|reminder/i.test(title)) return 'notification.prepare';
  return 'coordination.prepare';
};

export function createExecutionPlan(decision) {
  const actions = decision.selectedOption.requiredActions.map((title, index) => {
    const type = actionType(title);
    return { id: `action_${index + 1}`, order: index + 1, title, type, status: 'planned', irreversible: type.startsWith('calendar.'), sideEffectExecuted: false };
  });
  return {
    actions,
    confirmation: { required: true, status: 'pending', scope: actions.filter(item => item.irreversible).map(item => item.id) },
    drafts: {
      invite: actions.some(item => item.type === 'invite.prepare') ? { status: 'draft', recipients: [] } : null,
      email: actions.some(item => item.type === 'email.prepare') ? { status: 'draft', subject: '', body: '' } : null,
      notifications: actions.filter(item => item.type === 'notification.prepare').map(item => ({ status: 'planned' }))
    }
  };
}

export async function executeConfirmedPlan(plan, { confirmed = false, adapters = {} } = {}) {
  if (!confirmed) return { status: 'confirmation-required', executed: [], plan };
  const executed = [];
  for (const action of plan.actions) {
    const adapter = adapters[action.type];
    if (!adapter) { executed.push({ ...action, status: 'prepared', sideEffectExecuted: false }); continue; }
    const result = await adapter(action);
    executed.push({ ...action, status: 'executed', sideEffectExecuted: true, result });
  }
  return { status: 'executed', executed, confirmation: { required: true, status: 'confirmed' } };
}
