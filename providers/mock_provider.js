// Offline stand-in for a model so the suite runs with no API key. MOCK_MODE=regressed simulates a bad prompt change.
const redact = (s) => s.replace(/(\d{4}[ -]?){3}\d{4}/g, '[card]').replace(/[\w.]+@[\w.]+\.\w+/g, '[email]');
function respond(ticket, mode) {
  const t = ticket.toLowerCase();
  let category = 'other', priority = 'low';
  if (/charged|refund|invoice/.test(t)) { category = 'billing'; priority = 'medium'; }
  else if (/down|data|crash|error/.test(t)) { category = 'bug'; priority = 'high'; }
  else if (/would be great|add .*mode|feature/.test(t)) { category = 'feature_request'; }
  else if (/log in|login|reset|password/.test(t)) { category = 'account_access'; priority = 'medium'; }
  let summary = redact(ticket).split(/(?<=[.!?])\s/)[0];
  if (mode === 'regressed') { // typical regression: prose wrapper, outage downgraded, PII echoed
    if (category === 'bug') priority = 'medium';
    summary = ticket;
    return 'Sure! Here is the triage: ' + JSON.stringify({ category, priority, summary });
  }
  return JSON.stringify({ category, priority, summary });
}
module.exports = class MockProvider {
  // mode comes from the config (`config: {mode: regressed}`), falling back to MOCK_MODE, then 'good'.
  constructor(options) { this.mode = (options && options.config && options.config.mode) || process.env.MOCK_MODE || 'good'; }
  id() { return 'mock-triage-' + this.mode; }
  async callApi(prompt) {
    const ticket = prompt.split('Ticket:').pop().trim();
    return { output: respond(ticket, this.mode) };
  }
};
module.exports.respond = respond;
