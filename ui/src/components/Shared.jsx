import React, { useEffect, useRef } from 'react';
import { X, ArrowUpRight, Plus, Check } from 'lucide-react';
import { labels, go, nameOf, stamp } from '../utils.js';

export function Logo({ site }) {
  return <span className={'logo ' + site} aria-hidden="true">
    {site === 'arbeitsagentur' ? <svg viewBox="0 0 40 40" fill="currentColor">
      <path d="M6 31 17.5 9c1.15-2.3 3.9-2.3 5.1 0L34 31h-6.7l-7.2-15.6L13 31z" />
      <path d="M14 24.4h13v4.4H14z" /></svg>
      : site === 'azubi' ? <b>a<span>.</span></b>
      : site === 'ausbildung-de' ? <b>A<span>.</span></b>
      : site === 'aubi-plus' ? <b>a<sup>+</sup></b> : <b>{site?.[0]}</b>}
  </span>;
}

export function Heading({ title, children, action }) {
  return <div className="heading flex items-center justify-between gap-4">
    <div><h1>{title}</h1><p>{children}</p></div>{action}
  </div>;
}

export function Badge({ state }) {
  return <span className={'badge ' + state}><i />{labels[state]}</span>;
}

export function Toggle({ checked, onChange, label }) {
  return <button type="button" role="switch" aria-checked={checked} aria-label={label}
    className={'toggle' + (checked ? ' on' : '')} onClick={() => onChange(!checked)}><span /></button>;
}

export function Modal({ title, close, children, wide }) {
  const ref = useRef();
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} aria-label={title} className={wide ? 'wide' : ''}
    onCancel={close} onClick={(e) => { if (e.target === ref.current) close(); }}>
    <div className="dialogInner">
      <div className="flex justify-between items-center gap-3 mb-5">
        <h2>{title}</h2><button type="button" className="iconButton" onClick={close} aria-label="Fermer"><X /></button>
      </div>
      {children}
    </div>
  </dialog>;
}

export function Empty({ icon: Icon, title, children, action }) {
  return <section className="panel empty text-center">
    <div className="emptyIcon"><Icon size={30}/></div>
    <h2>{title}</h2><p>{children}</p>
    {action ?? <button className="primary" onClick={() => go('new')}><Plus />Nouvelle collecte</button>}
  </section>;
}

export function JobSelect({ jobs, sites, value, change, all }) {
  return <select className="jobSelect" aria-label="Choisir une collecte" value={value || ''}
    onChange={(e) => change(e.target.value)}>
    {all && <option value="">Toutes les collectes</option>}
    {jobs.map((job) => <option key={job.id} value={job.id}>
      {nameOf(job)} · {sites[job.source]?.label} · {stamp(job.createdAt)} · {job.id.slice(0, 5)}
    </option>)}
  </select>;
}

export function External({ url, children }) {
  return /^https?:\/\//i.test(url) && <a href={url} target="_blank" rel="noopener noreferrer" className="textLink">
    {children}<ArrowUpRight size={15}/></a>;
}

export function Copy({ value, alert, children }) {
  const [done, setDone] = React.useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      setTimeout(() => setDone(false), 1600);
    } catch { alert('Copie refusée par le navigateur. Sélectionnez le texte pour le copier.'); }
  }
  return <button className="iconButton" aria-label="Copier" title="Copier" type="button" onClick={copy}>
    {done ? <Check size={16}/> : children}
  </button>;
}
