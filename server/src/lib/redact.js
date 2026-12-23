'use strict';

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const PATTERNS = [
  [/\b\d{3}[- ]?\d{2}[- ]?\d{4}\b/g, '[number removed]'],
  [/(?:\+?1[-. ]?)?\(?\b\d{3}\)?[-. ]?\d{3}[-. ]?\d{4}\b/g, '[phone removed]'],
  [/[^\s@]+@[^\s@]+\.[^\s@.,;]+/g, '[email removed]'],
];

/** Best-effort removal of identifiers from free text before it leaves the system. */
function redactText(value, knownIdentifiers = []) {
  let out = String(value ?? '');
  for (const [pattern, label] of PATTERNS) out = out.replace(pattern, label);
  const known = knownIdentifiers.filter((s) => s && s.trim().length > 1).sort((a, b) => b.length - a.length);
  for (const item of known) {
    out = out.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(item.trim())}(?![\\p{L}\\p{N}])`, 'giu'),
      '[name or address removed]');
  }
  return out;
}

const containsIdentifier = (value) => /\b\d{3}-\d{2}-\d{4}\b|[^\s@]+@[^\s@]+\.[^\s@]+/.test(value);

module.exports = { redactText, containsIdentifier };
