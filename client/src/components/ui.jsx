import { useEffect, useId, useRef } from 'react';
import { STATUSES } from '../lib/format.js';

/** Page heading. Sets the tab title and takes focus, so screen readers announce each new page. */
export function PageTitle({ children, title }) {
  const ref = useRef(null);
  const text = title || children;
  useEffect(() => { document.title = `${text} | Cedar Valley Benefits (demo)`; }, [text]);
  useEffect(() => { ref.current?.focus(); window.scrollTo?.(0, 0); }, []);
  return <h1 ref={ref} tabIndex={-1}>{children}</h1>;
}

export function Alert({ type = 'info', heading, children, focus = false }) {
  const ref = useRef(null);
  useEffect(() => { if (focus) ref.current?.focus(); }, [focus, children]);
  return (
    <div ref={ref} tabIndex={focus ? -1 : undefined} role={type === 'error' ? 'alert' : 'status'}
      className={`usa-alert usa-alert--${type} margin-y-3`}>
      <div className="usa-alert__body">
        {heading && <h2 className="usa-alert__heading">{heading}</h2>}
        <div className="usa-alert__text">{children}</div>
      </div>
    </div>
  );
}

/** Lists every problem and links to the field that caused it. */
export function ErrorSummary({ error, fieldIds = {} }) {
  const ref = useRef(null);
  useEffect(() => { if (error) ref.current?.focus(); }, [error]);
  if (!error) return null;
  const entries = Object.entries(error.fields || {});
  return (
    <div ref={ref} tabIndex={-1} role="alert" className="usa-alert usa-alert--error margin-y-3">
      <div className="usa-alert__body">
        <h2 className="usa-alert__heading">{entries.length ? 'Fix these answers' : 'That did not work'}</h2>
        <div className="usa-alert__text">
          {entries.length ? (
            <ul className="usa-list">
              {entries.map(([name, message]) => (
                <li key={name}>
                  <a href={`#${fieldIds[name] || name}`} onClick={(e) => {
                    e.preventDefault();
                    document.getElementById(fieldIds[name] || name)?.focus();
                  }}>{message}</a>
                </li>
              ))}
            </ul>
          ) : <p>{error.message}</p>}
        </div>
      </div>
    </div>
  );
}

/** Label, hint, error and control, wired together for assistive technology. */
export function Field({ id, label, hint, error, as: Tag = 'input', optional, className = '', children, ...props }) {
  const base = { input: 'usa-input', select: 'usa-select', textarea: 'usa-textarea' }[Tag];
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`usa-form-group ${error ? 'usa-form-group--error' : ''}`}>
      <label className={`usa-label ${error ? 'usa-label--error' : ''}`} htmlFor={id}>
        {label}{optional && ' (optional)'}
      </label>
      {hint && <span className="usa-hint" id={`${id}-hint`}>{hint}</span>}
      {error && <span className="usa-error-message" id={`${id}-error`}>{error}</span>}
      <Tag id={id} name={id} className={`${base} ${error ? `${base}--error` : ''} ${className}`}
        aria-describedby={describedBy} aria-invalid={error ? true : undefined} {...props}>
        {children}
      </Tag>
    </div>
  );
}

export function Options({ values, placeholder = 'Select one' }) {
  return (
    <>
      {placeholder && <option value="">{placeholder}</option>}
      {Object.entries(values).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </>
  );
}

export const StatusTag = ({ status }) => (
  <span className={`status status--${status}`}>{STATUSES[status]}</span>
);

export const Loading = ({ what = 'page' }) => <p role="status">Loading the {what}…</p>;

export function LoadError({ error, onRetry }) {
  return (
    <>
      <PageTitle>{error.status === 404 ? 'Not found' : 'This page did not load'}</PageTitle>
      <p>{error.message}</p>
      {error.status !== 404 && <button type="button" className="usa-button" onClick={onRetry}>Try again</button>}
    </>
  );
}

export function Facts({ items }) {
  return (
    <dl className="facts">
      {items.map(([label, value]) => (
        <div key={label} className="display-contents">
          <dt>{label}</dt>
          <dd>{value === '' || value === null || value === undefined ? <span className="muted">Not answered</span> : value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Uses the browser's native modal dialog, which traps focus and makes the page behind it inert. */
export function Dialog({ title, onClose, children }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const dialog = ref.current;
    const opener = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      opener?.focus(); // React removes the dialog first, so the browser cannot restore focus itself
    };
  }, []);
  return (
    <dialog ref={ref} className="dialog" aria-labelledby={id}
      onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <h2 id={id}>{title}</h2>
      {children}
    </dialog>
  );
}

export function Pagination({ page, pageSize, total, onPage, label }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1) return null;
  return (
    <nav aria-label={label} className="actions">
      <button type="button" className="usa-button usa-button--outline" disabled={page <= 1}
        onClick={() => onPage(page - 1)}>Previous</button>
      <span>Page {page} of {pages}</span>
      <button type="button" className="usa-button usa-button--outline" disabled={page >= pages}
        onClick={() => onPage(page + 1)}>Next</button>
    </nav>
  );
}
