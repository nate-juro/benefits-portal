'use strict';

/**
 * The case lifecycle as data: who may move an application from one status to another.
 * `assignedOnly` means the caseworker must hold the case. `message` means the applicant is owed an
 * explanation, so the change is refused without one.
 */
const TRANSITIONS = [
  { from: 'draft', to: 'submitted', role: 'applicant' },
  { from: 'info_requested', to: 'in_review', role: 'applicant' },
  { from: 'draft', to: 'withdrawn', role: 'applicant' },
  { from: 'submitted', to: 'withdrawn', role: 'applicant' },
  { from: 'in_review', to: 'withdrawn', role: 'applicant' },
  { from: 'info_requested', to: 'withdrawn', role: 'applicant' },

  { from: 'submitted', to: 'in_review', role: 'caseworker' },                      // claim
  { from: 'in_review', to: 'submitted', role: 'caseworker', assignedOnly: true },  // release
  { from: 'in_review', to: 'info_requested', role: 'caseworker', assignedOnly: true, message: true },
  { from: 'in_review', to: 'approved', role: 'caseworker', assignedOnly: true, message: true },
  { from: 'in_review', to: 'denied', role: 'caseworker', assignedOnly: true, message: true },
];

const EDITABLE = ['draft', 'info_requested'];

function checkTransition({ from, to, role, isAssigned = false, message }) {
  const rule = TRANSITIONS.find((t) => t.from === from && t.to === to && t.role === role);
  if (!rule) return { ok: false, reason: 'not_allowed' };
  if (rule.assignedOnly && !isAssigned) return { ok: false, reason: 'not_assigned' };
  if (rule.message && !message?.trim()) return { ok: false, reason: 'message_required' };
  return { ok: true };
}

module.exports = { TRANSITIONS, EDITABLE, checkTransition };
