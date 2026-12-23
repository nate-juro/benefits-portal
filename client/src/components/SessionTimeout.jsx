import { useEffect, useState } from 'react';
import { useAuth } from '../lib/auth.jsx';
import { Dialog } from './ui.jsx';

const WARNING_SECONDS = 120;

/** Warns before an idle sign-out and lets the person continue (WCAG 2.2.1, Timing Adjustable). */
export default function SessionTimeout() {
  const { idleMinutes, lastActivity, signOut, stayActive } = useAuth();
  const [secondsLeft, setSecondsLeft] = useState(idleMinutes * 60);

  useEffect(() => {
    const tick = () => {
      const left = Math.ceil((lastActivity + idleMinutes * 60_000 - Date.now()) / 1000);
      setSecondsLeft(left);
      if (left <= 0) signOut(true);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [idleMinutes, lastActivity, signOut]);

  if (secondsLeft > WARNING_SECONDS || secondsLeft <= 0) return null;
  const minutes = Math.ceil(secondsLeft / 60);
  return (
    <Dialog title="Are you still there?" onClose={stayActive}>
      {/* Updates once a minute, so screen readers are not interrupted every second. */}
      <p role="status">
        We will sign you out in about {minutes} {minutes === 1 ? 'minute' : 'minutes'} to protect your information.
        Changes you have not saved will be lost.
      </p>
      <div className="actions">
        <button type="button" className="usa-button" onClick={stayActive}>Stay signed in</button>
        <button type="button" className="usa-button usa-button--unstyled" onClick={() => signOut()}>Sign out</button>
      </div>
    </Dialog>
  );
}
