'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  User,
  ShieldCheck,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Building2,
  Calendar,
  Phone,
  Mail,
  Anchor,
  Save,
  Camera,
  Trash2,
  Upload
} from 'lucide-react';
import QRCode from 'react-qr-code';
import { TwoFactorAuthCard } from '@newsim/ui';

export default function ProfileClient() {
  const [profile, setProfile] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState('');
  // Profile Picture State
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState('');
  const [avatarError, setAvatarError] = useState('');
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);


  // Seafarer Registration Number (SRN) State
  const [inputSrn, setInputSrn] = useState('');
  const [savingSrn, setSavingSrn] = useState(false);
  const [srnMsg, setSrnMsg] = useState('');
  const [srnError, setSrnError] = useState('');

  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPass, setChangingPass] = useState(false);
  const [passMsg, setPassMsg] = useState('');
  const [passError, setPassError] = useState('');

  // MFA
  const [mfaEnabled, setMfaEnabled] = useState(false);

  const fetchProfile = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/trainee/profile');
      const json = await res.json();
      if (json.success) {
        setProfile(json.data);
        setFirstName(json.data.firstName || '');
        setLastName(json.data.lastName || '');
        setPhone(json.data.phone || '');
        setInputSrn(json.data.srn || '');
        setAvatarUrl(json.data.avatarUrl || null);
        setMfaEnabled(json.data.mfaEnabled || false);
        window.dispatchEvent(new Event('profile-updated'));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setAvatarError('Please select a valid image file (JPEG, PNG, WEBP).');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('Image file size must be less than 5MB.');
      return;
    }

    setAvatarError('');
    setAvatarMsg('');
    setAvatarLoading(true);

    try {
      // Compress and resize using HTML5 Canvas to 320x320
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new window.Image();
        img.onload = async () => {
          const canvas = document.createElement('canvas');
          const maxDim = 320;
          let width = img.width;
          let height = img.height;

          // Calculate aspect ratio cropped/fit square
          const minSide = Math.min(width, height);
          const startX = (width - minSide) / 2;
          const startY = (height - minSide) / 2;

          canvas.width = maxDim;
          canvas.height = maxDim;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, startX, startY, minSide, minSide, 0, 0, maxDim, maxDim);
            const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
            setAvatarUrl(dataUrl);

            // Save to server
            const res = await fetch('/api/trainee/profile', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                action: 'UPDATE_AVATAR',
                avatarUrl: dataUrl,
              }),
            });
            const resJson = await res.json();
            if (resJson.success) {
              setAvatarMsg('Profile photo updated successfully.');
              setTimeout(() => setAvatarMsg(''), 4000);
            } else {
              setAvatarError(resJson.error || 'Failed to save avatar.');
            }
          }
          setAvatarLoading(false);
        };
        img.onerror = () => {
          setAvatarError('Failed to process image file.');
          setAvatarLoading(false);
        };
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      setAvatarError(err?.message || 'Error uploading profile image.');
      setAvatarLoading(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarError('');
    setAvatarMsg('');
    setAvatarLoading(true);
    try {
      const res = await fetch('/api/trainee/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_AVATAR',
          avatarUrl: null,
        }),
      });
      const resJson = await res.json();
      if (resJson.success) {
        setAvatarUrl(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
        setAvatarMsg('Profile photo removed.');
        setTimeout(() => setAvatarMsg(''), 4000);
      } else {
        setAvatarError(resJson.error || 'Failed to remove avatar.');
      }
    } catch {
      setAvatarError('Error removing profile photo.');
    } finally {
      setAvatarLoading(false);
    }
  };

  const handleSaveSrn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSrnError('');
    setSrnMsg('');
    const cleanSrn = inputSrn.trim();
    if (!cleanSrn) {
      setSrnError('Please enter a valid Seafarer Registration Number.');
      return;
    }

    try {
      setSavingSrn(true);
      const res = await fetch('/api/trainee/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_SRN',
          srn: cleanSrn,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setSrnMsg(profile?.srn ? 'Seafarer Registration Number updated successfully.' : 'Seafarer Registration Number saved successfully.');
        setTimeout(() => setSrnMsg(''), 4000);
        await fetchProfile();
      } else {
        setSrnError(json.error || 'Failed to save SRN.');
      }
    } catch (err: any) {
      setSrnError(err?.message || 'Network error updating SRN.');
    } finally {
      setSavingSrn(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingProfile(true);
      setProfileMsg('');
      const res = await fetch('/api/trainee/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'UPDATE_PROFILE',
          firstName,
          lastName,
          phone,
          srn: inputSrn.trim(),
        }),
      });
      const json = await res.json();
      if (json.success) {
        setProfileMsg('Personal profile information updated successfully.');
        await fetchProfile();
        setTimeout(() => setProfileMsg(''), 4000);
      } else {
        setProfileMsg(json.error || 'Failed to update profile.');
      }
    } catch (err: any) {
      setProfileMsg(err?.message || 'Error updating profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');
    setPassMsg('');

    if (newPassword !== confirmPassword) {
      setPassError('New passwords do not match');
      return;
    }
    if (newPassword.length < 12) {
      setPassError('Password must be at least 12 characters long');
      return;
    }
    if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/[0-9]/.test(newPassword) || !/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(newPassword)) {
      setPassError('Password must include uppercase, lowercase, number, and special character');
      return;
    }

    try {
      setChangingPass(true);
      const res = await fetch('/api/trainee/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'CHANGE_PASSWORD',
          currentPassword,
          newPassword,
        }),
      });
      const json = await res.json();
      if (json.success) {
        setPassMsg('Password successfully changed!');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        setTimeout(() => setPassMsg(''), 4000);
      } else {
        setPassError(json.error || 'Failed to change password');
      }
    } catch (err) {
      setPassError('Error changing password');
    } finally {
      setChangingPass(false);
    }
  };

  const completionItems = [
    { label: 'Profile photo', done: Boolean(avatarUrl) },
    { label: 'First name', done: Boolean(profile?.firstName) },
    { label: 'Last name', done: Boolean(profile?.lastName) },
    { label: 'Official email', done: Boolean(profile?.email) },
    { label: 'Mobile phone', done: Boolean(profile?.phone) },
    { label: 'Seafarer Registration Number (SRN)', done: Boolean(profile?.srn) },
    { label: 'Two-factor authentication', done: Boolean(mfaEnabled) },
  ];
  const completedCount = completionItems.filter((i) => i.done).length;
  const completionPct = profile ? Math.round((completedCount / completionItems.length) * 100) : 0;
  const missingItems = completionItems.filter((i) => !i.done).map((i) => i.label);

  return (
    <div className="space-y-6 animate-in fade-in duration-500 w-full">
      {/* Profile completion is derived from the actual profile data (not hardcoded) */}
      {/* Header */}
      <div>
        <div className="flex items-center gap-2 mb-1">
          <span className="px-2.5 py-0.5 rounded-badge text-[11px] font-mono font-bold uppercase tracking-wider bg-[#1F5F8B]/10 text-[#1F5F8B] dark:text-[#5FA8D3] border border-slate-200/80 dark:border-slate-800">
            Seafarer Account Settings
          </span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-[#F8FAFC] tracking-tight font-heading">
          Profile & Security Center
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-[#CBD5E1] font-sans mt-0.5">
          Manage your official maritime credentials, contact details, and account protection.
        </p>
      </div>

      {/* Profile Completion Meter */}
      <div className="p-6 rounded-card bg-white dark:bg-[#0E1B2A] border border-slate-200/80 dark:border-slate-800 shadow-sm relative overflow-hidden space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-extrabold text-sm text-slate-900 dark:text-[#F8FAFC] font-heading">
              Profile Completion Status
            </span>
            <span className="px-2 py-0.5 rounded-badge text-[10px] font-mono font-bold bg-[#1F5F8B]/10 text-[#1F5F8B] dark:text-[#5FA8D3] border border-[#1F5F8B]/20">
              {loading ? '...' : `${completionPct}% Done`}
            </span>
          </div>
          <span className="text-xs font-mono text-[#1F5F8B] font-semibold">
            {profile?.srn ? 'Verified Maritime Trainee' : 'Verification Pending'}
          </span>
        </div>

        <div className="w-full h-3 rounded-full bg-slate-50 dark:bg-slate-900/60 overflow-hidden">
          <div
            className="h-full bg-[#1F5F8B] rounded-full"
            style={{ width: `${completionPct}%`, transition: 'width 0.5s ease' }}
          />
        </div>
        <p className="text-[11px] font-mono text-slate-600 dark:text-slate-400">
          {loading
            ? 'Checking profile details...'
            : missingItems.length === 0
            ? 'All profile details are complete. Add passport copy in registrar office for overseas endorsements.'
            : `Missing: ${missingItems.join(', ')}.`}
        </p>
      </div>

            {/* PROFILE PHOTO CARD */}
      <div className="p-6 rounded-card bg-white dark:bg-[#0E1B2A] border border-slate-200/80 dark:border-slate-800 shadow-sm relative overflow-hidden space-y-4">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Camera className="w-4 h-4 text-[#1F5F8B]" />
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-[#F8FAFC] font-heading tracking-wide uppercase">
              PROFILE PICTURE
            </h3>
          </div>
          <span className="text-[11px] font-mono text-slate-400">
            {avatarUrl ? 'Photo Active' : 'Default Avatar'}
          </span>
        </div>

        {avatarMsg && (
          <div className="p-3 rounded-panel bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-mono flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
            <span>{avatarMsg}</span>
          </div>
        )}

        {avatarError && (
          <div className="p-3 rounded-panel bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-mono flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{avatarError}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center gap-6 pt-2">
          {/* Avatar Preview */}
          <div className="relative group shrink-0">
            <div className="w-24 h-24 rounded-full overflow-hidden bg-[#1F5F8B]/10 border-2 border-[#1F5F8B]/30 flex items-center justify-center shadow-md">
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt="Trainee Avatar"
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-2xl font-mono font-bold text-[#1F5F8B] dark:text-[#5FA8D3]">
                  {profile?.firstName ? `${profile.firstName[0]}${profile.lastName ? profile.lastName[0] : ''}`.toUpperCase() : 'TR'}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={avatarLoading}
              title="Change Photo"
              className="absolute -bottom-2 -right-2 p-2 rounded-button bg-[#1F5F8B] hover:bg-[#184C70] text-white shadow-lg cursor-pointer transition-all hover:scale-105 disabled:opacity-50"
            >
              <Camera className="w-4 h-4" />
            </button>
          </div>

          {/* Details & Actions */}
          <div className="flex-1 space-y-2 text-center sm:text-left">
            <div>
              <h4 className="font-bold text-slate-900 dark:text-white text-sm">
                Official Seafarer Photo
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-sans mt-0.5">
                Upload your maritime identification headshot. Displays across your certificate records and trainee portal header.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleAvatarFileChange}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={avatarLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-button bg-[#1F5F8B] hover:bg-[#184C70] text-white font-bold text-xs shadow-md shadow-[#1F5F8B]/20 cursor-pointer transition-all disabled:opacity-50"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{avatarLoading ? 'Processing...' : 'Upload Photo'}</span>
              </button>

              {avatarUrl && (
                <button
                  type="button"
                  onClick={handleRemoveAvatar}
                  disabled={avatarLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-button bg-rose-500/10 hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 font-bold text-xs border border-rose-500/30 cursor-pointer transition-all disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              )}
            </div>
            <p className="text-[10px] text-slate-400 font-mono">
              Accepted formats: JPG, PNG, WebP (Max: 5MB). Automatically cropped to square.
            </p>
          </div>
        </div>
      </div>

      {/* SEAFARER INFORMATION (MANDATORY MARITIME CREDENTIAL PER SECTION 7) */}
      <div className="p-6 rounded-card bg-white dark:bg-[#0E1B2A] border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4 relative overflow-hidden">
        <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Anchor className="w-4 h-4 text-[#1F5F8B]" />
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-[#F8FAFC] font-heading tracking-wide uppercase">
              SEAFARER INFORMATION
            </h3>
          </div>
          <span
            className={`px-3 py-0.5 rounded-badge text-xs font-mono font-bold border ${
              profile?.srn
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
            }`}
          >
            Status: {profile?.srn ? 'Set' : 'Not Set'}
          </span>
        </div>

        {srnMsg && (
          <div className="p-3 rounded-panel bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-mono flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
            <span>{srnMsg}</span>
          </div>
        )}

        {srnError && (
          <div className="p-3 rounded-panel bg-rose-500/15 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-mono flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
            <span>{srnError}</span>
          </div>
        )}

        <form onSubmit={handleSaveSrn} className="space-y-4 text-xs">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="font-bold text-slate-800 dark:text-[#CBD5E1] uppercase text-[10px]">
                Seafarer's Registration Number (SRN)
              </label>
              <span className="text-[10px] font-mono text-[#1F5F8B] dark:text-[#5FA8D3] font-semibold">
                Editable Official Credential
              </span>
            </div>
            <input
              type="text"
              placeholder="Enter your official SRN (e.g. 1234567890)"
              value={inputSrn}
              onChange={(e) => setInputSrn(e.target.value)}
              disabled={savingSrn}
              className="w-full px-3 py-2.5 rounded-input bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-black dark:text-[#F8FAFC] font-mono outline-none focus:border-[#1F5F8B] disabled:bg-slate-50 disabled:dark:bg-slate-900/60 disabled:text-slate-500 transition-colors"
            />
            <p className="text-[10px] text-slate-500 font-sans">
              Your verified Seafarer Registration Number (SRN) issued by MARINA. Required for STCW course admissions, assessments, and maritime endorsements. You can edit and update this number whenever needed.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="submit"
              disabled={savingSrn || !inputSrn.trim() || inputSrn.trim() === (profile?.srn || '').trim()}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-button bg-[#1F5F8B] hover:bg-[#184C70] hover:opacity-95 text-white font-bold text-xs shadow-md shadow-[#1F5F8B]/20 transition-all disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingSrn ? 'SAVING SRN...' : profile?.srn ? 'UPDATE SRN' : 'SAVE SRN'}</span>
            </button>

            {profile?.srn && inputSrn.trim() !== (profile.srn || '').trim() && (
              <button
                type="button"
                onClick={() => {
                  setInputSrn(profile.srn || '');
                  setSrnError('');
                }}
                disabled={savingSrn}
                className="px-4 py-2.5 rounded-button bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs transition-all cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Grid: Personal Info + Security */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Personal Details Form */}
        <div className="p-6 rounded-card bg-white dark:bg-[#0E1B2A] border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4 relative overflow-hidden">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
            <User className="w-4 h-4 text-[#1F5F8B]" />
            <h3 className="font-extrabold text-sm text-slate-900 dark:text-[#F8FAFC] font-heading">
              Personal Information
            </h3>
          </div>

          {profileMsg && (
            <div className="p-3 rounded-panel bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-mono">
              {profileMsg}
            </div>
          )}

          <form onSubmit={handleUpdateProfile} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-bold text-slate-800 dark:text-[#CBD5E1] uppercase text-[10px]">
                  First Name
                </label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  className="w-full px-3 py-2 rounded-input bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-black dark:text-[#F8FAFC] outline-none focus:border-[#1F5F8B]"
                />
              </div>
              <div className="space-y-1">
                <label className="font-bold text-slate-800 dark:text-[#CBD5E1] uppercase text-[10px]">
                  Last Name
                </label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  className="w-full px-3 py-2 rounded-input bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-black dark:text-[#F8FAFC] outline-none focus:border-[#1F5F8B]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-800 dark:text-[#CBD5E1] uppercase text-[10px]">
                Email (Official Login)
              </label>
              <input
                type="email"
                value={profile?.email || ''}
                disabled
                className="w-full px-3 py-2 rounded-input bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-slate-500 cursor-not-allowed"
              />
            </div>

            <div className="space-y-1">
              <label className="font-bold text-slate-800 dark:text-[#CBD5E1] uppercase text-[10px]">
                Mobile Phone
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 rounded-input bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-black dark:text-[#F8FAFC] outline-none focus:border-[#1F5F8B]"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-800 dark:text-[#CBD5E1] uppercase text-[10px]">
                  Seafarer Registration Number (SRN)
                </label>
                <span className="text-[10px] text-[#1F5F8B] dark:text-[#5FA8D3] font-mono">Editable</span>
              </div>
              <input
                type="text"
                value={inputSrn}
                onChange={(e) => setInputSrn(e.target.value)}
                placeholder="Enter official 10-digit SRN"
                className="w-full px-3 py-2 rounded-input bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-black dark:text-[#F8FAFC] font-mono outline-none focus:border-[#1F5F8B]"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full py-2.5 rounded-button bg-[#1F5F8B] hover:bg-[#184C70] hover:opacity-95 text-white font-bold text-xs shadow-md shadow-[#1F5F8B]/20 transition-all"
            >
              {savingProfile ? 'Saving...' : 'Save Profile Changes'}
            </button>
          </form>
        </div>

        {/* Account Security & Password */}
        <div className="space-y-6">
          {/* Password Change Card */}
          <div className="p-6 rounded-card bg-white dark:bg-[#0E1B2A] border border-slate-200/80 dark:border-slate-800 shadow-sm space-y-4 relative overflow-hidden">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <KeyRound className="w-4 h-4 text-[#1F5F8B]" />
              <h3 className="font-extrabold text-sm text-slate-900 dark:text-[#F8FAFC] font-heading">
                Change Password
              </h3>
            </div>

            {passMsg && (
              <div className="p-3 rounded-panel bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-mono">
                {passMsg}
              </div>
            )}
            {passError && (
              <div className="p-3 rounded-panel bg-rose-500/15 text-rose-700 dark:text-rose-300 text-xs font-mono">
                {passError}
              </div>
            )}

            <form onSubmit={handleChangePassword} className="space-y-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-800 dark:text-[#CBD5E1] uppercase text-[10px]">
                  Current Password
                </label>
                <input
                  type="password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="w-full px-3 py-2 rounded-input bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-black dark:text-[#F8FAFC] outline-none focus:border-[#1F5F8B]"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-800 dark:text-[#CBD5E1] uppercase text-[10px]">
                  New Password
                </label>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 12 characters (strong)"
                  required
                  className="w-full px-3 py-2 rounded-input bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-black dark:text-[#F8FAFC] outline-none focus:border-[#1F5F8B]"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-800 dark:text-[#CBD5E1] uppercase text-[10px]">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-type new password"
                  required
                  className="w-full px-3 py-2 rounded-input bg-white dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-black dark:text-[#F8FAFC] outline-none focus:border-[#1F5F8B]"
                />
              </div>

              <button
                type="submit"
                disabled={changingPass}
                className="w-full py-2.5 rounded-button bg-[#1F5F8B] hover:bg-[#184C70] hover:opacity-95 text-white font-bold text-xs shadow-md shadow-[#1F5F8B]/20 transition-all"
              >
                {changingPass ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </div>

          <TwoFactorAuthCard
            roleLabel="Trainee"
            mfaEnabled={Boolean(mfaEnabled)}
            endpoint="/api/trainee/profile"
            requiresPasswordStepUp={profile?.hasLocalPassword !== false}
            renderQr={(uri) => (
              <QRCode value={uri} size={152} style={{ height: 'auto', maxWidth: '100%', width: '100%' }} />
            )}
            onMfaUpdated={(enabled) => {
              setMfaEnabled(enabled);
              fetchProfile();
            }}
            className="rounded-card shadow-sm"
          />
        </div>
      </div>
    </div>
  );
}

