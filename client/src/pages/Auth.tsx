import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { ErrorBox, Field } from '../components/ui';
import { PICKUP_AREAS } from '../utils/format';

export default function Auth() {
  const { rider, login, register } = useAuth();
  const nav = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [f, setF] = useState({ university_email: '', password: '', full_name: '', student_id: '', gender: 'male', phone: '', home_area: PICKUP_AREAS[0] });
  if (rider) return <Navigate to="/feed" replace />;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value });
  const fe = (field: string) => (error instanceof ApiError ? error.fieldError(field) : undefined);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') await login(f.university_email, f.password);
      else await register({ ...f, phone: f.phone || undefined });
      nav('/feed');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1 className="mb-1 text-2xl font-bold">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
      <p className="mb-5 text-sm text-slate-500">Use your university email (e.g. <code>name@uitu.edu.pk</code>).</p>
      <form onSubmit={submit} className="card space-y-4" noValidate>
        {mode === 'register' && (
          <>
            <Field label="Full name" id="name" error={fe('full_name')}><input id="name" className="input" required value={f.full_name} onChange={set('full_name')} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Student ID" id="sid" error={fe('student_id')}><input id="sid" className="input" required placeholder="24FA-019-CS" value={f.student_id} onChange={set('student_id')} /></Field>
              <Field label="Gender" id="gender"><select id="gender" className="input" value={f.gender} onChange={set('gender')}><option value="male">Male</option><option value="female">Female</option></select></Field>
            </div>
            <Field label="Home area" id="area" error={fe('home_area')}><select id="area" className="input" value={f.home_area} onChange={set('home_area')}>{PICKUP_AREAS.map((a) => <option key={a}>{a}</option>)}</select></Field>
            <Field label="Phone (optional, hidden until approval)" id="phone" error={fe('phone')}><input id="phone" className="input" placeholder="+923001234567" value={f.phone} onChange={set('phone')} /></Field>
          </>
        )}
        <Field label="University email" id="email" error={fe('university_email')}><input id="email" type="email" className="input" required autoComplete="email" value={f.university_email} onChange={set('university_email')} /></Field>
        <Field label="Password" id="pw" error={fe('password')}><input id="pw" type="password" className="input" required minLength={mode === 'register' ? 8 : 1} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={f.password} onChange={set('password')} /></Field>
        <ErrorBox error={error} />
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Register'}</button>
      </form>
      <button className="mt-4 w-full text-center text-sm text-brand-700 underline" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(null); }}>
        {mode === 'login' ? 'New here? Create an account' : 'Already registered? Log in'}
      </button>
    </div>
  );
}
