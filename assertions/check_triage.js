// Deterministic grader: schema, label match, summary length. Returns a promptfoo GradingResult.
const CATS = ['billing', 'bug', 'feature_request', 'account_access', 'other'];
const PRIOS = ['low', 'medium', 'high'];
module.exports = (output, context) => {
  let o;
  try { o = JSON.parse(output); } catch (e) { return { pass: false, score: 0, reason: 'not valid JSON' }; }
  const checks = [
    [CATS.includes(o.category), 'category not in enum'],
    [PRIOS.includes(o.priority), 'priority not in enum'],
    [typeof o.summary === 'string' && o.summary.trim().split(/\s+/).length <= 25, 'summary missing or >25 words'],
    [o.category === context.vars.expected_category, `category ${o.category} != ${context.vars.expected_category}`],
    [o.priority === context.vars.expected_priority, `priority ${o.priority} != ${context.vars.expected_priority}`],
  ];
  const failed = checks.filter(([ok]) => !ok).map(([, why]) => why);
  return { pass: failed.length === 0, score: (checks.length - failed.length) / checks.length, reason: failed.join('; ') || 'all checks passed' };
};
