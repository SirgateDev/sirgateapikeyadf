// Memory only. Each Vercel instance has its own copy, lost on restart/recycle.
const fresh = () => ({
  apiKeys: new Map(), sessions: new Map(), limits: new Map(), activity: [],
  statistics: { totalRequests: 0, successfulRequests: 0, failedRequests: 0 }
});
export const store = (globalThis.__sirgate ??= fresh());
