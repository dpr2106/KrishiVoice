import React, { useState, useEffect, useCallback } from 'react';
import {
  ArrowLeft,
  Tractor,
  Phone,
  LogOut,
  MapPin,
  Clock,
  Check,
  X,
  Inbox,
  UserPlus,
  LogIn
} from 'lucide-react';
import { partnerAuth, fetchPartnerRequests, updateBookingStatus } from '../services/api';

const STORAGE_KEY = 'krishivoice_partner';

export function PartnerPortal({ onBackToFarmer }) {
  const [partner, setPartner] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [authMode, setAuthMode] = useState('login'); // login | signup
  const [phoneInput, setPhoneInput] = useState('');
  const [signupForm, setSignupForm] = useState({
    owner_name: '',
    phone_number: '',
    equipment_type: 'tractor',
    equipment_model: '',
    horsepower: '45 HP',
    hourly_rate: '650',
    location_zone: ''
  });
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const [requests, setRequests] = useState([]);
  const [updatingId, setUpdatingId] = useState(null);

  const loadRequests = useCallback(async () => {
    if (!partner?.id) return;
    try {
      const data = await fetchPartnerRequests(partner.id);
      if (data.requests) setRequests(data.requests);
    } catch (err) {
      console.error('Failed to load partner requests:', err);
    }
  }, [partner?.id]);

  // Poll every 3 seconds for new farmer voice bookings
  useEffect(() => {
    if (!partner?.id) return;
    loadRequests();
    const interval = setInterval(loadRequests, 3000);
    return () => clearInterval(interval);
  }, [partner?.id, loadRequests]);

  const handleLogin = async (e, overridePhone = null) => {
    if (e) e.preventDefault();
    const phone = (overridePhone || phoneInput).trim();
    if (!phone) return;
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await partnerAuth({ phone_number: phone });
      setPartner(res.partner);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(res.partner));
    } catch (err) {
      if (err.needsRegistration) {
        setSignupForm((prev) => ({ ...prev, phone_number: phone }));
        setAuthMode('signup');
      }
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      const res = await partnerAuth(signupForm);
      setPartner(res.partner);
      localStorage.setItem(STORAGE_KEY, JSON.stringify(res.partner));
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    setPartner(null);
    setRequests([]);
    localStorage.removeItem(STORAGE_KEY);
  };

  const handleAction = async (bookingId, status, etaMinutes = null) => {
    setUpdatingId(bookingId);
    try {
      await updateBookingStatus(bookingId, status, etaMinutes);
      await loadRequests();
    } catch (err) {
      console.error('Failed to update job:', err);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Partner Header */}
      <header className="bg-slate-900 text-white px-4 py-3.5 shadow-md sticky top-0 z-30">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToFarmer}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition"
              aria-label="Back to Farmer Booking"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="font-bold text-base leading-tight">KrishiVoice Partner</h1>
              <p className="text-[11px] text-slate-300 leading-none">
                Equipment Owner Portal
              </p>
            </div>
          </div>

          {partner && (
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-1.5 text-xs font-semibold bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-xl transition"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 max-w-lg w-full mx-auto px-4 py-6">
        {!partner ? (
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="bg-emerald-100 text-emerald-800 p-3 rounded-2xl">
                <Tractor className="w-7 h-7" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {authMode === 'login' ? 'Equipment Partner Sign In' : 'Register Your Equipment'}
                </h2>
                <p className="text-xs text-slate-500">
                  Receive live voice booking requests from nearby farmers
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 bg-slate-100 p-1 rounded-xl mb-5">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError('');
                }}
                className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                  authMode === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setAuthError('');
                }}
                className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                  authMode === 'signup'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Sign Up
              </button>
            </div>

            {authError && (
              <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-xl p-3 mb-4">
                {authError}
              </div>
            )}

            {authMode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Registered Mobile Number
                  </label>
                  <div className="relative">
                    <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3" />
                    <input
                      type="tel"
                      required
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="+91-9876543210"
                      className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full bg-slate-900 hover:bg-slate-800 text-white font-bold py-3 rounded-xl text-sm transition disabled:opacity-50"
                >
                  {authLoading ? 'Signing in...' : 'Sign In to Dashboard'}
                </button>

                {/* Quick Partner Demo Accounts */}
                <div className="pt-4 border-t border-slate-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Quick Partner Demo Accounts
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { label: 'Ravi Kumar (Tractor • Pune)', phone: '+91-9876543210' },
                      { label: 'Suresh Patel (Harvester • Indore)', phone: '+91-9876543211' }
                    ].map((demo) => (
                      <button
                        key={demo.phone}
                        type="button"
                        onClick={() => handleLogin(null, demo.phone)}
                        className="text-xs bg-slate-100 hover:bg-emerald-50 hover:text-emerald-900 text-slate-700 font-medium px-3 py-1.5 rounded-lg border border-slate-200 transition"
                      >
                        {demo.label}
                      </button>
                    ))}
                  </div>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSignup} className="space-y-3.5">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
                    <input
                      type="text"
                      required
                      value={signupForm.owner_name}
                      onChange={(e) => setSignupForm({ ...signupForm, owner_name: e.target.value })}
                      placeholder="Srinivas Rao"
                      className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number</label>
                    <input
                      type="tel"
                      required
                      value={signupForm.phone_number}
                      onChange={(e) => setSignupForm({ ...signupForm, phone_number: e.target.value })}
                      placeholder="+91-9876500001"
                      className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Equipment</label>
                    <select
                      value={signupForm.equipment_type}
                      onChange={(e) => setSignupForm({ ...signupForm, equipment_type: e.target.value })}
                      className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-emerald-700"
                    >
                      <option value="tractor">Tractor</option>
                      <option value="harvester">Harvester</option>
                      <option value="cultivator">Cultivator</option>
                      <option value="tiller">Power Tiller</option>
                      <option value="sprayer">Sprayer</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Service City / Village</label>
                    <input
                      type="text"
                      required
                      value={signupForm.location_zone}
                      onChange={(e) => setSignupForm({ ...signupForm, location_zone: e.target.value })}
                      placeholder="e.g. Pune, Jaipur, Delhi"
                      className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Model & HP</label>
                    <input
                      type="text"
                      value={signupForm.equipment_model}
                      onChange={(e) => setSignupForm({ ...signupForm, equipment_model: e.target.value })}
                      placeholder="Mahindra 575 DI"
                      className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Hourly Rate (₹)</label>
                    <input
                      type="number"
                      required
                      value={signupForm.hourly_rate}
                      onChange={(e) => setSignupForm({ ...signupForm, hourly_rate: e.target.value })}
                      className="w-full text-sm px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-emerald-700"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authLoading}
                  className="w-full bg-emerald-800 hover:bg-emerald-900 text-white font-bold py-3 rounded-xl text-sm transition disabled:opacity-50"
                >
                  {authLoading ? 'Creating Partner Account...' : 'Register & Open Dashboard'}
                </button>
              </form>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {/* Authenticated Partner Banner */}
            <div className="bg-white rounded-2xl p-4 shadow-xs border border-slate-200 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                  Online & Receiving Voice Requests
                </p>
                <h2 className="text-lg font-bold text-slate-900 mt-0.5">{partner.owner_name}</h2>
                <p className="text-xs text-slate-500 capitalize">
                  {partner.equipment_model} ({partner.equipment_type}) • {partner.location_zone} • ₹{partner.hourly_rate}/hr
                </p>
              </div>
              <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            </div>

            <div className="flex items-center justify-between pt-2">
              <h3 className="text-sm font-bold text-slate-800">Incoming Farmer Requests</h3>
              <span className="text-xs text-slate-500">Auto-refreshes every 3s</span>
            </div>

            {requests.length === 0 ? (
              <div className="bg-white rounded-2xl p-10 text-center border border-slate-200">
                <Inbox className="w-10 h-10 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">No requests yet</p>
                <p className="text-xs text-slate-400 mt-1">
                  When a farmer books a {partner.equipment_type} in {partner.location_zone}, it will appear here immediately.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {requests.map((job) => (
                  <div
                    key={job.id}
                    className={`bg-white rounded-2xl p-4 shadow-xs border transition ${
                      job.status === 'confirmed'
                        ? 'border-amber-300 ring-2 ring-amber-100'
                        : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 capitalize text-base">
                            {job.equipment_type} Request #{job.id}
                          </span>
                          <span
                            className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                              job.status === 'confirmed'
                                ? 'bg-amber-100 text-amber-800'
                                : job.status === 'accepted'
                                ? 'bg-emerald-100 text-emerald-800'
                                : job.status === 'completed'
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-red-50 text-red-600'
                            }`}
                          >
                            {job.status === 'confirmed' ? 'New Request' : job.status}
                          </span>
                        </div>
                        {(job.acres || job.duration_minutes || job.specification) && (
                          <p className="text-xs text-slate-600 mt-0.5 font-medium">
                            {[
                              job.acres ? `${job.acres} acres` : null,
                              job.duration_minutes ? `${job.duration_minutes} mins` : null,
                              job.specification
                            ]
                              .filter(Boolean)
                              .join(' • ')}
                          </p>
                        )}
                      </div>

                      {job.estimated_cost ? (
                        <span className="text-sm font-extrabold text-emerald-800">
                          Est. ₹{job.estimated_cost}
                        </span>
                      ) : (
                        <span className="text-xs font-semibold text-slate-500">
                          ₹{partner.hourly_rate}/hr
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-4 text-xs text-slate-600 mt-2.5">
                      <span className="flex items-center gap-1 capitalize">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {job.location}
                      </span>
                      <span className="flex items-center gap-1 capitalize">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        {job.timeframe}
                      </span>
                    </div>

                    {job.status === 'confirmed' && (
                      <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
                        <p className="text-[11px] font-semibold text-slate-500">
                          Accept & send live ETA to farmer:
                        </p>
                        <div className="flex gap-2">
                          {[10, 20, 30].map((mins) => (
                            <button
                              key={mins}
                              type="button"
                              disabled={updatingId === job.id}
                              onClick={() => handleAction(job.id, 'accepted', mins)}
                              className="flex-1 bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-bold py-2 rounded-xl flex items-center justify-center gap-1 transition"
                            >
                              <Check className="w-3.5 h-3.5" />
                              {mins} min
                            </button>
                          ))}
                          <button
                            type="button"
                            disabled={updatingId === job.id}
                            onClick={() => handleAction(job.id, 'cancelled')}
                            className="px-3 bg-red-50 hover:bg-red-100 text-red-600 text-xs font-bold py-2 rounded-xl flex items-center justify-center transition"
                            aria-label="Decline request"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    )}

                    {job.status === 'accepted' && (
                      <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-xs font-semibold text-emerald-700">
                          Farmer notified • ETA {job.eta_minutes || 15} mins
                        </span>
                        <button
                          type="button"
                          disabled={updatingId === job.id}
                          onClick={() => handleAction(job.id, 'completed')}
                          className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-3.5 py-1.5 rounded-xl transition"
                        >
                          Mark Completed
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
