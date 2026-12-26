import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ShieldCheck,
  FileCheck2,
  Clock,
  UserCog,
  Star,
  Camera,
  Trash2,
  Car,
  Wallet,
  ShieldAlert,
  Lock,
  Eye,
  EyeOff,
  Sun,
  Moon,
  LogOut,
  CheckCircle2,
  SlidersHorizontal,
} from 'lucide-react';
import CaptainLayout from '../components/CaptainLayout';
import { useCaptainStore } from '../context/CaptainStoreContext';
import { captainApi, formatINR } from '../services/api';

const TABS = [
  { id: 'personal', label: 'Personal', icon: UserCog },
  { id: 'vehicle', label: 'Vehicle & KYC', icon: Car },
  { id: 'payout', label: 'Payout & Safety', icon: Wallet },
  { id: 'security', label: 'Security', icon: Lock },
];

const VEHICLE_OPTIONS = [
  { id: 'moto', label: 'Moto', cap: 1 },
  { id: 'auto', label: 'Auto', cap: 3 },
  { id: 'ev', label: 'EV', cap: 4 },
  { id: 'go', label: 'Go', cap: 4 },
  { id: 'premier', label: 'Premier', cap: 4 },
  { id: 'xl', label: 'XL', cap: 6 },
];

const LANGUAGE_OPTIONS = ['Hindi', 'English', 'Rajasthani', 'Punjabi', 'Marathi', 'Gujarati', 'Bengali', 'Tamil'];

const PREF_ITEMS = [
  { key: 'acceptCash', label: 'Accept cash trips' },
  { key: 'acceptRentals', label: 'Accept hourly Rentals' },
  { key: 'acceptOutstation', label: 'Accept Outstation drops' },
  { key: 'nightShift', label: 'Available for night shifts' },
  { key: 'longTripsOnly', label: 'Prefer longer city trips' },
  { key: 'voiceAlerts', label: 'Voice call & dispatch alerts' },
];

function canonicalType(t) {
  const v = String(t || 'go').toLowerCase();
  if (v === 'motorcycle') return 'moto';
  if (v === 'car') return 'go';
  return v;
}

function compressAvatarToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

export default function VehiclePage() {
  const { captain, setCaptain, earningsData, updateDocument, theme, toggleTheme, logout, toast } = useCaptainStore();
  const [tab, setTab] = useState('personal');
  const fileRef = useRef(null);

  // Personal state
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [languages, setLanguages] = useState(['Hindi', 'English']);
  const [preferences, setPreferences] = useState({
    acceptCash: true,
    acceptRentals: true,
    acceptOutstation: true,
    nightShift: false,
    longTripsOnly: false,
    voiceAlerts: true,
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Vehicle state
  const [vehicleType, setVehicleType] = useState('go');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('');
  const [plate, setPlate] = useState('');
  const [capacity, setCapacity] = useState('4');
  const [savingVehicle, setSavingVehicle] = useState(false);
  const [docInputs, setDocInputs] = useState({});

  // Payout & Safety state
  const [accountHolder, setAccountHolder] = useState('');
  const [upiId, setUpiId] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountLast4, setAccountLast4] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [savingPayout, setSavingPayout] = useState(false);

  const [emgName, setEmgName] = useState('');
  const [emgRelation, setEmgRelation] = useState('Family');
  const [emgPhone, setEmgPhone] = useState('');
  const [savingEmg, setSavingEmg] = useState(false);

  // Security state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    if (!captain) return;
    setFirstName(captain.fullname?.firstname || '');
    setLastName(captain.fullname?.lastname || '');
    setEmail(captain.email || '');
    setPhone(captain.phone || '');
    setCity(captain.city || '');
    setBio(captain.bio || '');
    setLanguages(Array.isArray(captain.languages) && captain.languages.length ? captain.languages : ['Hindi', 'English']);
    if (captain.preferences) setPreferences((prev) => ({ ...prev, ...captain.preferences }));

    setVehicleType(canonicalType(captain.vehicle?.vehicleType));
    setModel(captain.vehicle?.model || '');
    setColor(captain.vehicle?.color || '');
    setPlate(captain.vehicle?.plate || '');
    setCapacity(String(captain.vehicle?.capacity || 4));

    setAccountHolder(captain.payoutDetails?.accountHolder || '');
    setUpiId(captain.payoutDetails?.upiId || '');
    setBankName(captain.payoutDetails?.bankName || '');
    setAccountLast4(captain.payoutDetails?.accountLast4 || '');
    setIfsc(captain.payoutDetails?.ifsc || '');

    setEmgName(captain.emergencyContact?.name || '');
    setEmgRelation(captain.emergencyContact?.relation || 'Family');
    setEmgPhone(captain.emergencyContact?.phone || '');
  }, [captain]);

  const documents = useMemo(() => captain?.documents || [], [captain?.documents]);
  const verifiedDocsCount = documents.filter((d) => d.status === 'verified').length;
  const kycPct = documents.length ? Math.round((verifiedDocsCount / documents.length) * 100) : 0;

  const completionPct = useMemo(() => {
    const checks = [
      Boolean(captain?.fullname?.firstname),
      Boolean(captain?.email),
      Boolean(captain?.phone),
      Boolean(captain?.avatar),
      Boolean(captain?.city),
      Boolean(captain?.bio),
      Boolean(captain?.vehicle?.plate && captain?.vehicle?.model),
      Boolean(captain?.emergencyContact?.phone),
      Boolean(captain?.payoutDetails?.upiId || captain?.payoutDetails?.accountLast4),
      documents.length > 0 && verifiedDocsCount >= 3,
    ];
    return Math.round((checks.filter(Boolean).length / checks.length) * 100);
  }, [captain, documents.length, verifiedDocsCount]);

  const initials =
    `${captain?.fullname?.firstname?.[0] || ''}${captain?.fullname?.lastname?.[0] || ''}`.toUpperCase() || 'S';
  const memberSince = captain?.createdAt ? new Date(captain.createdAt).getFullYear() : '';
  const summary = earningsData?.summary || {};

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const dataUrl = await compressAvatarToDataUrl(file);
      const res = await captainApi.updateProfile({ avatar: dataUrl });
      setCaptain(res.data.captain);
      toast('Profile photo updated', 'transit');
    } catch (err) {
      toast(err.response?.data?.message || err.message || 'Could not upload photo', 'danger');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    try {
      const res = await captainApi.updateProfile({ avatar: '' });
      setCaptain(res.data.captain);
      toast('Profile photo removed', 'neutral');
    } catch (err) {
      toast(err.response?.data?.message || 'Could not remove photo', 'danger');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const toggleLanguage = (lang) => {
    setLanguages((prev) =>
      prev.includes(lang) ? (prev.length > 1 ? prev.filter((l) => l !== lang) : prev) : [...prev, lang]
    );
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await captainApi.updateProfile({
        fullname: { firstname: firstName.trim(), lastname: lastName.trim() },
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
        city: city.trim(),
        bio: bio.trim(),
        languages,
      });
      setCaptain(res.data.captain);
      toast('Sarathi profile saved to MongoDB', 'transit');
    } catch (err) {
      toast(err.response?.data?.message || 'Profile save failed', 'danger');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleTogglePref = async (key) => {
    const next = { ...preferences, [key]: !preferences[key] };
    setPreferences(next);
    try {
      const res = await captainApi.updateProfile({ preferences: next });
      setCaptain(res.data.captain);
    } catch (err) {
      setPreferences(preferences);
      toast(err.response?.data?.message || 'Could not update preference', 'danger');
    }
  };

  const handleSaveVehicle = async (e) => {
    e.preventDefault();
    setSavingVehicle(true);
    try {
      const res = await captainApi.updateProfile({
        vehicle: {
          vehicleType,
          model: model.trim(),
          color: color.trim(),
          plate: plate.trim().toUpperCase(),
          capacity: Number(capacity),
        },
      });
      setCaptain(res.data.captain);
      toast('Vehicle updated & dispatch room synced', 'transit');
    } catch (err) {
      toast(err.response?.data?.message || 'Vehicle save failed', 'danger');
    } finally {
      setSavingVehicle(false);
    }
  };

  const handleSavePayout = async (e) => {
    e.preventDefault();
    setSavingPayout(true);
    try {
      const res = await captainApi.updateProfile({
        payoutDetails: {
          accountHolder: accountHolder.trim(),
          upiId: upiId.trim(),
          bankName: bankName.trim(),
          accountLast4: accountLast4.trim(),
          ifsc: ifsc.trim().toUpperCase(),
        },
      });
      setCaptain(res.data.captain);
      toast('Payout bank & UPI details saved', 'transit');
    } catch (err) {
      toast(err.response?.data?.message || 'Payout save failed', 'danger');
    } finally {
      setSavingPayout(false);
    }
  };

  const handleSaveEmergency = async (e) => {
    e.preventDefault();
    setSavingEmg(true);
    try {
      const res = await captainApi.updateProfile({
        emergencyContact: {
          name: emgName.trim(),
          relation: emgRelation.trim(),
          phone: emgPhone.trim(),
        },
      });
      setCaptain(res.data.captain);
      toast('Emergency contact saved', 'transit');
    } catch (err) {
      toast(err.response?.data?.message || 'Could not save emergency contact', 'danger');
    } finally {
      setSavingEmg(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast('New passwords do not match', 'danger');
      return;
    }
    setSavingPwd(true);
    try {
      await captainApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast('Password updated successfully', 'transit');
    } catch (err) {
      toast(err.response?.data?.message || 'Password update failed', 'danger');
    } finally {
      setSavingPwd(false);
    }
  };

  return (
    <CaptainLayout>
      <div className="py-6 sm:py-8 pb-24 space-y-5">
        {/* Hero Profile Card */}
        <div className="p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="relative shrink-0">
                <div className="w-16 h-16 rounded-full bg-[var(--ink)] text-[var(--bg)] flex items-center justify-center text-[22px] font-extrabold overflow-hidden border rf-divider">
                  {captain?.avatar ? (
                    <img src={captain.avatar} alt={captain.fullname?.firstname || 'Sarathi'} className="w-full h-full object-cover" />
                  ) : (
                    initials
                  )}
                </div>
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => fileRef.current?.click()}
                  aria-label="Upload profile photo"
                  title="Upload profile photo"
                  className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-transit text-white border-2 border-[var(--bg)] flex items-center justify-center hover:opacity-95"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-[22px] font-extrabold tracking-[-0.03em] truncate">
                    {captain?.fullname?.firstname} {captain?.fullname?.lastname}
                  </h1>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold ${
                      captain?.status === 'active'
                        ? 'bg-transit-light text-transit'
                        : 'bg-[var(--bg-stone)] text-[var(--ink-muted)]'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${captain?.status === 'active' ? 'bg-transit animate-pulse' : 'bg-[var(--ink-muted)]'}`} />
                    {captain?.status === 'active' ? 'Online' : 'Offline'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[12.5px] text-[var(--ink-muted)] mt-0.5 flex-wrap tabular-nums">
                  <span className="inline-flex items-center gap-1 font-bold text-[var(--ink)]">
                    <Star className="w-3.5 h-3.5 fill-signal-dot text-signal-dot" />
                    {captain?.rating > 0 ? captain.rating : 'New'}
                  </span>
                  <span>·</span>
                  <span className="uppercase font-semibold">{canonicalType(captain?.vehicle?.vehicleType)}</span>
                  {captain?.city && (
                    <>
                      <span>·</span>
                      <span>{captain.city}</span>
                    </>
                  )}
                  {memberSince && (
                    <>
                      <span>·</span>
                      <span>Since {memberSince}</span>
                    </>
                  )}
                </div>
                {captain?.avatar && (
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={handleRemoveAvatar}
                    className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-danger hover:underline"
                  >
                    <Trash2 className="w-3 h-3" /> Remove photo
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
                className="px-3 py-2 rounded-xl rf-btn-secondary text-[12px] font-semibold inline-flex items-center gap-1.5"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {theme === 'dark' ? 'Light' : 'Dark'}
              </button>
              <button
                type="button"
                onClick={logout}
                className="px-3 py-2 rounded-xl rf-btn-secondary text-[12px] font-semibold text-danger hover:bg-danger-light hover:border-danger-border inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign out
              </button>
            </div>
          </div>

          {/* Profile Completion Bar */}
          <div className="pt-3 border-t rf-divider space-y-1.5">
            <div className="flex items-center justify-between text-[12px] font-semibold">
              <span className="text-[var(--ink-soft)] inline-flex items-center gap-1.5">
                <CheckCircle2 className={`w-3.5 h-3.5 ${completionPct === 100 ? 'text-transit' : 'text-[var(--ink-muted)]'}`} />
                Profile completeness
              </span>
              <span className="font-bold tabular-nums">{completionPct}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[var(--bg-stone)] overflow-hidden">
              <div
                className="h-full rounded-full bg-transit transition-all duration-300"
                style={{ width: `${completionPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Real KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 tabular-nums">
          <div className="p-4 rounded-2xl border rf-divider bg-[var(--bg)]">
            <div className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">Today net</div>
            <div className="text-[22px] font-extrabold text-transit mt-0.5">{formatINR(summary.todayEarnings || 0)}</div>
          </div>
          <div className="p-4 rounded-2xl border rf-divider bg-[var(--bg)]">
            <div className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">Lifetime trips</div>
            <div className="text-[22px] font-extrabold mt-0.5">{(captain?.trips ?? summary.completedCount ?? 0).toLocaleString()}</div>
          </div>
          <div className="p-4 rounded-2xl border rf-divider bg-[var(--bg)]">
            <div className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">Acceptance rate</div>
            <div className="text-[22px] font-extrabold mt-0.5">{summary.acceptanceRate ?? 0}%</div>
          </div>
          <div className="p-4 rounded-2xl border rf-divider bg-[var(--bg)]">
            <div className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-[var(--ink-muted)]">KYC verified</div>
            <div className="text-[22px] font-extrabold mt-0.5">
              {verifiedDocsCount}/{documents.length || 5}
            </div>
          </div>
        </div>

        {/* Section Tabs */}
        <div className="p-1 rounded-xl bg-[var(--bg-stone)] border rf-divider grid grid-cols-2 sm:grid-cols-4 gap-1">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`py-2 px-3 rounded-lg text-[12.5px] font-bold inline-flex items-center justify-center gap-1.5 transition-all ${
                  active
                    ? 'bg-[var(--bg)] text-[var(--ink)] shadow-card border rf-divider'
                    : 'text-[var(--ink-soft)] hover:text-[var(--ink)] border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: PERSONAL & PREFERENCES */}
        {tab === 'personal' && (
          <div className="grid lg:grid-cols-12 gap-5">
            <form onSubmit={handleSaveProfile} className="lg:col-span-7 p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-4">
              <div className="flex items-center gap-2 text-[16px] font-extrabold">
                <UserCog className="w-4 h-4 text-transit" /> Personal Details
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cap-first" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">First Name</label>
                  <input id="cap-first" required minLength={2} value={firstName} onChange={(e) => setFirstName(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
                </div>
                <div>
                  <label htmlFor="cap-last" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Last Name</label>
                  <input id="cap-last" value={lastName} onChange={(e) => setLastName(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cap-email" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Email Address</label>
                  <input id="cap-email" type="email" required autoCapitalize="none" autoCorrect="off" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
                </div>
                <div>
                  <label htmlFor="cap-phone" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Phone Number</label>
                  <input id="cap-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98XXXXXXXX" className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
                </div>
              </div>

              <div>
                <label htmlFor="cap-city" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Operating City / Hub</label>
                <input id="cap-city" value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Sikar, Jaipur, Delhi NCR" className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="cap-bio" className="text-[11px] font-bold uppercase text-[var(--ink-muted)]">About / Greeting to Yatris</label>
                  <span className="text-[10.5px] text-[var(--ink-muted)] tabular-nums">{bio.length}/220</span>
                </div>
                <textarea
                  id="cap-bio"
                  rows={2}
                  maxLength={220}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Clean vehicle, smooth driving, always on time."
                  className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13px] resize-none"
                />
              </div>

              <div>
                <div className="text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-2">Languages Spoken</div>
                <div className="flex flex-wrap gap-1.5">
                  {LANGUAGE_OPTIONS.map((lang) => {
                    const active = languages.includes(lang);
                    return (
                      <button
                        key={lang}
                        type="button"
                        onClick={() => toggleLanguage(lang)}
                        className={`px-3 py-1.5 rounded-full text-[12px] font-semibold border transition-colors ${
                          active
                            ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                            : 'bg-[var(--bg-stone)] text-[var(--ink-soft)] rf-divider hover:border-[var(--line-strong)]'
                        }`}
                      >
                        {lang}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button type="submit" disabled={savingProfile} className="rf-btn-primary px-5 py-2.5 rounded-xl text-[13px] font-bold">
                {savingProfile ? 'Saving…' : 'Save profile'}
              </button>
            </form>

            <div className="lg:col-span-5 p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-3 h-fit">
              <div className="flex items-center gap-2 text-[16px] font-extrabold">
                <SlidersHorizontal className="w-4 h-4 text-transit" /> Work Preferences
              </div>
              <p className="text-[12px] text-[var(--ink-muted)]">
                Auto-saved to MongoDB whenever you toggle an option.
              </p>
              <div className="space-y-2 pt-1">
                {PREF_ITEMS.map(({ key, label }) => {
                  const on = Boolean(preferences[key]);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => handleTogglePref(key)}
                      className={`w-full px-3.5 py-3 rounded-xl border text-left text-[13px] font-semibold flex items-center justify-between transition-colors ${
                        on
                          ? 'bg-[var(--ink)] text-[var(--bg)] border-transparent'
                          : 'bg-[var(--bg-stone)] text-[var(--ink-soft)] rf-divider'
                      }`}
                    >
                      <span>{label}</span>
                      <span className={`w-2.5 h-2.5 rounded-full ${on ? 'bg-transit' : 'bg-[var(--line-strong)]'}`} />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: VEHICLE & KYC */}
        {tab === 'vehicle' && (
          <div className="grid lg:grid-cols-12 gap-5">
            <form onSubmit={handleSaveVehicle} className="lg:col-span-6 p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-[16px] font-extrabold">Registered Vehicle</h2>
                <img
                  src={`/images/vehicles/${vehicleType}.png`}
                  alt={model || 'Vehicle'}
                  draggable={false}
                  className="w-20 h-14 object-contain drop-shadow-[0_2px_5px_rgba(0,0,0,0.16)]"
                />
              </div>

              <div>
                <div className="text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-2">
                  Vehicle Category (determines which rides you receive)
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {VEHICLE_OPTIONS.map((opt) => {
                    const active = vehicleType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setVehicleType(opt.id);
                          setCapacity(String(opt.cap));
                        }}
                        className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 transition-all ${
                          active
                            ? 'bg-[var(--bg-stone)] border-[var(--ink)] ring-1 ring-[var(--ink)]'
                            : 'bg-[var(--bg)] rf-divider hover:bg-[var(--bg-stone)]'
                        }`}
                      >
                        <img
                          src={`/images/vehicles/${opt.id}.png`}
                          alt={opt.label}
                          draggable={false}
                          className="w-14 h-9 object-contain"
                        />
                        <span className="text-[11.5px] font-bold">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="veh-model" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Model</label>
                <input id="veh-model" required value={model} onChange={(e) => setModel(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="veh-color" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Color</label>
                  <input id="veh-color" required value={color} onChange={(e) => setColor(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
                </div>
                <div>
                  <label htmlFor="veh-plate" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Plate Number</label>
                  <input id="veh-plate" required value={plate} onChange={(e) => setPlate(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px] font-mono uppercase" />
                </div>
              </div>
              <div>
                <label htmlFor="veh-cap" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Yatri Capacity</label>
                <input id="veh-cap" type="number" min={1} max={12} value={capacity} onChange={(e) => setCapacity(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
              </div>
              <button type="submit" disabled={savingVehicle} className="rf-btn-primary px-5 py-2.5 rounded-xl text-[13px] font-bold">
                {savingVehicle ? 'Saving…' : 'Save vehicle'}
              </button>
            </form>

            <div className="lg:col-span-6 p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[16px] font-extrabold">
                  <FileCheck2 className="w-4 h-4 text-transit" /> Verification Documents
                </div>
                <span className="text-[11.5px] font-bold text-transit tabular-nums">{kycPct}% verified</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[var(--bg-stone)] overflow-hidden">
                <div className="h-full rounded-full bg-transit transition-all" style={{ width: `${kycPct}%` }} />
              </div>

              <div className="divide-y rf-divider pt-1">
                {documents.length === 0 ? (
                  <div className="py-6 text-[13px] text-[var(--ink-muted)]">No document records found.</div>
                ) : (
                  documents.map((doc) => (
                    <div key={doc.key} className="py-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-bold">{doc.name}</div>
                          <div className="text-[11px] font-mono text-[var(--ink-muted)] flex items-center gap-2 flex-wrap">
                            {doc.number ? <span>{doc.number}</span> : <span>Not submitted</span>}
                            {doc.updatedAt && doc.status === 'verified' && (
                              <span className="font-sans">
                                · Updated {new Date(doc.updatedAt).toLocaleDateString('en-IN')}
                              </span>
                            )}
                          </div>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                            doc.status === 'verified'
                              ? 'bg-transit-light text-transit'
                              : 'bg-signal-light text-signal'
                          }`}
                        >
                          {doc.status === 'verified' ? <ShieldCheck className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                          {doc.status}
                        </span>
                      </div>
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const num = docInputs[doc.key] || '';
                          const ok = await updateDocument(doc.key, num);
                          if (ok) setDocInputs((prev) => ({ ...prev, [doc.key]: '' }));
                        }}
                        className="flex gap-2"
                      >
                        <input
                          id={`doc-${doc.key}`}
                          aria-label={`${doc.name} number`}
                          value={docInputs[doc.key] || ''}
                          onChange={(e) => setDocInputs((prev) => ({ ...prev, [doc.key]: e.target.value }))}
                          placeholder={doc.number ? 'Update document number' : 'Enter document number to verify'}
                          className="rf-input flex-1 px-3 py-1.5 rounded-lg text-[12px] font-mono uppercase placeholder:normal-case placeholder:font-sans"
                        />
                        <button type="submit" className="rf-btn-secondary px-3 py-1.5 rounded-lg text-[12px] font-bold">
                          Save
                        </button>
                      </form>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: PAYOUT & EMERGENCY CONTACT */}
        {tab === 'payout' && (
          <div className="grid lg:grid-cols-12 gap-5">
            <form onSubmit={handleSavePayout} className="lg:col-span-7 p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-4">
              <div className="flex items-center gap-2 text-[16px] font-extrabold">
                <Wallet className="w-4 h-4 text-transit" /> Payout Bank & UPI Details
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="pay-holder" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Account Holder Name</label>
                  <input id="pay-holder" value={accountHolder} onChange={(e) => setAccountHolder(e.target.value)} placeholder="As on bank passbook" className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
                </div>
                <div>
                  <label htmlFor="pay-upi" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">UPI ID</label>
                  <input id="pay-upi" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={upiId} onChange={(e) => setUpiId(e.target.value)} placeholder="name@upi" className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px] font-mono" />
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="pay-bank" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Bank Name</label>
                  <input id="pay-bank" value={bankName} onChange={(e) => setBankName(e.target.value)} placeholder="HDFC / SBI / ICICI" className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
                </div>
                <div>
                  <label htmlFor="pay-last4" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Account Last 4 Digits</label>
                  <input id="pay-last4" maxLength={4} value={accountLast4} onChange={(e) => setAccountLast4(e.target.value.replace(/\D/g, ''))} placeholder="4321" className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px] font-mono" />
                </div>
                <div>
                  <label htmlFor="pay-ifsc" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">IFSC Code</label>
                  <input id="pay-ifsc" maxLength={11} autoCapitalize="characters" value={ifsc} onChange={(e) => setIfsc(e.target.value.toUpperCase())} placeholder="HDFC0001234" className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px] font-mono uppercase" />
                </div>
              </div>
              <p className="text-[11.5px] text-[var(--ink-muted)]">
                For privacy, only the last 4 digits of your bank account are stored.
              </p>
              <button type="submit" disabled={savingPayout} className="rf-btn-primary px-5 py-2.5 rounded-xl text-[13px] font-bold">
                {savingPayout ? 'Saving…' : 'Save payout details'}
              </button>
            </form>

            <form onSubmit={handleSaveEmergency} className="lg:col-span-5 p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-4 h-fit">
              <div className="flex items-center gap-2 text-[16px] font-extrabold">
                <ShieldAlert className="w-4 h-4 text-danger" /> Emergency Contact
              </div>
              <div>
                <label htmlFor="emg-name" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Contact Name</label>
                <input id="emg-name" value={emgName} onChange={(e) => setEmgName(e.target.value)} placeholder="Trusted family or friend" className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
              </div>
              <div>
                <label htmlFor="emg-rel" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Relation</label>
                <input id="emg-rel" value={emgRelation} onChange={(e) => setEmgRelation(e.target.value)} placeholder="Brother / Spouse / Parent" className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
              </div>
              <div>
                <label htmlFor="emg-phone" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Phone Number</label>
                <input id="emg-phone" type="tel" value={emgPhone} onChange={(e) => setEmgPhone(e.target.value)} placeholder="+91 98XXXXXXXX" className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
              </div>
              <button type="submit" disabled={savingEmg} className="rf-btn-primary px-5 py-2.5 rounded-xl text-[13px] font-bold">
                {savingEmg ? 'Saving…' : 'Save emergency contact'}
              </button>
            </form>
          </div>
        )}

        {/* TAB 4: SECURITY */}
        {tab === 'security' && (
          <div className="grid lg:grid-cols-12 gap-5">
            <form onSubmit={handleChangePassword} className="lg:col-span-6 p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[16px] font-extrabold">
                  <Lock className="w-4 h-4 text-transit" /> Change Password
                </div>
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  className="text-[11.5px] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] inline-flex items-center gap-1"
                >
                  {showPwd ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {showPwd ? 'Hide' : 'Show'}
                </button>
              </div>
              <div>
                <label htmlFor="pwd-curr" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Current Password</label>
                <input id="pwd-curr" required type={showPwd ? 'text' : 'password'} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
              </div>
              <div>
                <label htmlFor="pwd-new" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">New Password (min 6 chars)</label>
                <input id="pwd-new" required minLength={6} type={showPwd ? 'text' : 'password'} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
              </div>
              <div>
                <label htmlFor="pwd-confirm" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Confirm New Password</label>
                <input id="pwd-confirm" required minLength={6} type={showPwd ? 'text' : 'password'} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
              </div>
              <button type="submit" disabled={savingPwd} className="rf-btn-primary px-5 py-2.5 rounded-xl text-[13px] font-bold">
                {savingPwd ? 'Updating…' : 'Update password'}
              </button>
            </form>

            <div className="lg:col-span-6 p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-3 h-fit">
              <div className="text-[16px] font-extrabold">Account Session & Privacy</div>
              <div className="space-y-2 text-[13px] text-[var(--ink-soft)]">
                <div className="flex justify-between py-2 border-b rf-divider">
                  <span>Authentication</span>
                  <span className="font-bold text-transit">JWT + bcrypt verified</span>
                </div>
                <div className="flex justify-between py-2 border-b rf-divider">
                  <span>Registered email</span>
                  <span className="font-mono text-[12px] text-[var(--ink)] truncate max-w-[60%]">{captain?.email}</span>
                </div>
                <div className="flex justify-between py-2 border-b rf-divider">
                  <span>Member since</span>
                  <span className="font-semibold text-[var(--ink)]">
                    {captain?.createdAt ? new Date(captain.createdAt).toLocaleDateString('en-IN') : '—'}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={logout}
                className="mt-2 px-4 py-2.5 rounded-xl bg-danger-light text-danger border border-danger-border text-[13px] font-bold inline-flex items-center gap-1.5"
              >
                <LogOut className="w-4 h-4" /> Sign out from this device
              </button>
            </div>
          </div>
        )}
      </div>
    </CaptainLayout>
  );
}
