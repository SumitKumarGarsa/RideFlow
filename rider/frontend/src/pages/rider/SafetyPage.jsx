import React, { useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  PhoneCall,
  UserPlus,
  Trash2,
  Lock,
  Mic,
  Moon,
} from 'lucide-react';
import RiderLayout from '../../components/rider/RiderLayout';
import { useRiderStore } from '../../context/RiderStoreContext';

export default function SafetyPage() {
  const {
    activeRide,
    triggerSosAlert,
    trustedContacts,
    addTrustedContact,
    removeTrustedContact,
    preferences,
    setPreferences,
    toast,
  } = useRiderStore();

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [relation, setRelation] = useState('Family');

  const handleAdd = (e) => {
    e.preventDefault();
    if (!name.trim() || phone.replace(/\D/g, '').length < 10) {
      toast('Enter valid name and 10-digit phone number', 'danger');
      return;
    }
    addTrustedContact({ name: name.trim(), phone: phone.trim(), relation, autoShareNight: true });
    setName('');
    setPhone('');
  };

  const togglePref = (key) => {
    setPreferences((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <RiderLayout>
      <div className="py-6 sm:py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-extrabold tracking-[-0.035em] text-[var(--ink)]">
              Safety Center
            </h1>
            <p className="text-[13.5px] text-[var(--ink-muted)] mt-0.5">
              Every ride is PIN-verified, GPS-monitored, and backed by instant emergency tools.
            </p>
          </div>
          {activeRide ? (
            <button
              type="button"
              onClick={() => triggerSosAlert('Safety Center SOS test')}
              className="px-4 py-2.5 rounded-xl bg-danger text-white font-bold text-[13px] inline-flex items-center justify-center gap-2 hover:opacity-95 shrink-0"
            >
              <ShieldAlert className="w-4 h-4" /> Trigger SOS
            </button>
          ) : (
            <a
              href="tel:112"
              className="px-4 py-2.5 rounded-xl bg-danger text-white font-bold text-[13px] inline-flex items-center justify-center gap-2 hover:opacity-95 shrink-0"
            >
              <PhoneCall className="w-4 h-4" /> Call 112
            </a>
          )}
        </div>

        {/* Protection Toggles */}
        <div className="grid md:grid-cols-3 gap-3">
          {[
            {
              key: 'pinAlwaysOn',
              icon: Lock,
              title: 'Always verify PIN',
              desc: 'Require a 4-digit start PIN before any trip can begin.',
            },
            {
              key: 'audioSafety',
              icon: Mic,
              title: 'Encrypted audio safety',
              desc: 'Allow one-tap encrypted audio capture during active trips.',
            },
            {
              key: 'nightCheckIn',
              icon: Moon,
              title: 'Night ride check-in',
              desc: 'Auto-prompt safety confirmation for rides between 10 PM – 5 AM.',
            },
          ].map(({ key, icon: Icon, title, desc }) => {
            const on = preferences[key];
            return (
              <div
                key={key}
                className="p-4 rounded-2xl border rf-divider bg-[var(--bg)] flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-[var(--bg-stone)] border rf-divider flex items-center justify-center">
                      <Icon className="w-4 h-4 text-[var(--ink)]" />
                    </div>
                    <button
                      type="button"
                      onClick={() => togglePref(key)}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 ${
                        on ? 'bg-transit' : 'bg-[var(--line-strong)]'
                      }`}
                      aria-label={`Toggle ${title}`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                          on ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                  <div className="text-[14px] font-extrabold text-[var(--ink)]">{title}</div>
                  <div className="text-[12px] text-[var(--ink-muted)] leading-relaxed">{desc}</div>
                </div>
                <div className={`text-[11px] font-bold ${on ? 'text-transit' : 'text-[var(--ink-muted)]'}`}>
                  {on ? 'Active' : 'Off'}
                </div>
              </div>
            );
          })}
        </div>

        <div className="grid lg:grid-cols-12 gap-5">
          {/* Trusted Contacts */}
          <div className="lg:col-span-7 p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-4">
            <div className="flex items-center gap-2 text-[16px] font-extrabold text-[var(--ink)]">
              <ShieldCheck className="w-4 h-4 text-transit" /> Trusted Contacts
            </div>

            <div className="divide-y rf-divider">
              {trustedContacts.length === 0 ? (
                <div className="py-6 text-[13px] text-[var(--ink-muted)] text-center">
                  No trusted contacts yet. Add someone below.
                </div>
              ) : (
                trustedContacts.map((tc) => (
                  <div key={tc.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[13.5px] font-bold text-[var(--ink)]">
                        {tc.name}{' '}
                        <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                          · {tc.relation}
                        </span>
                      </div>
                      <div className="text-[12px] text-[var(--ink-muted)] font-mono mt-0.5">
                        {tc.phone}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeTrustedContact(tc.id)}
                      className="p-2 rounded-lg text-[var(--ink-muted)] hover:text-danger hover:bg-danger-light transition-colors"
                      aria-label={`Remove ${tc.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleAdd} className="pt-3 border-t rf-divider grid sm:grid-cols-4 gap-2">
              <input
                id="trusted-name"
                name="trustedName"
                aria-label="Trusted contact full name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
                className="rf-input px-3 py-2 rounded-xl text-[13px]"
              />
              <input
                id="trusted-phone"
                name="trustedPhone"
                aria-label="Trusted contact phone number"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98XXX XXXXX"
                className="rf-input px-3 py-2 rounded-xl text-[13px]"
              />
              <select
                id="trusted-relation"
                name="trustedRelation"
                aria-label="Trusted contact relationship"
                value={relation}
                onChange={(e) => setRelation(e.target.value)}
                className="rf-input px-3 py-2 rounded-xl text-[13px]"
              >
                <option value="Family">Family</option>
                <option value="Friend">Friend</option>
                <option value="Partner">Partner</option>
                <option value="Colleague">Colleague</option>
              </select>
              <button
                type="submit"
                className="rf-btn-primary py-2 px-3 rounded-xl text-[13px] font-bold inline-flex items-center justify-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" /> Add
              </button>
            </form>
          </div>

          {/* Emergency Helplines */}
          <div className="lg:col-span-5 p-5 rounded-2xl border rf-divider bg-[var(--bg-stone)] space-y-3">
            <div className="text-[16px] font-extrabold text-[var(--ink)]">
              24×7 Emergency Numbers
            </div>
            <div className="space-y-2">
              {[
                { label: 'National Emergency', num: '112' },
                { label: 'Police Control Room', num: '100' },
                { label: 'Women Helpline', num: '1091' },
                { label: 'Ambulance', num: '108' },
              ].map((item) => (
                <a
                  key={item.num}
                  href={`tel:${item.num}`}
                  className="w-full p-3 rounded-xl bg-[var(--bg)] border rf-divider hover:border-danger flex items-center justify-between text-left transition-colors"
                >
                  <span className="text-[13px] font-bold text-[var(--ink)]">{item.label}</span>
                  <span className="inline-flex items-center gap-1.5 font-mono text-[14px] font-bold text-danger">
                    <PhoneCall className="w-3.5 h-3.5" /> {item.num}
                  </span>
                </a>
              ))}
            </div>
          </div>
        </div>
      </div>
    </RiderLayout>
  );
}
