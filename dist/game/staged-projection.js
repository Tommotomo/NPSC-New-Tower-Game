// Validation replays a pending action from its committed inputs. The replay
// can append receipts, but only reads historical lines and never rewinds.
export function cloneStagedBase(state) {
  const {pendingReply,turnCheckpoints,log,...domain}=state;
  return {...structuredClone(domain),log:log.slice()};
}
