import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Home,
  Briefcase,
  Dumbbell,
  Bookmark,
  Trash2,
  Plus,
  Sun,
  Moon,
  LogOut,
  Star,
} from 'lucide-react';
import RiderLayout from '../../components/rider/RiderLayout';
import { useRiderStore } from '../../context/RiderStoreContext';
import { PLACES } from '../../data/catalog';

const ICONS = {
  home: Home,
  briefcase: Briefcase,
  dumbbell: Dumbbell,
  bookmark: Bookmark,
};

export default function ProfilePage() {
  const {
    rider,
    updateRiderProfile,
    savedPlaces,
    savePlace,
    deleteSavedPlace,
    preferences,
    setPreferences,
    theme,
    toggleTheme,
  } = useRiderStore();

  const splitName = (full) => {
    const parts = String(full || '').trim().split(/\s+/);
    return { first: parts[0] || '', last: parts.slice(1).join(' ') };
  };
  const initialParts = splitName(rider?.name);

  const [firstName, setFirstName] = useState(initialParts.first);
  const [lastName, setLastName] = useState(initialParts.last);
  const [email, setEmail] = useState(rider?.email || '');
  const [phone, setPhone] = useState(rider?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [newPlaceId, setNewPlaceId] = useState(PLACES[3].id);

  useEffect(() => {
    const p = splitName(rider?.name);
    setFirstName(p.first);
    setLastName(p.last);
    setEmail(rider?.email || '');
    setPhone(rider?.phone || '');
  }, [rider?.id, rider?.name, rider?.email, rider?.phone]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    await updateRiderProfile({ firstname: firstName, lastname: lastName, email, phone });
    setSavingProfile(false);
  };

  const handleAddPlace = (e) => {
    e.preventDefault();
    if (!newLabel.trim()) return;
    const place = PLACES.find((p) => p.id === newPlaceId) || PLACES[0];
    savePlace({
      id: `sp-${Date.now()}`,
      label: newLabel.trim(),
      icon: 'bookmark',
      name: place.name,
      address: place.address,
      coords: place.coords,
    });
    setNewLabel('');
  };

  const initials = (rider?.name || 'RF')
    .split(' ')
    .map((x) => x[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <RiderLayout>
      <div className="py-6 sm:py-8 space-y-6">
        {/* Header Card */}
        <div className="p-5 rounded-2xl border rf-divider bg-[var(--bg)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-full bg-[var(--ink)] text-[var(--bg)] flex items-center justify-center text-[22px] font-extrabold shrink-0">
              {initials}
            </div>
            <div>
              <h1 className="text-[22px] font-extrabold tracking-[-0.03em] text-[var(--ink)]">
                {rider?.name}
              </h1>
              <div className="flex items-center gap-2 text-[12.5px] text-[var(--ink-muted)] mt-0.5 tabular-nums">
                <span className="inline-flex items-center gap-1 font-bold text-[var(--ink)]">
                  <Star className="w-3.5 h-3.5 fill-signal-dot text-signal-dot" />
                  {rider?.rating > 0 ? rider.rating : 'New'}
                </span>
                <span>·</span>
                <span>Member since {rider?.memberSince || '2024'}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="px-3.5 py-2 rounded-xl rf-btn-secondary text-[12.5px] font-semibold inline-flex items-center gap-1.5"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </button>
            <Link
              to="/user/logout"
              className="px-3.5 py-2 rounded-xl rf-btn-secondary text-[12.5px] font-semibold text-danger hover:bg-danger-light hover:border-danger-border inline-flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" /> Sign out
            </Link>
          </div>
        </div>

        <div className="grid lg:grid-cols-12 gap-5">
          {/* Edit Profile */}
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-6 p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-4"
          >
            <h2 className="text-[16px] font-extrabold text-[var(--ink)]">Edit Profile</h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="profile-first-name" className="block text-[11px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1">
                  First Name
                </label>
                <input
                  id="profile-first-name"
                  name="firstName"
                  type="text"
                  required
                  minLength={2}
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]"
                />
              </div>
              <div>
                <label htmlFor="profile-last-name" className="block text-[11px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1">
                  Last Name
                </label>
                <input
                  id="profile-last-name"
                  name="lastName"
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]"
                />
              </div>
            </div>
            <div>
              <label htmlFor="profile-email" className="block text-[11px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1">
                Email Address
              </label>
              <input
                id="profile-email"
                name="email"
                type="email"
                required
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]"
              />
            </div>
            <div>
              <label htmlFor="profile-phone" className="block text-[11px] font-bold uppercase tracking-[0.05em] text-[var(--ink-muted)] mb-1">
                Phone Number
              </label>
              <input
                id="profile-phone"
                name="phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98XXXXXXXX"
                className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]"
              />
            </div>
            <button type="submit" disabled={savingProfile} className="rf-btn-primary px-5 py-2.5 rounded-xl text-[13px] font-bold">
              {savingProfile ? 'Saving…' : 'Save changes'}
            </button>
          </form>

          {/* Saved Places Manager */}
          <div className="lg:col-span-6 p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-4">
            <h2 className="text-[16px] font-extrabold text-[var(--ink)]">Saved Places</h2>
            <div className="divide-y rf-divider">
              {savedPlaces.map((sp) => {
                const Icon = ICONS[sp.icon] || Bookmark;
                return (
                  <div key={sp.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-[var(--bg-stone)] border rf-divider flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4 text-[var(--ink-soft)]" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-[13.5px] font-bold text-[var(--ink)]">{sp.label}</div>
                        <div className="text-[11.5px] text-[var(--ink-muted)] truncate">{sp.name}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteSavedPlace(sp.id)}
                      aria-label={`Remove saved place ${sp.label}`}
                      className="p-2 rounded-lg text-[var(--ink-muted)] hover:text-danger hover:bg-danger-light"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddPlace} className="pt-3 border-t rf-divider grid sm:grid-cols-[120px_minmax(0,1fr)_auto] gap-2">
              <input
                id="saved-place-label"
                name="savedPlaceLabel"
                aria-label="Saved place label"
                type="text"
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                placeholder="Label (e.g. Gym)"
                className="rf-input min-w-0 w-full px-3 py-2 rounded-xl text-[12.5px]"
              />
              <select
                id="saved-place-select"
                name="savedPlaceLocation"
                value={newPlaceId}
                onChange={(e) => setNewPlaceId(e.target.value)}
                aria-label="Choose place to save"
                className="rf-input min-w-0 w-full px-3 py-2 rounded-xl text-[12.5px]"
              >
                {PLACES.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rf-btn-primary px-3.5 py-2 rounded-xl text-[12.5px] font-bold inline-flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> Save
              </button>
            </form>
          </div>
        </div>

        {/* Ride Defaults */}
        <div className="p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-3">
          <h2 className="text-[16px] font-extrabold text-[var(--ink)]">Default Ride Preferences</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {[
              { key: 'quietRide', label: 'Quiet ride by default' },
              { key: 'acOn', label: 'Always prefer AC on' },
              { key: 'femalePreferred', label: 'Prefer woman Sarathi' },
              { key: 'petFriendly', label: 'Pet-friendly rides' },
            ].map(({ key, label }) => {
              const on = preferences[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPreferences((p) => ({ ...p, [key]: !p[key] }))}
                  className={`p-3 rounded-xl border text-left text-[12.5px] font-semibold flex items-center justify-between transition-colors ${
                    on
                      ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                      : 'bg-[var(--bg-stone)] text-[var(--ink-soft)] rf-divider'
                  }`}
                >
                  <span>{label}</span>
                  <span className={`w-2 h-2 rounded-full ${on ? 'bg-transit' : 'bg-[var(--line-strong)]'}`} />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </RiderLayout>
  );
}
