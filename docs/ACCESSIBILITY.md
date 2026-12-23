# Section 508 accessibility

The Revised Section 508 Standards require web content to meet WCAG 2.0 Level A and AA. This project tests against those rules, and also against the axe rules for WCAG 2.1, WCAG 2.2 and best practices.

**What this is not:** a formal conformance claim or a VPAT. Automated tools find only some accessibility problems. The manual checks listed below have not been done.

## What is tested automatically

| Check | Where |
| --- | --- |
| axe on every page type, including error states, an open dialog and the AI review form | `e2e/tests/` |
| axe on rendered components | `client/tests/app.test.jsx` |
| Errors are tied to their fields, announced, and linked from a summary | Both |
| Focus moves to the new heading after navigation and between form steps | Both |
| Focus returns to the button that opened a dialog. `Escape` closes it | `e2e/tests/accessibility.spec.js` |
| The skip link works from the keyboard | `e2e/tests/accessibility.spec.js` |
| Pages reflow at 320 pixels wide with no sideways scrolling, except data tables | `e2e/tests/accessibility.spec.js` |
| JSX accessibility lint rules | `eslint.config.mjs` |

GitHub Actions fails the build if any of these fail.

## Design choices

- **Time limits (2.2.1).** A dialog warns two minutes before an idle sign-out and offers "Stay signed in". Its countdown updates once a minute, so screen readers are not interrupted.
- **Color (1.4.1).** Every status is written in words. Color only repeats it.
- **Errors (3.3.1, 3.3.3).** Messages say what is wrong and how to fix it. The summary at the top links to each field.
- **Tables (1.3.1, 2.1.1).** Tables have real headers. Wide ones scroll inside a labeled region that can take keyboard focus.
- **Headings and focus.** Page headings take focus from code so each new page is announced. They show no focus ring, because they are not controls.
- **No .gov banner.** The official USWDS banner says a site belongs to the government. This one does not, so it has a demonstration notice instead.

## Manual checks still to do

- [ ] Complete an application with NVDA and Firefox or Chrome
- [ ] Review a case with VoiceOver and Safari
- [ ] Complete both tasks with only a keyboard, looking for unclear focus order
- [ ] Check at 200% and 400% zoom
- [ ] Check in Windows High Contrast mode
- [ ] Have someone read the form in plain-language review
