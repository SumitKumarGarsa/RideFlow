import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowLeft } from 'lucide-react';
import { useCaptainStore } from '../context/CaptainStoreContext';

export default function SignupPage() {
  const { register } = useCaptainStore();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [vehicleType, setVehicleType] = useState('go');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('');
  const [plate, setPlate] = useState('');
  const [capacity, setCapacity] = useState('4');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await register({
        fullname: { firstname: firstName.trim(), lastname: lastName.trim() },
        email: email.trim(),
        password,
        vehicle: {
          vehicleType,
          model: model.trim() || 'Standard Cab',
          color: color.trim(),
          plate: plate.trim().toUpperCase(),
          capacity: Number(capacity) || 4,
        },
      });
      navigate('/home');
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-[var(--bg)] text-[var(--ink)] rf-bg-grid">
      <div className="w-full max-w-md p-7 rounded-2xl rf-panel shadow-sheet space-y-5">
        <div>
          <h1 className="text-[24px] font-extrabold tracking-[-0.03em]">Register as Captain</h1>
          <p className="text-[13px] text-[var(--ink-muted)] mt-0.5">
            Step {step} of 2 · {step === 1 ? 'Your details' : 'Vehicle details'}
          </p>
        </div>

        {error && (
          <div className="px-3.5 py-2.5 rounded-xl bg-danger-light border border-danger-border text-danger text-[12.5px]">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          {step === 1 ? (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  required
                  placeholder="First name"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="rf-input px-3.5 py-2.5 rounded-xl text-[13.5px]"
                />
                <input
                  placeholder="Last name"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="rf-input px-3.5 py-2.5 rounded-xl text-[13.5px]"
                />
              </div>
              <input
                required
                type="email"
                placeholder="Email address"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]"
              />
              <input
                required
                type="password"
                minLength={6}
                placeholder="Password (min 6 chars)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (firstName.trim().length < 2 || !email.includes('@') || password.length < 6) {
                    setError('Fill name, valid email, and password (min 6 chars).');
                    return;
                  }
                  setError('');
                  setStep(2);
                }}
                className="rf-btn-primary w-full py-3 rounded-xl text-[14px] font-bold inline-flex items-center justify-center gap-2"
              >
                Next: Vehicle <ArrowRight className="w-4 h-4" />
              </button>
            </>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-1.5">
                {['moto', 'auto', 'ev', 'go', 'premier', 'xl'].map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setVehicleType(type)}
                    className={`py-2 rounded-lg text-[12px] font-bold uppercase border transition-colors ${
                      vehicleType === type
                        ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                        : 'rf-btn-secondary'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
              <input
                required
                placeholder="Vehicle model (e.g. Maruti Dzire)"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  required
                  placeholder="Color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="rf-input px-3.5 py-2.5 rounded-xl text-[13.5px]"
                />
                <input
                  required
                  placeholder="Plate (DL 01 AB 1234)"
                  value={plate}
                  onChange={(e) => setPlate(e.target.value)}
                  className="rf-input px-3.5 py-2.5 rounded-xl text-[13.5px] font-mono uppercase"
                />
              </div>
              <input
                required
                type="number"
                min={1}
                max={8}
                placeholder="Seating capacity"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]"
              />
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="rf-btn-secondary py-3 rounded-xl text-[13px] font-bold inline-flex items-center justify-center gap-1"
                >
                  <ArrowLeft className="w-4 h-4" /> Back
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="col-span-2 rf-btn-primary py-3 rounded-xl text-[13.5px] font-bold"
                >
                  {loading ? 'Creating…' : 'Complete Signup'}
                </button>
              </div>
            </>
          )}
        </form>

        <p className="text-[12.5px] text-[var(--ink-muted)] text-center">
          Already registered?{' '}
          <Link to="/login" className="font-bold text-[var(--ink)] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
