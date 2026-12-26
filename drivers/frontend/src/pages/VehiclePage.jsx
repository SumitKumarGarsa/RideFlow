import React, { useState, useEffect } from 'react';
import { ShieldCheck, FileCheck2, Clock, UserCog, Star } from 'lucide-react';
import CaptainLayout from '../components/CaptainLayout';
import { useCaptainStore } from '../context/CaptainStoreContext';
import { captainApi } from '../services/api';

export default function VehiclePage() {
  const { captain, setCaptain, updateDocument, toast } = useCaptainStore();

  const [firstName, setFirstName] = useState(captain?.fullname?.firstname || '');
  const [lastName, setLastName] = useState(captain?.fullname?.lastname || '');
  const [email, setEmail] = useState(captain?.email || '');
  const [phone, setPhone] = useState(captain?.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [model, setModel] = useState(captain?.vehicle?.model || '');
  const [color, setColor] = useState(captain?.vehicle?.color || '');
  const [plate, setPlate] = useState(captain?.vehicle?.plate || '');
  const [capacity, setCapacity] = useState(String(captain?.vehicle?.capacity || 4));
  const [saving, setSaving] = useState(false);
  const [docInputs, setDocInputs] = useState({});

  useEffect(() => {
    setFirstName(captain?.fullname?.firstname || '');
    setLastName(captain?.fullname?.lastname || '');
    setEmail(captain?.email || '');
    setPhone(captain?.phone || '');
    setModel(captain?.vehicle?.model || '');
    setColor(captain?.vehicle?.color || '');
    setPlate(captain?.vehicle?.plate || '');
    setCapacity(String(captain?.vehicle?.capacity || 4));
  }, [captain?._id, captain?.fullname?.firstname, captain?.fullname?.lastname, captain?.email, captain?.phone, captain?.vehicle?.model, captain?.vehicle?.color, captain?.vehicle?.plate, captain?.vehicle?.capacity]);

  const documents = captain?.documents || [];
  const initials = `${captain?.fullname?.firstname?.[0] || ''}${captain?.fullname?.lastname?.[0] || ''}`.toUpperCase() || 'C';

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await captainApi.updateProfile({
        fullname: { firstname: firstName.trim(), lastname: lastName.trim() },
        email: email.trim().toLowerCase(),
        phone: phone.trim(),
      });
      setCaptain(res.data.captain);
      toast('Sarathi profile saved to MongoDB', 'transit');
    } catch (err) {
      toast(err.response?.data?.message || 'Profile save failed', 'danger');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await captainApi.updateProfile({
        vehicle: { model, color, plate, capacity: Number(capacity) },
      });
      setCaptain(res.data.captain);
      toast('Vehicle details saved to MongoDB', 'transit');
    } catch (err) {
      toast(err.response?.data?.message || 'Save failed', 'danger');
    } finally {
      setSaving(false);
    }
  };

  return (
    <CaptainLayout>
      <div className="py-6 sm:py-8 space-y-6">
        <div className="p-5 rounded-2xl border rf-divider bg-[var(--bg)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-full bg-[var(--ink)] text-[var(--bg)] flex items-center justify-center text-[20px] font-extrabold shrink-0">
              {initials}
            </div>
            <div>
              <h1 className="text-[24px] font-extrabold tracking-[-0.03em]">
                {captain?.fullname?.firstname} {captain?.fullname?.lastname}
              </h1>
              <div className="flex items-center gap-2 text-[12.5px] text-[var(--ink-muted)] mt-0.5 tabular-nums">
                <span className="inline-flex items-center gap-1 font-bold text-[var(--ink)]">
                  <Star className="w-3.5 h-3.5 fill-signal-dot text-signal-dot" />
                  {captain?.rating || '4.9'}
                </span>
                <span>·</span>
                <span className="uppercase font-semibold">{captain?.vehicle?.vehicleType}</span>
                <span>·</span>
                <span>{captain?.trips || 0} trips</span>
              </div>
            </div>
          </div>
          <p className="text-[12.5px] text-[var(--ink-muted)]">
            Profile, vehicle & KYC numbers saved directly in MongoDB.
          </p>
        </div>

        {/* Sarathi Profile Editor */}
        <form onSubmit={handleSaveProfile} className="p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-4">
          <div className="flex items-center gap-2 text-[16px] font-extrabold">
            <UserCog className="w-4 h-4 text-transit" /> Edit Sarathi Profile
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label htmlFor="cap-first" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">First Name</label>
              <input id="cap-first" required minLength={2} value={firstName} onChange={(e) => setFirstName(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
            </div>
            <div>
              <label htmlFor="cap-last" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Last Name</label>
              <input id="cap-last" value={lastName} onChange={(e) => setLastName(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
            </div>
            <div>
              <label htmlFor="cap-email" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Email Address</label>
              <input id="cap-email" type="email" required autoCapitalize="none" autoCorrect="off" spellCheck={false} value={email} onChange={(e) => setEmail(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
            </div>
            <div>
              <label htmlFor="cap-phone" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Phone Number</label>
              <input id="cap-phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91 98XXXXXXXX" className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
            </div>
          </div>
          <button type="submit" disabled={savingProfile} className="rf-btn-primary px-5 py-2.5 rounded-xl text-[13px] font-bold">
            {savingProfile ? 'Saving…' : 'Save profile'}
          </button>
        </form>

        <div className="grid lg:grid-cols-12 gap-5">
          <form onSubmit={handleSave} className="lg:col-span-6 p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[16px] font-extrabold">Registered Vehicle</h2>
              <img
                src={`/images/vehicles/${
                  captain?.vehicle?.vehicleType === 'motorcycle'
                    ? 'moto'
                    : captain?.vehicle?.vehicleType === 'car'
                    ? 'go'
                    : captain?.vehicle?.vehicleType || 'go'
                }.png`}
                alt={captain?.vehicle?.model || 'Vehicle'}
                draggable={false}
                className="w-20 h-14 object-contain drop-shadow-[0_2px_5px_rgba(0,0,0,0.16)]"
              />
            </div>
            <div>
              <label htmlFor="veh-model" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Model</label>
              <input id="veh-model" value={model} onChange={(e) => setModel(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="veh-color" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Color</label>
                <input id="veh-color" value={color} onChange={(e) => setColor(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
              </div>
              <div>
                <label htmlFor="veh-plate" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Plate Number</label>
                <input id="veh-plate" value={plate} onChange={(e) => setPlate(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px] font-mono uppercase" />
              </div>
            </div>
            <div>
              <label htmlFor="veh-cap" className="block text-[11px] font-bold uppercase text-[var(--ink-muted)] mb-1">Passenger Capacity</label>
              <input id="veh-cap" type="number" min={1} max={8} value={capacity} onChange={(e) => setCapacity(e.target.value)} className="rf-input w-full px-3.5 py-2.5 rounded-xl text-[13.5px]" />
            </div>
            <button type="submit" disabled={saving} className="rf-btn-primary px-5 py-2.5 rounded-xl text-[13px] font-bold">
              {saving ? 'Saving…' : 'Save vehicle'}
            </button>
          </form>

          <div className="lg:col-span-6 p-5 rounded-2xl border rf-divider bg-[var(--bg)] space-y-3">
            <div className="flex items-center gap-2 text-[16px] font-extrabold">
              <FileCheck2 className="w-4 h-4 text-transit" /> Verification Documents
            </div>
            <div className="divide-y rf-divider">
              {documents.length === 0 ? (
                <div className="py-6 text-[13px] text-[var(--ink-muted)]">No document records found.</div>
              ) : (
                documents.map((doc) => (
                  <div key={doc.key} className="py-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-[13.5px] font-bold">{doc.name}</div>
                        {doc.number && (
                          <div className="text-[11px] font-mono text-[var(--ink-muted)]">{doc.number}</div>
                        )}
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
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
                        placeholder="Enter document number to verify"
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
      </div>
    </CaptainLayout>
  );
}
