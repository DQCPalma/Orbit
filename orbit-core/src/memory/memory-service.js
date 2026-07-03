export class MemoryService {
  constructor({ maxHistory = 50 } = {}) {
    this.maxHistory = maxHistory;
    this.users = new Map();
  }

  profile(actorId) {
    if (!this.users.has(actorId)) this.users.set(actorId, { preferences: [], history: [], favourites: [], patterns: {}, feedback: [] });
    return this.users.get(actorId);
  }

  context(actorId) {
    const profile = this.profile(actorId);
    return {
      savedPreferences: [...profile.preferences],
      history: profile.history.map(item => ({ ...item })),
      patterns: Object.entries(profile.patterns).map(([category, count]) => ({ category, count })),
      favourites: [...profile.favourites]
    };
  }

  remember(actorId, coordination) {
    const profile = this.profile(actorId);
    const category = coordination.intent.classification?.category || coordination.intent.category;
    profile.history.unshift({ id: coordination.id, category, goal: coordination.intent.goal, option: coordination.decision.selectedOption.title, createdAt: coordination.createdAt });
    profile.history = profile.history.slice(0, this.maxHistory);
    profile.patterns[category] = (profile.patterns[category] || 0) + 1;
    for (const preference of coordination.intent.preferences || []) {
      const value = preference.value || String(preference);
      if (!profile.preferences.includes(value)) profile.preferences.push(value);
    }
    return this.context(actorId);
  }

  favourite(actorId, value) {
    const profile = this.profile(actorId);
    if (!profile.favourites.includes(value)) profile.favourites.push(value);
  }

  learn(actorId, signal) {
    this.profile(actorId).feedback.push({ ...signal, recordedAt: new Date().toISOString() });
  }

  hydrate(actorId, snapshot = {}) {
    const profile = this.profile(actorId);
    profile.preferences = [...new Set(snapshot.preferences || [])];
    profile.history = (snapshot.history || []).slice(0, this.maxHistory).map(item => ({ ...item }));
    profile.favourites = [...new Set(snapshot.favourites || [])];
    profile.patterns = { ...(snapshot.patterns || {}) };
    profile.feedback = (snapshot.feedback || []).map(item => ({ ...item }));
    return this;
  }

  clear(actorId) { this.users.delete(actorId); }
}

export const defaultMemoryService = new MemoryService();
