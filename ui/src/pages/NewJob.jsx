import React, { useState, useRef } from 'react';
import {
  ArrowUpRight, Check, Clipboard, ClipboardCheck, Link2, Play, RotateCcw, SlidersHorizontal,
  Mail, ListOrdered, Timer, Layers, ChevronDown, Minus, Plus, LoaderCircle,
} from 'lucide-react';
import Flight from '../components/Flight.jsx';
import { Heading, Logo, Toggle } from '../components/Shared.jsx';
import { examples, domains } from '../utils.js';

function Counter({ label, icon: Icon, value, change, min, max, step = 1, unit, unlimited }) {
  const n = Number(value);
  return <label className="field">
    {label}
    <span className="control">
      <Icon size={17}/>
      <input type="number" aria-label={label} min={min} max={max} value={value}
        placeholder={unlimited ? 'Sans limite' : ''} required={!unlimited} onChange={(e) => change(e.target.value)}/>
      {unit && <span className="unit">{unit}</span>}
      <button type="button" aria-label={'Diminuer ' + label} disabled={unlimited ? !value : n <= min}
        onClick={() => change(unlimited && n === min ? '' : String(Math.max(min, n - step)))}><Minus/></button>
      <button type="button" aria-label={'Augmenter ' + label} disabled={n >= max}
        onClick={() => change(String(Math.min(max, n + step)))}><Plus/></button>
    </span>
  </label>;
}

function defaults(site, sites) {
  return { site, url: '', max: '', delay: '300', concurrency: '3', title: '', pageSize: '10', variants: '',
    grouped: false, action: '', requireEmail: sites[site]?.requireEmail ?? site !== 'aubi-plus' };
}

export default function NewJob({ sites, draft, setDraft, busy, start, online, alert }) {
  const form = draft || defaults('arbeitsagentur', sites);
  const { site } = form;
  const [pasted, setPasted] = useState(false);
  const [invalid, setInvalid] = useState('');
  const input = useRef();
  const special = sites[site]?.options ?? [];
  function change(field, value) {
    setDraft({ ...form, [field]: value });
    if (field === 'url') setInvalid('');
  }
  function select(key) {
    setDraft({ ...defaults(key, sites), delay: form.delay, max: form.max, concurrency: form.concurrency });
    setInvalid('');
  }
  async function paste() {
    try {
      change('url', (await navigator.clipboard.readText()).trim());
      setPasted(true);
      setTimeout(() => setPasted(false), 1500);
    } catch {
      input.current.focus();
      alert('Accès au presse-papiers refusé. Utilisez Ctrl + V pour coller l’adresse.');
    }
  }
  async function submit(e) {
    e.preventDefault();
    setInvalid('');
    const options = {
      delay: Number(form.delay), concurrency: Number(form.concurrency), requireEmail: form.requireEmail,
    };
    if (form.max) options.max = Number(form.max);
    if (form.title.trim()) options.titleInclude = form.title.trim();
    if (site === 'aubi-plus') {
      options.pageSize = Number(form.pageSize);
      options.variants = form.variants.split(',').map((item) => item.trim()).filter(Boolean);
    }
    if (site === 'ausbildung-de') {
      options.grouped = form.grouped;
      if (form.action.trim()) options.nextActionId = form.action.trim();
    }
    try {
      await start({ site, url: form.url.trim(), options });
    } catch (error) {
      setInvalid(error.message);
      input.current.focus();
    }
  }

  return <>
    <Heading title="Nouvelle collecte" action={<Flight/>}>Configurez l’extraction des offres et des adresses email.</Heading>
    <form onSubmit={submit}>
      <section className="sourceArea">
        <h2>Site source</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 sourceGrid" role="radiogroup" aria-label="Site source">
          {Object.entries(sites).map(([key, item]) =>
            <label key={key} className={'siteChoice' + (site === key ? ' chosen' : '')}>
              <input type="radio" className="sr-only" name="site" aria-label={item.label}
                checked={site === key} onChange={() => select(key)}/>
              <Logo site={key}/>
              <div><strong>{item.label}</strong><small>{domains[key]}</small></div>
              <span className="radio">{site === key && <Check size={12} strokeWidth={3.5}/>}</span>
            </label>)}
        </div>
      </section>
      <section className="panel configPanel">
        <div className="blockSection">
          <div className="flex justify-between items-center gap-2 mb-3">
            <h2><label htmlFor="search-url">URL de recherche</label></h2>
            <button type="button" className="textLink" onClick={() => { change('url', examples[site] ?? ''); input.current.focus(); }}>
              Utiliser un exemple<ArrowUpRight size={15}/>
            </button>
          </div>
          <div className={'control urlControl' + (invalid ? ' invalid' : '')}>
            <Link2 size={19}/>
            <input ref={input} type="url" required id="search-url" autoComplete="off" value={form.url}
              placeholder={'https://www.' + domains[site] + (site === 'arbeitsagentur' ? '/jobsuche/suche?was=...' : '/...')}
              onChange={(e) => change('url', e.target.value)} aria-describedby="url-note"/>
            <button type="button" onClick={paste}>{pasted ? <ClipboardCheck/> : <Clipboard/>} Coller</button>
          </div>
          <p id="url-note" className={'hint' + (invalid ? ' dangerText' : '')}>
            {invalid || (site === 'azubi'
              ? 'Collez une recherche Azubi ou une liste d’offres par métier, secteur, ville ou région.'
              : 'Collez le lien de la page de résultats sur ' + (sites[site]?.label || 'le site sélectionné') + '.')}
          </p>
        </div>
        <div className="blockSection settings">
          <h2 className="flex items-center gap-2"><SlidersHorizontal size={18}/>Options de collecte</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 settingsGrid">
            <Counter label="Limite d’offres" icon={ListOrdered} min={1} max={1000000} unlimited value={form.max}
              change={(v) => change('max', v)}/>
            <Counter label="Délai entre requêtes" icon={Timer} min={0} max={60000} step={50} unit="ms"
              value={form.delay} change={(v) => change('delay', v)}/>
            <Counter label="Requêtes simultanées" icon={Layers} min={1} max={20}
              value={form.concurrency} change={(v) => change('concurrency', v)}/>
          </div>
          <div className="switchLine">
            <div className="mailIcon"><Mail size={19}/></div>
            <div className="flex-1"><strong>Offres avec email uniquement</strong>
              <p>Conserver les offres contenant au moins une adresse email.</p></div>
            <Toggle checked={form.requireEmail} onChange={(v) => change('requireEmail', v)} label="Offres avec email uniquement"/>
          </div>
          {!!special.length && <details key={site} className="advanced">
            <summary>Options spécifiques à {sites[site].label}<ChevronDown size={17}/></summary>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
              <label className="field">Titre contenant<input placeholder="Ex. Pflege" value={form.title}
                onChange={(e) => change('title', e.target.value)}/></label>
              {site === 'aubi-plus' ? <>
                <label className="field">Offres par page<input type="number" min="1" max="500" required
                  value={form.pageSize} onChange={(e) => change('pageSize', e.target.value)}/></label>
                <label className="field sm:col-span-2">Variantes séparées par des virgules
                  <input placeholder="Pflegefachmann, Pflegefachfrau" value={form.variants}
                    onChange={(e) => change('variants', e.target.value)}/></label>
              </> : <>
                <label className="field">Identifiant Next.js<input placeholder="Automatique" value={form.action}
                  onChange={(e) => change('action', e.target.value)}/></label>
                <label className="flex items-center gap-3 sm:col-span-2"><input type="checkbox" checked={form.grouped}
                  onChange={(e) => change('grouped', e.target.checked)}/>Une ligne par annonce, avec le nombre de places</label>
              </>}
            </div>
          </details>}
        </div>
        <div className="formFooter flex justify-between items-center gap-3">
          <button type="button" className="reset" onClick={() => { setDraft(null); setInvalid(''); }}>
            <RotateCcw size={16}/>Réinitialiser
          </button>
          <button type="submit" className="primary launch" disabled={busy || !online || !sites[site]}>
            {busy ? <LoaderCircle className="animate-spin"/> : <Play fill="currentColor" size={16}/>}Lancer la collecte
          </button>
        </div>
      </section>
    </form>
  </>;
}
