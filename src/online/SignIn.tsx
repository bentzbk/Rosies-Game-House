import React, { useState } from 'react';
import { MIN_PASSWORD, signIn, signUp } from './api';
import { NAME_RULE, cleanName } from './protocol';
import { Btn, Oops, Panel } from './ui';

/** Make a player or sign in. No email, no phone number: a name and a password are all there is. */
export function SignIn({ why, onDone }: { why?: string; onDone?: () => void }) {
  const [fresh, setFresh] = useState(true);
  const [name, setName] = useState('');
  const [pass, setPass] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async (e: React.FormEvent) => {
    e.preventDefault();
    const n = cleanName(name);
    if (!NAME_RULE.test(n)) { setErr('Pick a name of 2 to 20 letters or numbers.'); return; }
    if (pass.length < MIN_PASSWORD) { setErr(fresh ? `Use at least ${MIN_PASSWORD} characters for the password.` : "That name and password don't match."); return; }
    setBusy(true); setErr('');
    try { await (fresh ? signUp : signIn)(n, pass); onDone?.(); } catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  const input = 'w-full min-h-11 px-3 py-2 bg-white border-[3px] border-[#1c1a30] text-[17px] text-[#1c1a30]';
  return (
    <Panel>
      {why && <p>{why}</p>}
      <div className="grid grid-cols-2 gap-2">
        <Btn on={fresh} aria-pressed={fresh} onClick={() => { setFresh(true); setErr(''); }}>I'm new</Btn>
        <Btn on={!fresh} aria-pressed={!fresh} onClick={() => { setFresh(false); setErr(''); }}>I have a player</Btn>
      </div>
      <form onSubmit={(e) => void go(e)} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1">Your name
          <input className={input} name="username" autoComplete="username" autoCapitalize="words" maxLength={20} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">{fresh ? 'Make up a password' : 'Password'}
          <span className="flex gap-2">
            <input className={input} name="password" type={show ? 'text' : 'password'} autoComplete={fresh ? 'new-password' : 'current-password'} value={pass} onChange={(e) => setPass(e.target.value)} />
            <Btn onClick={() => setShow(!show)} aria-pressed={show}>{show ? 'Hide' : 'Show'}</Btn>
          </span>
        </label>
        <Oops>{err}</Oops>
        <Btn main type="submit" disabled={busy}>{busy ? 'One moment…' : fresh ? 'Create my player' : 'Sign in'}</Btn>
      </form>
      <p className="text-[15px] opacity-80">
        {fresh ? "The people you play see your name. We don't ask for an email, so we can't send you a lost password: let your phone save it." : 'Lost the password? If another device is still signed in, set a new one there under your name.'}
      </p>
    </Panel>
  );
}
