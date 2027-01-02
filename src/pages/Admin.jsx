import React, { useState, useEffect } from 'react';
import { useHotels } from '../context/HotelContext';
import { Link } from 'react-router-dom';
import { 
  Mountain, LayoutDashboard, CalendarDays, Building2, BedDouble, 
  Archive, Users, CreditCard, FileText, Tag, Image as ImageIcon, 
  Settings, Search, Bell, Plus, Headset, CalendarCheck, Wallet, 
  PieChart, Users as UsersIcon, ArrowRight, MapPin, Edit2, Trash2, Check, X, MoreVertical,
  Clock, CheckCircle, Mail, Send, Copy, Download, FileSpreadsheet, UserCheck, ShieldCheck, Key, Menu, Link2, ExternalLink, RotateCcw, AlertTriangle, Eye, Phone
} from 'lucide-react';
import { format, isSameDay, isAfter, isBefore, parseISO, startOfDay } from 'date-fns';
import { exportCorporateHotelExcel } from '../utils/excelExporter';

const STAFF_MENU_TABS = [
  { id: 'dashboard', label: 'Dashboard' },
  { id: 'guests', label: 'Registered Guests' },
  { id: 'bookings', label: 'Bookings' },
  { id: 'properties', label: 'Properties' },
  { id: 'rooms', label: 'Rooms' },
  { id: 'payments', label: 'Payments' },
  { id: 'reports', label: 'Reports' },
  { id: 'offers', label: 'Offers & Packages' },
  { id: 'settings', label: 'Settings' }
];

export default function Admin() {
  const { properties, bookings, inventoryAlerts, addProperty, removeProperty, updateProperty, rooms, addRoomType, removeRoomType, updateRoomType, removeBooking } = useHotels();
  const [activeTab, setActiveTab] = useState('dashboard');
  const [bookingsResetKey, setBookingsResetKey] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  
  const [isLoggedIn, setIsLoggedIn] = useState(!!localStorage.getItem('adminToken'));
  const [loginForm, setLoginForm] = useState({ username: '', password: '' });
  const [loginError, setLoginError] = useState('');
  const [showAdminForgot, setShowAdminForgot] = useState(false);
  const [adminForgotStep, setAdminForgotStep] = useState('request'); // 'request' | 'verify'
  const [adminForgotUsername, setAdminForgotUsername] = useState('');
  const [adminResetOtp, setAdminResetOtp] = useState('');
  const [adminNewPassword, setAdminNewPassword] = useState('');
  const [adminConfirmPassword, setAdminConfirmPassword] = useState('');
  const [adminResetMsg, setAdminResetMsg] = useState({ type: '', text: '' });
  const [adminResetLoading, setAdminResetLoading] = useState(false);
  const [loggedInUser, setLoggedInUser] = useState(() => {
    try {
      const saved = localStorage.getItem('adminUserData');
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  });

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(loginForm)
      });
      const data = await res.json();
      if (data.success) {
        localStorage.setItem('adminToken', data.token);
        if (data.user) {
          localStorage.setItem('adminUserData', JSON.stringify(data.user));
          setLoggedInUser(data.user);
        }
        setIsLoggedIn(true);
      } else {
        setLoginError(data.error || 'Login failed');
      }
    } catch (err) {
      setLoginError('Error connecting to server');
    }
  };

  const handleAdminForgotRequest = async (e) => {
    e.preventDefault();
    setAdminResetMsg({ type: '', text: '' });
    if (!adminForgotUsername.trim()) {
      setAdminResetMsg({ type: 'error', text: 'Please enter your admin username.' });
      return;
    }
    setAdminResetLoading(true);
    try {
      const res = await fetch('/api/admin/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: adminForgotUsername.trim() })
      });
      const data = await res.json();
      if (data.success) {
        setAdminForgotStep('verify');
        setAdminResetMsg({ type: 'success', text: data.message || 'Verification code sent to designated alert emails and phones.' });
      } else {
        setAdminResetMsg({ type: 'error', text: data.error || 'Could not send reset code.' });
      }
    } catch {
      setAdminResetMsg({ type: 'error', text: 'Error connecting to server.' });
    } finally {
      setAdminResetLoading(false);
    }
  };

  const handleAdminResetPassword = async (e) => {
    e.preventDefault();
    setAdminResetMsg({ type: '', text: '' });
    if (adminNewPassword !== adminConfirmPassword) {
      setAdminResetMsg({ type: 'error', text: 'Passwords do not match.' });
      return;
    }
    if (adminNewPassword.length < 6) {
      setAdminResetMsg({ type: 'error', text: 'Password must be at least 6 characters.' });
      return;
    }
    setAdminResetLoading(true);
    try {
      const res = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: adminForgotUsername.trim(),
          otp: adminResetOtp.trim(),
          newPassword: adminNewPassword
        })
      });
      const data = await res.json();
      if (data.success) {
        setAdminResetMsg({ type: 'success', text: data.message || 'Password reset successfully! You can now sign in.' });
        setAdminResetOtp('');
        setAdminNewPassword('');
        setAdminConfirmPassword('');
        setTimeout(() => {
          setShowAdminForgot(false);
          setAdminForgotStep('request');
          setLoginForm(prev => ({ ...prev, username: adminForgotUsername.trim(), password: '' }));
          setAdminResetMsg({ type: '', text: '' });
        }, 2000);
      } else {
        setAdminResetMsg({ type: 'error', text: data.error || 'Failed to reset password.' });
      }
    } catch {
      setAdminResetMsg({ type: 'error', text: 'Error connecting to server.' });
    } finally {
      setAdminResetLoading(false);
    }
  };

  const [downloadingBackup, setDownloadingBackup] = useState(false);

  const handleDownloadBackup = async () => {
    const token = localStorage.getItem('adminToken');
    if (!token) {
      alert('Session expired. Please log in again.');
      return;
    }
    setDownloadingBackup(true);
    try {
      const res = await fetch('/api/admin/backup', {
        method: 'GET',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        alert(errData.error || 'Failed to download backup.');
        return;
      }
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sabharwal-hotels-backup-${new Date().toISOString().slice(0, 10)}.sqlite`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      alert('Error downloading database backup.');
    } finally {
      setDownloadingBackup(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('adminToken');
    localStorage.removeItem('adminUserData');
    setLoggedInUser(null);
    setIsLoggedIn(false);
  };
  
  const [adminProfile, setAdminProfile] = useState(() => {
    const saved = localStorage.getItem('adminProfileData');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed?.image && typeof parsed.image === 'string' && parsed.image.includes('pravatar.cc')) {
          parsed.image = `https://ui-avatars.com/api/?name=${encodeURIComponent(parsed.name || 'Admin')}&background=E5E7EB&color=111827`;
          localStorage.setItem('adminProfileData', JSON.stringify(parsed));
        }
        return parsed;
      } catch {}
    }
    const u = localStorage.getItem('adminUserData');
    const parsedUser = u ? JSON.parse(u) : null;
    const displayName = parsedUser?.name || 'Administrator';
    return {
      name: displayName,
      role: parsedUser?.role === 'superadmin' ? 'Super Admin' : (parsedUser?.role === 'manager' ? 'Hotel Manager' : 'Staff'),
      image: `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=E5E7EB&color=111827`,
      firstName: displayName.split(' ')[0] || 'Admin'
    };
  });
  const [showProfileEdit, setShowProfileEdit] = useState(false);
  const [profileForm, setProfileForm] = useState(adminProfile);

  // Auto-redirect logged-in staff to their first permitted tab (must stay above conditional returns)
  useEffect(() => {
    if (!isLoggedIn) return;
    const isSA = !loggedInUser || loggedInUser.role === 'superadmin' || loggedInUser.username === 'admin';
    const tabs = Array.isArray(loggedInUser?.allowedTabs) ? loggedInUser.allowedTabs : [];
    if (!isSA && tabs.length > 0 && !tabs.includes(activeTab)) {
      setActiveTab(tabs[0]);
    }
  }, [isLoggedIn, loggedInUser, activeTab]);

  const saveProfile = () => {
    const firstName = profileForm.name.split(' ')[0];
    const newProfile = { ...profileForm, firstName };
    setAdminProfile(newProfile);
    localStorage.setItem('adminProfileData', JSON.stringify(newProfile));
    setShowProfileEdit(false);
  };

  const handleProfileImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const data = new FormData();
    data.append('image', file);
    try {
      const res = await fetch('/api/upload', { method: 'POST', body: data });
      const result = await res.json();
      if (result.success) {
        setProfileForm(prev => ({ ...prev, image: `${result.url}` }));
      }
    } catch (err) {
      console.error("Upload failed", err);
      alert("Failed to upload image.");
    }
  };

  if (!isLoggedIn) {
    return (
      <div style={{ minHeight: '100vh', backgroundColor: '#F9FAFB', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'Inter, sans-serif' }}>
        <div style={{ backgroundColor: 'white', padding: 40, borderRadius: 16, width: '100%', maxWidth: 400, boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)' }}>
          <Link to="/" style={{ textAlign: 'center', marginBottom: 32, display: 'block', textDecoration: 'none' }} title="Back to Home">
            <img src="/logo_dark.png" alt="Sabharwal Hospitality" style={{ height: 60, marginBottom: 16, cursor: 'pointer' }} />
            <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#111827', margin: 0 }}>
              {showAdminForgot ? 'Reset Password' : 'Admin Login'}
            </h2>
          </Link>

          {showAdminForgot ? (
            <>
              {adminResetMsg.text && (
                <div style={{
                  backgroundColor: adminResetMsg.type === 'success' ? '#ECFDF5' : '#FEE2E2',
                  color: adminResetMsg.type === 'success' ? '#065F46' : '#B91C1C',
                  padding: '12px 16px',
                  borderRadius: 8,
                  fontSize: '0.875rem',
                  marginBottom: 20
                }}>
                  {adminResetMsg.text}
                </div>
              )}

              {adminForgotStep === 'request' ? (
                <form onSubmit={handleAdminForgotRequest} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                  <p style={{ margin: 0, fontSize: '0.875rem', color: '#6B7280', lineHeight: 1.5 }}>
                    Enter your admin username. A 6-digit verification code and security alert will be sent to the 2 designated alert emails and 2 phone numbers.
                  </p>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 8 }}>Username</label>
                    <input
                      type="text"
                      value={adminForgotUsername}
                      onChange={e => setAdminForgotUsername(e.target.value)}
                      placeholder="e.g. admin"
                      style={{ width: '100%', padding: '12px 16px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.95rem', outline: 'none', boxSizing: 'border-box' }}
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={adminResetLoading}
                    style={{ backgroundColor: '#0A192F', color: 'white', padding: 14, borderRadius: 8, border: 'none', fontWeight: 600, fontSize: '1rem', cursor: adminResetLoading ? 'not-allowed' : 'pointer', opacity: adminResetLoading ? 0.7 : 1 }}
                  >
                    {adminResetLoading ? 'Sending Code...' : 'Send Reset Code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleAdminResetPassword} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 6 }}>6-Digit Verification Code</label>
                    <input
                      type="text"
                      maxLength={6}
                      value={adminResetOtp}
                      onChange={e => setAdminResetOtp(e.target.value.replace(/\D/g, ''))}
                      placeholder="Enter 6-digit code"
                      style={{ width: '100%', padding: '12px 16px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '1.1rem', letterSpacing: 4, textAlign: 'center', fontWeight: 700, outline: 'none', boxSizing: 'border-box' }}
                      required
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 6 }}>New Password</label>
                    <input
                      type="password"
                      value={adminNewPassword}
                      onChange={e => setAdminNewPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      style={{ width: '100%', padding: '12px 16px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.95rem', outline: 'none', boxSizing: 'border-box' }}
                      required
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 6 }}>Confirm New Password</label>
                    <input
                      type="password"
                      value={adminConfirmPassword}
                      onChange={e => setAdminConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      style={{ width: '100%', padding: '12px 16px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.95rem', outline: 'none', boxSizing: 'border-box' }}
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={adminResetLoading}
                    style={{ backgroundColor: '#0A192F', color: 'white', padding: 14, borderRadius: 8, border: 'none', fontWeight: 600, fontSize: '1rem', cursor: adminResetLoading ? 'not-allowed' : 'pointer', opacity: adminResetLoading ? 0.7 : 1, marginTop: 4 }}
                  >
                    {adminResetLoading ? 'Resetting...' : 'Reset Password'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAdminForgotStep('request'); setAdminResetMsg({ type: '', text: '' }); }}
                    style={{ background: 'none', border: 'none', color: '#2563EB', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer', padding: 4 }}
                  >
                    Resend Code
                  </button>
                </form>
              )}

              <div style={{ textAlign: 'center', marginTop: 20 }}>
                <button
                  type="button"
                  onClick={() => { setShowAdminForgot(false); setAdminForgotStep('request'); setAdminResetMsg({ type: '', text: '' }); }}
                  style={{ background: 'none', border: 'none', color: '#4B5563', fontSize: '0.875rem', fontWeight: 600, cursor: 'pointer' }}
                >
                  &larr; Back to Sign In
                </button>
              </div>
            </>
          ) : (
            <>
              {loginError && (
                <div style={{ backgroundColor: '#FEE2E2', color: '#B91C1C', padding: '12px 16px', borderRadius: 8, fontSize: '0.875rem', marginBottom: 20 }}>
                  {loginError}
                </div>
              )}

              <form onSubmit={handleLogin} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 8 }}>Username</label>
                  <input 
                    type="text" 
                    value={loginForm.username}
                    onChange={e => setLoginForm({...loginForm, username: e.target.value})}
                    style={{ width: '100%', padding: '12px 16px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.95rem', outline: 'none', boxSizing: 'border-box' }}
                    required
                  />
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <label style={{ fontSize: '0.85rem', fontWeight: 600, color: '#4B5563' }}>Password</label>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAdminForgot(true);
                        setAdminForgotUsername(loginForm.username || '');
                        setAdminResetMsg({ type: '', text: '' });
                        setAdminForgotStep('request');
                      }}
                      style={{ background: 'none', border: 'none', color: '#2563EB', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer', padding: 0 }}
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <input 
                    type="password" 
                    value={loginForm.password}
                    onChange={e => setLoginForm({...loginForm, password: e.target.value})}
                    style={{ width: '100%', padding: '12px 16px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.95rem', outline: 'none', boxSizing: 'border-box' }}
                    required
                  />
                </div>
                <button type="submit" style={{ backgroundColor: '#0A192F', color: 'white', padding: 14, borderRadius: 8, border: 'none', fontWeight: 600, fontSize: '1rem', cursor: 'pointer', marginTop: 8 }}>
                  Sign In
                </button>
              </form>
            </>
          )}
          
          <div style={{ textAlign: 'center', marginTop: 24 }}>
            <Link to="/" style={{ color: '#6B7280', fontSize: '0.875rem', textDecoration: 'none' }}>&larr; Back to Website</Link>
          </div>
        </div>
      </div>
    );
  }

  // Filter properties and bookings based on user permissions
  const isSuperAdmin = !loggedInUser || loggedInUser.role === 'superadmin' || loggedInUser.username === 'admin';
  const allowedPropIds = loggedInUser?.allowedProperties || [];
  const allowedTabIds = Array.isArray(loggedInUser?.allowedTabs) ? loggedInUser.allowedTabs : [];
  const canViewTab = (tabId) => {
    if (isSuperAdmin) return true;
    if (tabId === 'users') return false;
    if (allowedTabIds.length === 0) return true;
    return allowedTabIds.includes(tabId);
  };

  const accessibleProperties = isSuperAdmin
    ? properties
    : properties.filter(p => allowedPropIds.includes(p.id) || allowedPropIds.includes(p.name));

  const accessibleBookings = isSuperAdmin
    ? bookings
    : bookings.filter(b => {
        if (!b.hotelId && !b.hotelName) return false;
        return allowedPropIds.includes(b.hotelId) || allowedPropIds.includes(b.hotelName);
      });

  const accessibleRooms = isSuperAdmin
    ? rooms
    : rooms.filter(r => allowedPropIds.includes(r.propertyId));

  return (
    <div className="admin-container">
      {/* Mobile Drawer Overlay */}
      <div 
        className={`admin-mobile-overlay ${mobileSidebarOpen ? 'open' : ''}`}
        onClick={() => setMobileSidebarOpen(false)}
      />
      
      {/* Sidebar */}
      <aside className={`admin-sidebar ${mobileSidebarOpen ? 'open' : ''}`}>
        <div style={{ padding: '24px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
          <Link to="/" style={{ display: 'flex', alignItems: 'center', textDecoration: 'none' }} title="Back to Home">
            <img src="/logo.png" alt="Sabharwal Hospitality" style={{ height: 60, cursor: 'pointer' }} />
          </Link>
          <button 
            className="admin-mobile-toggle"
            onClick={() => setMobileSidebarOpen(false)}
            style={{ backgroundColor: 'transparent', border: 'none', color: '#9CA3AF', padding: 4 }}
          >
            <X size={22} />
          </button>
        </div>
        
        <div style={{ padding: '20px 14px', display: 'flex', flexDirection: 'column', gap: 4 }}>
          {canViewTab('dashboard') && <NavItem icon={<LayoutDashboard size={20} />} label="Dashboard" active={activeTab === 'dashboard'} onClick={() => { setActiveTab('dashboard'); setMobileSidebarOpen(false); }} />}
          {isSuperAdmin && (
            <NavItem icon={<ShieldCheck size={20} />} label="Staff & Permissions" active={activeTab === 'users'} onClick={() => { setActiveTab('users'); setMobileSidebarOpen(false); }} />
          )}
          {canViewTab('guests') && <NavItem icon={<Users size={20} />} label="Registered Guests" active={activeTab === 'guests'} onClick={() => { setActiveTab('guests'); setMobileSidebarOpen(false); }} />}
          {canViewTab('bookings') && <NavItem icon={<CalendarDays size={20} />} label="Bookings" active={activeTab === 'bookings'} onClick={() => { setActiveTab('bookings'); setBookingsResetKey(k => k + 1); setMobileSidebarOpen(false); }} />}
          {canViewTab('properties') && <NavItem icon={<Building2 size={20} />} label="Properties" active={activeTab === 'properties'} onClick={() => { setActiveTab('properties'); setMobileSidebarOpen(false); }} />}
          {canViewTab('rooms') && <NavItem icon={<BedDouble size={20} />} label="Rooms" active={activeTab === 'rooms'} onClick={() => { setActiveTab('rooms'); setMobileSidebarOpen(false); }} />}
          {canViewTab('payments') && <NavItem icon={<CreditCard size={20} />} label="Payments" active={activeTab === 'payments'} onClick={() => { setActiveTab('payments'); setMobileSidebarOpen(false); }} />}
          {canViewTab('reports') && <NavItem icon={<FileText size={20} />} label="Reports" active={activeTab === 'reports'} onClick={() => { setActiveTab('reports'); setMobileSidebarOpen(false); }} />}
          {canViewTab('offers') && <NavItem icon={<Tag size={20} />} label="Offers & Packages" active={activeTab === 'offers'} onClick={() => { setActiveTab('offers'); setMobileSidebarOpen(false); }} />}
          {canViewTab('settings') && <NavItem icon={<Settings size={20} />} label="Settings" active={activeTab === 'settings'} onClick={() => { setActiveTab('settings'); setMobileSidebarOpen(false); }} />}
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => { handleDownloadBackup(); setMobileSidebarOpen(false); }}
              disabled={downloadingBackup}
              style={{
                marginTop: 14,
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                padding: '10px 14px',
                borderRadius: 10,
                border: '1px solid #86EFAC',
                backgroundColor: '#ECFDF5',
                color: '#059669',
                fontSize: '0.88rem',
                fontWeight: 700,
                cursor: downloadingBackup ? 'not-allowed' : 'pointer',
                opacity: downloadingBackup ? 0.7 : 1
              }}
            >
              <span>💾</span>
              {downloadingBackup ? 'Preparing Backup...' : 'Download Backup'}
            </button>
          )}
        </div>
      </aside>

      {/* Main Area */}
      <main className="admin-main">
        
        {/* Header */}
        <header className="admin-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button 
              className="admin-mobile-toggle"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open sidebar"
            >
              <Menu size={22} />
            </button>
            <div className="admin-search-box" style={{ display: 'flex', alignItems: 'center', backgroundColor: '#E5E7EB', padding: '8px 14px', borderRadius: 8, width: 320, maxWidth: '100%' }}>
              <Search size={18} color="#6B7280" style={{ flexShrink: 0 }} />
              <input 
                type="text" 
                placeholder="Search bookings, guests, rooms..." 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ border: 'none', background: 'transparent', outline: 'none', marginLeft: 10, width: '100%', fontSize: '0.85rem' }}
              />
              <div style={{ backgroundColor: 'white', padding: '2px 6px', borderRadius: 4, fontSize: '0.7rem', color: '#6B7280' }}>/</div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <Link to="/" style={{ color: 'var(--primary)', textDecoration: 'none', fontWeight: 500, fontSize: '0.85rem', display: 'none', whiteSpace: 'nowrap' }} className="desktop-only">Go to Booking Site &rarr;</Link>
            <div style={{ position: 'relative', cursor: 'pointer' }}>
              <Bell size={20} color="#4B5563" />
              <span style={{ position: 'absolute', top: -2, right: -2, width: 8, height: 8, backgroundColor: '#EF4444', borderRadius: '50%', border: '2px solid #F8F9FA' }}></span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', padding: '4px 8px', borderRadius: 8, transition: 'background-color 0.2s' }} onMouseEnter={e => e.currentTarget.style.backgroundColor = '#F3F4F6'} onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'} onClick={() => { setProfileForm(adminProfile); setShowProfileEdit(true); }}>
              <div style={{ width: 36, height: 36, borderRadius: '50%', backgroundImage: `url(${adminProfile.image})`, backgroundSize: 'cover', flexShrink: 0 }}></div>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#111827', lineHeight: 1.2 }}>{adminProfile.name}</span>
                <span style={{ fontSize: '0.75rem', color: '#6B7280' }}>
                  {adminProfile.role}
                </span>
              </div>
            </div>
            <button onClick={handleLogout} style={{ background: 'none', border: 'none', color: '#EF4444', fontSize: '0.82rem', fontWeight: 600, cursor: 'pointer', padding: '6px 10px', borderRadius: 6 }}>
              Logout
            </button>
          </div>
        </header>

        {/* Dynamic Content */}
        <div className="admin-content-pad">
          {activeTab === 'dashboard' && <DashboardView setActiveTab={setActiveTab} properties={accessibleProperties} bookings={accessibleBookings} inventoryAlerts={inventoryAlerts} rooms={accessibleRooms} adminProfile={adminProfile} />}
          {activeTab === 'users' && <UsersManagementView properties={properties} />}
          {activeTab === 'guests' && <GuestsView />}
          {activeTab === 'properties' && <PropertiesView properties={accessibleProperties} bookings={accessibleBookings} addProperty={addProperty} removeProperty={removeProperty} updateProperty={updateProperty} rooms={accessibleRooms} isSuperAdmin={isSuperAdmin} />}
          {activeTab === 'bookings' && <BookingsView bookings={accessibleBookings} properties={accessibleProperties} rooms={accessibleRooms} removeBooking={removeBooking} searchQuery={searchQuery} isSuperAdmin={isSuperAdmin} resetKey={bookingsResetKey} />}
          {activeTab === 'rooms' && <RoomsView properties={accessibleProperties} rooms={accessibleRooms} addRoomType={addRoomType} removeRoomType={removeRoomType} updateRoomType={updateRoomType} />}
          {activeTab === 'payments' && <PaymentsView bookings={accessibleBookings} properties={accessibleProperties} />}
          {activeTab === 'reports' && <ReportsView bookings={accessibleBookings} properties={accessibleProperties} rooms={accessibleRooms} inventoryAlerts={inventoryAlerts} />}
          {activeTab === 'offers' && <OffersView />}
          {activeTab === 'settings' && <SettingsView />}
        </div>
      </main>

      {showProfileEdit && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 100 }}>
          <div style={{ backgroundColor: 'white', padding: 32, borderRadius: 16, width: '100%', maxWidth: 400, boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
              <h3 style={{ margin: 0, fontSize: '1.2rem', color: '#111827' }}>Edit Profile</h3>
              <button onClick={() => setShowProfileEdit(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 4 }}><X size={20} color="#6B7280" /></button>
            </div>
            
            <div style={{ marginBottom: 20, display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{ width: 80, height: 80, borderRadius: '50%', backgroundImage: `url(${profileForm.image})`, backgroundSize: 'cover', marginBottom: 12, border: '1px solid #E5E7EB' }}></div>
              <input type="file" accept="image/*" id="profile-upload" style={{ display: 'none' }} onChange={handleProfileImageUpload} />
              <div style={{ display: 'flex', gap: 16 }}>
                <label htmlFor="profile-upload" style={{ fontSize: '0.85rem', color: 'var(--primary)', cursor: 'pointer', fontWeight: 500 }}>Change Photo</label>
                <button 
                  onClick={() => setProfileForm(prev => ({ ...prev, image: `https://ui-avatars.com/api/?name=${encodeURIComponent(prev.name || 'Admin')}&background=E5E7EB&color=111827` }))}
                  style={{ background: 'none', border: 'none', color: '#EF4444', fontSize: '0.85rem', cursor: 'pointer', fontWeight: 500, padding: 0 }}
                >
                  Remove Photo
                </button>
              </div>
            </div>

            <div style={{ marginBottom: 16 }}>
              <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Name</label>
              <input type="text" value={profileForm.name} onChange={e => setProfileForm({...profileForm, name: e.target.value})} style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} />
            </div>
            
            <div style={{ marginBottom: 24 }}>
              <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Role</label>
              <input type="text" value={profileForm.role} onChange={e => setProfileForm({...profileForm, role: e.target.value})} style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
              <button onClick={() => setShowProfileEdit(false)} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid #D1D5DB', backgroundColor: 'white', color: '#4B5563', fontWeight: 500, cursor: 'pointer' }}>Cancel</button>
              <button onClick={saveProfile} style={{ padding: '10px 20px', borderRadius: 8, border: 'none', backgroundColor: '#0A192F', color: 'white', fontWeight: 500, cursor: 'pointer' }}>Save Changes</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// -------------------------------------------------------------
// Views
// -------------------------------------------------------------

function DashboardView({ setActiveTab, properties, bookings, inventoryAlerts, rooms, adminProfile }) {
  const [today, setToday] = useState(startOfDay(new Date()));

  // Calculate actual total capacity based strictly on active properties and their room types
  const activePropIds = new Set((properties || []).map(p => p.id));
  const validRooms = Array.isArray(rooms) ? rooms.filter(r => activePropIds.has(r.propertyId)) : [];
  const totalRooms = validRooms.length > 0
    ? validRooms.reduce((sum, r) => sum + (Number(r.totalUnits) || 0), 0) 
    : properties.reduce((sum, p) => sum + (Number(p.roomsAvailable) || 0), 0);
  
  const activeBookingsToday = bookings.filter(b => {
    const checkIn = parseISO(b.checkIn);
    const checkOut = parseISO(b.checkOut);
    return (isBefore(checkIn, today) || isSameDay(checkIn, today)) && isAfter(checkOut, today);
  });

  const totalBookings = activeBookingsToday.length;
  const totalRevenue = activeBookingsToday.reduce((sum, b) => sum + (b.amount || 0), 0);
  
  const occupiedRooms = activeBookingsToday.reduce((sum, b) => sum + (b.rooms || 1), 0);
  const occupancyRate = totalRooms > 0 ? Math.round((occupiedRooms / totalRooms) * 100) : 0;
  
  const uniqueCustomers = new Set(activeBookingsToday.map(b => b.name)).size;

  const recentBookingsList = [...bookings].reverse().slice(0, 5).map(b => ({
    name: b.name,
    hotel: b.hotelName,
    dates: `${format(parseISO(b.checkIn), 'dd MMM')} - ${format(parseISO(b.checkOut), 'dd MMM')}`,
    amount: `₹${(b.amount || 0).toLocaleString()}`,
    status: b.status,
    statusColor: b.status === 'Confirmed' ? '#10B981' : b.status === 'Checked In' ? '#3B82F6' : '#F59E0B',
    statusBg: b.status === 'Confirmed' ? '#ECFDF5' : b.status === 'Checked In' ? '#EFF6FF' : '#FEF3C7',
  }));

  const roomStatus = [
    { label: 'Occupied', count: occupiedRooms, color: '#10B981' },
    { label: 'Available', count: totalRooms - occupiedRooms, color: '#3B82F6' },
  ];

  const conicGradient = totalRooms > 0 
    ? `conic-gradient(#10B981 0% ${occupancyRate}%, #3B82F6 ${occupancyRate}% 100%)`
    : `conic-gradient(#D1D5DB 0% 100%)`;

  const arrivalsList = bookings.filter(b => isSameDay(parseISO(b.checkIn), today)).map(b => ({
    name: b.name, hotel: b.hotelName, rooms: b.rooms, time: '2:00 PM'
  }));

  const departuresList = bookings.filter(b => isSameDay(parseISO(b.checkOut), today)).map(b => ({
    name: b.name, hotel: b.hotelName, rooms: b.rooms, time: '11:00 AM'
  }));

  const quickActions = [
    { label: 'New Booking', icon: <Plus size={16} color="#3B82F6" />, bg: '#EFF6FF' },
    { label: 'Manage Inventory', icon: <Archive size={16} color="#F59E0B" />, bg: '#FEF3C7' },
    { label: 'Add / Edit Room', icon: <BedDouble size={16} color="#3B82F6" />, bg: '#EFF6FF' },
    { label: 'Create Offer', icon: <Tag size={16} color="#10B981" />, bg: '#ECFDF5' },
  ];

  const getGreeting = () => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  };

  return (
    <>
      <div className="admin-greeting-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: 28, flexWrap: 'wrap', gap: 16 }}>
        <div>
          <div style={{ fontSize: '0.8rem', fontWeight: 600, letterSpacing: 2, color: '#6B7280', textTransform: 'uppercase', marginBottom: 6 }}>Welcome Back</div>
          <h1 style={{ fontSize: '2.3rem', fontFamily: 'var(--font-serif)', color: '#111827', margin: 0, lineHeight: 1.2 }}>{getGreeting()}, {adminProfile?.firstName || 'Aneesh'}</h1>
          <p style={{ color: '#6B7280', fontSize: '0.98rem', margin: '6px 0 0' }}>Here's what's happening across your hotels today.</p>
        </div>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <button
            onClick={() => exportCorporateHotelExcel({ bookings, properties, rooms, filterHotel: 'all', filterDate: 'all' })}
            style={{
              backgroundColor: '#059669',
              color: 'white',
              padding: '10px 18px',
              borderRadius: 10,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontWeight: 600,
              fontSize: '0.88rem',
              border: 'none',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(5, 150, 105, 0.25)',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = '#047857'}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = '#059669'}
          >
            <FileSpreadsheet size={16} /> Export Excel Report
          </button>

          <div 
            style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', position: 'relative', padding: 6, borderRadius: 10, transition: 'background 0.2s' }}
            onMouseEnter={e => e.currentTarget.style.backgroundColor = '#F3F4F6'}
            onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
            onClick={() => {
              try { document.getElementById('dash-date-picker').showPicker(); } catch(e) {}
            }}
          >
            <div style={{ padding: 10, backgroundColor: 'white', borderRadius: 10, border: '1px solid #E5E7EB', display: 'flex' }}>
              <CalendarCheck size={18} color="#111827" />
            </div>
            <div>
              <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#111827' }}>{format(today, 'EEEE, d MMM yyyy')}</div>
              <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>Click to select a different date.</div>
            </div>
            <input 
              id="dash-date-picker"
              type="date" 
              value={format(today, 'yyyy-MM-dd')}
              onChange={(e) => {
                if (e.target.value) setToday(startOfDay(parseISO(e.target.value)));
              }}
              style={{ position: 'absolute', width: 0, height: 0, opacity: 0, pointerEvents: 'none' }}
            />
          </div>
        </div>
      </div>

      <div className="admin-properties-preview-grid">
        {properties.slice(0, 4).map((p, i) => {
          const pBookings = activeBookingsToday.filter(b => b.hotelId === p.id);
          const pOccRooms = pBookings.reduce((sum, b) => sum + (b.rooms || 1), 0);
          
          // Calculate property capacity dynamically from rooms
          const pRooms = Array.isArray(rooms) ? rooms.filter(r => r.propertyId === p.id) : [];
          const pTotalCapacity = Array.isArray(rooms)
            ? pRooms.reduce((sum, r) => sum + (Number(r.totalUnits) || 0), 0) 
            : (Number(p.roomsAvailable) || 0);

          const pOccRate = pTotalCapacity > 0 ? Math.round((pOccRooms / pTotalCapacity) * 100) : 0;
          const colors = ['#3B82F6', '#10B981', '#F59E0B', '#8B5CF6'];
          const col = colors[i % 4];

          return (
            <div key={p.id} style={{ backgroundColor: 'white', borderRadius: 16, overflow: 'hidden', boxShadow: '0 4px 20px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column' }}>
              <div style={{ height: 140, backgroundImage: `url(${p.image})`, backgroundSize: 'cover', backgroundPosition: 'center', position: 'relative' }}>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    exportCorporateHotelExcel({ bookings, properties, rooms, filterHotel: p.id, filterDate: 'all' })
                      .catch(err => {
                        console.error('Export failed:', err);
                        alert('Could not export report for ' + p.name + '. Check console for details.');
                      });
                  }}
                  title={`Export Excel report for ${p.name}`}
                  style={{
                    position: 'absolute',
                    top: 10,
                    right: 10,
                    zIndex: 10,
                    backgroundColor: 'rgba(255, 255, 255, 0.95)',
                    backdropFilter: 'blur(4px)',
                    color: '#059669',
                    border: '1px solid rgba(5, 150, 105, 0.2)',
                    borderRadius: 8,
                    padding: '6px 10px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                    transition: 'all 0.15s ease'
                  }}
                  onMouseEnter={e => {
                    e.currentTarget.style.backgroundColor = '#059669';
                    e.currentTarget.style.color = '#FFFFFF';
                  }}
                  onMouseLeave={e => {
                    e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.95)';
                    e.currentTarget.style.color = '#059669';
                  }}
                >
                  <FileSpreadsheet size={14} /> Export Report
                </button>
              </div>
              <div style={{ padding: '16px 18px 18px', display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12 }}>
                    <div>
                      <h4 style={{ margin: '0 0 6px', fontSize: '1rem', color: '#111827', fontWeight: 600 }}>{p.name}</h4>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4, color: '#6B7280', fontSize: '0.8rem' }}>
                        <MapPin size={12} /> {p.location}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '1.2rem', fontWeight: 700, color: '#111827' }}>{pOccRate}%</div>
                      <div style={{ fontSize: '0.72rem', color: '#6B7280' }}>Occupancy</div>
                    </div>
                  </div>
                  <div style={{ width: '100%', height: 6, backgroundColor: '#F3F4F6', borderRadius: 3, overflow: 'hidden', marginBottom: 12 }}>
                    <div style={{ width: `${pOccRate}%`, height: '100%', backgroundColor: col, borderRadius: 3 }}></div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid #F3F4F6' }}>
                  <span style={{ fontSize: '0.78rem', color: '#6B7280' }}>
                    {pBookings.length} booking{pBookings.length !== 1 ? 's' : ''} today
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      exportCorporateHotelExcel({ bookings, properties, rooms, filterHotel: p.id, filterDate: 'all' })
                        .catch(err => {
                          console.error('Export failed:', err);
                          alert('Could not export report for ' + p.name + '. Check console for details.');
                        });
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#059669',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      cursor: 'pointer',
                      padding: 0
                    }}
                    onMouseEnter={e => e.currentTarget.style.textDecoration = 'underline'}
                    onMouseLeave={e => e.currentTarget.style.textDecoration = 'none'}
                  >
                    <Download size={13} /> Export Excel
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="admin-metric-grid">
        <MetricCard icon={<CalendarCheck size={22} color="#3B82F6" />} bg="#EFF6FF" title="Total Bookings" value={totalBookings} />
        <MetricCard icon={<Wallet size={22} color="#10B981" />} bg="#ECFDF5" title="Total Revenue" value={`₹${totalRevenue.toLocaleString()}`} />
        <MetricCard icon={<PieChart size={22} color="#F59E0B" />} bg="#FEF3C7" title="Occupancy Rate" value={`${occupancyRate}%`} />
        <MetricCard icon={<UsersIcon size={22} color="#3B82F6" />} bg="#EFF6FF" title="New Customers" value={uniqueCustomers} />
      </div>

      <div className="admin-two-col-grid">
        <DashboardCard title="Recent Bookings" action="View All" onAction={() => setActiveTab('bookings')}>
          <div className="admin-table-responsive">
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ color: '#6B7280', borderBottom: '1px solid #F3F4F6' }}>
                  <th style={{ textAlign: 'left', padding: '12px 0', fontWeight: 500 }}>Guest Name</th>
                  <th style={{ textAlign: 'left', padding: '12px 0', fontWeight: 500 }}>Hotel</th>
                  <th style={{ textAlign: 'left', padding: '12px 0', fontWeight: 500 }}>Dates</th>
                  <th style={{ textAlign: 'left', padding: '12px 0', fontWeight: 500 }}>Amount</th>
                  <th style={{ textAlign: 'left', padding: '12px 0', fontWeight: 500 }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {recentBookingsList.map((b, i) => (
                  <tr key={i} style={{ borderBottom: i === recentBookingsList.length -1 ? 'none' : '1px solid #F3F4F6' }}>
                    <td style={{ padding: '16px 0', display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ width: 32, height: 32, borderRadius: '50%', backgroundColor: '#E5E7EB', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, color: '#4B5563' }}>
                        {b.name.charAt(0)}
                      </div>
                      <span style={{ fontWeight: 500, color: '#111827' }}>{b.name}</span>
                    </td>
                    <td style={{ padding: '16px 0', color: '#4B5563' }}>{b.hotel}</td>
                    <td style={{ padding: '16px 0', color: '#4B5563' }}>{b.dates}</td>
                    <td style={{ padding: '16px 0', fontWeight: 500, color: '#111827' }}>{b.amount}</td>
                    <td style={{ padding: '16px 0' }}>
                      <span style={{ padding: '6px 12px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 600, color: b.statusColor, backgroundColor: b.statusBg }}>
                        {b.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {recentBookingsList.length === 0 && <tr><td colSpan="5" style={{padding: 20, textAlign: 'center', color: '#6B7280'}}>No bookings found.</td></tr>}
              </tbody>
            </table>
          </div>
        </DashboardCard>

        <DashboardCard title="Room Status" action="View All" onAction={() => setActiveTab('rooms')}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '16px 0' }}>
            <div style={{ position: 'relative', width: 160, height: 160, borderRadius: '50%', background: conicGradient, display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 24 }}>
              <div style={{ width: 120, height: 120, backgroundColor: 'white', borderRadius: '50%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                <span style={{ fontSize: '1.8rem', fontWeight: 700, color: '#111827' }}>{totalRooms}</span>
                <span style={{ fontSize: '0.75rem', color: '#6B7280' }}>Total Rooms</span>
              </div>
            </div>
            <div style={{ width: '100%' }}>
              {roomStatus.map((s, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ width: 10, height: 10, borderRadius: '50%', backgroundColor: s.color }}></div>
                    <span style={{ fontSize: '0.9rem', color: '#4B5563' }}>{s.label}</span>
                  </div>
                  <span style={{ fontSize: '1rem', fontWeight: 600, color: '#111827' }}>{s.count}</span>
                </div>
              ))}
            </div>
          </div>
        </DashboardCard>


      </div>

      <div className="admin-two-col-grid" style={{ marginBottom: 24 }}>
        <DashboardCard title="Today's Arrivals" action="View All" onAction={() => setActiveTab('bookings')}>
          <div className="admin-table-responsive">
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ color: '#6B7280', borderBottom: '1px solid #F3F4F6' }}>
                  <th style={{ textAlign: 'left', padding: '12px 0', fontWeight: 500 }}>Guest</th>
                  <th style={{ textAlign: 'left', padding: '12px 0', fontWeight: 500 }}>Hotel</th>
                  <th style={{ textAlign: 'left', padding: '12px 0', fontWeight: 500 }}>Rooms</th>
                </tr>
              </thead>
              <tbody>
                {arrivalsList.map((a, i) => (
                  <tr key={i} style={{ borderBottom: i === arrivalsList.length -1 ? 'none' : '1px solid #F3F4F6' }}>
                    <td style={{ padding: '16px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 500, color: '#111827' }}>{a.name}</span>
                    </td>
                    <td style={{ padding: '16px 0', color: '#4B5563' }}>{a.hotel}</td>
                    <td style={{ padding: '16px 0', color: '#111827', fontWeight: 500 }}>{a.rooms}</td>
                  </tr>
                ))}
                {arrivalsList.length === 0 && <tr><td colSpan="3" style={{padding: 20, textAlign: 'center', color: '#6B7280'}}>No arrivals today.</td></tr>}
              </tbody>
            </table>
          </div>
        </DashboardCard>

        <DashboardCard title="Upcoming Departures" action="View All" onAction={() => setActiveTab('bookings')}>
          <div className="admin-table-responsive">
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ color: '#6B7280', borderBottom: '1px solid #F3F4F6' }}>
                  <th style={{ textAlign: 'left', padding: '12px 0', fontWeight: 500 }}>Guest</th>
                  <th style={{ textAlign: 'left', padding: '12px 0', fontWeight: 500 }}>Hotel</th>
                </tr>
              </thead>
              <tbody>
                {departuresList.map((d, i) => (
                  <tr key={i} style={{ borderBottom: i === departuresList.length -1 ? 'none' : '1px solid #F3F4F6' }}>
                    <td style={{ padding: '16px 0', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontWeight: 500, color: '#111827' }}>{d.name}</span>
                    </td>
                    <td style={{ padding: '16px 0', color: '#4B5563' }}>{d.hotel}</td>
                  </tr>
                ))}
                {departuresList.length === 0 && <tr><td colSpan="2" style={{padding: 20, textAlign: 'center', color: '#6B7280'}}>No departures today.</td></tr>}
              </tbody>
            </table>
          </div>
        </DashboardCard>
      </div>
    </>
  );
}

function UsersManagementView({ properties = [] }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingUserId, setEditingUserId] = useState(null);
  const [userForm, setUserForm] = useState({
    username: '',
    password: '',
    name: '',
    role: 'staff',
    allowedProperties: [],
    allowedTabs: STAFF_MENU_TABS.map(t => t.id)
  });

  const loadUsers = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/admin/users');
      const data = await res.json();
      if (Array.isArray(data)) {
        setUsers(data);
      }
    } catch (err) {
      console.error("Failed to fetch admin users:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const handleOpenAdd = () => {
    setIsEditing(false);
    setEditingUserId(null);
    setUserForm({
      username: '',
      password: '',
      name: '',
      role: 'staff',
      allowedProperties: [],
      allowedTabs: STAFF_MENU_TABS.map(t => t.id)
    });
    setShowModal(true);
  };

  const handleOpenEdit = (user) => {
    setIsEditing(true);
    setEditingUserId(user.id);
    setUserForm({
      username: user.username,
      password: '',
      name: user.name || '',
      role: user.role || 'staff',
      allowedProperties: Array.isArray(user.allowedProperties) ? user.allowedProperties : [],
      allowedTabs: Array.isArray(user.allowedTabs) && user.allowedTabs.length > 0 ? user.allowedTabs : STAFF_MENU_TABS.map(t => t.id)
    });
    setShowModal(true);
  };

  const togglePropertyPermission = (propId) => {
    setUserForm(prev => {
      const current = prev.allowedProperties || [];
      if (current.includes(propId)) {
        return { ...prev, allowedProperties: current.filter(id => id !== propId) };
      } else {
        return { ...prev, allowedProperties: [...current, propId] };
      }
    });
  };

  const handleSelectAllProperties = () => {
    setUserForm(prev => ({
      ...prev,
      allowedProperties: properties.map(p => p.id)
    }));
  };

  const handleClearAllProperties = () => {
    setUserForm(prev => ({
      ...prev,
      allowedProperties: []
    }));
  };

  const toggleTabPermission = (tabId) => {
    setUserForm(prev => {
      const current = prev.allowedTabs || [];
      if (current.includes(tabId)) {
        return { ...prev, allowedTabs: current.filter(id => id !== tabId) };
      }
      return { ...prev, allowedTabs: [...current, tabId] };
    });
  };

  const handleSelectAllTabs = () => {
    setUserForm(prev => ({ ...prev, allowedTabs: STAFF_MENU_TABS.map(t => t.id) }));
  };

  const handleClearAllTabs = () => {
    setUserForm(prev => ({ ...prev, allowedTabs: [] }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!userForm.username.trim()) {
      return alert("Username is required");
    }

    if (!isEditing && !userForm.password.trim()) {
      return alert("Password is required for new user");
    }

    try {
      if (isEditing) {
        const payload = {
          name: userForm.name.trim(),
          role: userForm.role,
          allowedProperties: userForm.allowedProperties,
          allowedTabs: userForm.allowedTabs
        };
        if (userForm.password.trim()) {
          payload.password = userForm.password.trim();
        }

        const res = await fetch(`/api/admin/users/${editingUserId}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (data.success) {
          alert("User updated successfully!");
          setShowModal(false);
          loadUsers();
        } else {
          alert(data.error || "Failed to update user");
        }
      } else {
        const res = await fetch('/api/admin/users', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: userForm.username.trim(),
            password: userForm.password.trim(),
            name: userForm.name.trim() || userForm.username.trim(),
            role: userForm.role,
            allowedProperties: userForm.allowedProperties,
            allowedTabs: userForm.allowedTabs
          })
        });
        const data = await res.json();
        if (data.success) {
          alert("New dashboard user created successfully!");
          setShowModal(false);
          loadUsers();
        } else {
          alert(data.error || "Failed to create user");
        }
      }
    } catch (err) {
      alert("Error saving user. Please try again.");
    }
  };

  const handleDelete = async (user) => {
    if (user.username === 'admin') {
      return alert("The root administrator account cannot be removed.");
    }
    if (!window.confirm(`Are you sure you want to remove user "${user.username}"?`)) {
      return;
    }

    try {
      const res = await fetch(`/api/admin/users/${user.id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        loadUsers();
      } else {
        alert(data.error || "Failed to delete user");
      }
    } catch (err) {
      alert("Error deleting user");
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 28 }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 700, color: '#111827', margin: '0 0 4px', fontFamily: 'var(--font-serif)' }}>Staff & User Permissions</h1>
          <p style={{ color: '#6B7280', fontSize: '0.95rem', margin: 0 }}>
            Create accounts for staff or hotel managers and restrict their access to specific properties.
          </p>
        </div>

        <button 
          onClick={handleOpenAdd}
          style={{ backgroundColor: '#0A192F', color: 'white', padding: '10px 20px', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: '0.92rem', border: 'none', cursor: 'pointer', boxShadow: '0 4px 12px rgba(10, 25, 47, 0.2)' }}
        >
          <Plus size={18} /> Add New User
        </button>
      </div>

      <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.02)' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
          <thead style={{ backgroundColor: '#F9FAFB' }}>
            <tr>
              <th style={thStyle}>Staff Member / Username</th>
              <th style={thStyle}>Role</th>
              <th style={thStyle}>Assigned Properties</th>
              <th style={{ ...thStyle, textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u, idx) => {
              const isRoot = u.username === 'admin';
              const userPropIds = Array.isArray(u.allowedProperties) ? u.allowedProperties : [];
              const assignedPropNames = isRoot
                ? ['All Properties (Root Access)']
                : userPropIds.length === 0
                  ? ['No properties assigned']
                  : userPropIds.map(id => {
                      const found = properties.find(p => p.id === id || p.name === id);
                      return found ? found.name : id;
                    });

              return (
                <tr key={u.id || idx} style={{ borderBottom: idx === users.length - 1 ? 'none' : '1px solid #E5E7EB' }}>
                  <td style={tdStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      <div style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: isRoot ? '#FEF3C7' : '#EFF6FF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, color: isRoot ? '#B45309' : '#1E40AF' }}>
                        {isRoot ? <ShieldCheck size={20} /> : <UserCheck size={20} />}
                      </div>
                      <div>
                        <div style={{ fontWeight: 600, color: '#111827', fontSize: '0.95rem' }}>{u.name || u.username}</div>
                        <div style={{ fontSize: '0.8rem', color: '#6B7280' }}>@{u.username}</div>
                      </div>
                    </div>
                  </td>
                  <td style={tdStyle}>
                    <span style={{ 
                      padding: '4px 10px', 
                      borderRadius: 20, 
                      fontSize: '0.78rem', 
                      fontWeight: 600, 
                      backgroundColor: isRoot ? '#FEF3C7' : (u.role === 'manager' ? '#ECFDF5' : '#F3F4F6'),
                      color: isRoot ? '#92400E' : (u.role === 'manager' ? '#065F46' : '#374151')
                    }}>
                      {isRoot ? 'Super Admin' : (u.role === 'manager' ? 'Hotel Manager' : 'Staff Member')}
                    </span>
                  </td>
                  <td style={tdStyle}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxWidth: 420 }}>
                      {isRoot ? (
                        <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#059669', backgroundColor: '#ECFDF5', padding: '3px 8px', borderRadius: 6, border: '1px solid #A7F3D0' }}>
                          ✓ Full Access across all hotels
                        </span>
                      ) : userPropIds.length === 0 ? (
                        <span style={{ fontSize: '0.78rem', color: '#DC2626', backgroundColor: '#FEE2E2', padding: '3px 8px', borderRadius: 6, fontWeight: 500 }}>
                          ⚠ No properties assigned (Cannot view data)
                        </span>
                      ) : (
                        assignedPropNames.map((name, i) => (
                          <span key={i} style={{ fontSize: '0.78rem', color: '#1E40AF', backgroundColor: '#EFF6FF', border: '1px solid #BFDBFE', padding: '3px 8px', borderRadius: 6, fontWeight: 500 }}>
                            🏨 {name}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button 
                      onClick={() => handleOpenEdit(u)}
                      title="Edit user details and property permissions"
                      style={{ color: '#2563EB', backgroundColor: '#EFF6FF', border: '1px solid #BFDBFE', padding: '6px 12px', borderRadius: 6, cursor: 'pointer', marginRight: 8, fontSize: '0.8rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      <Edit2 size={13} /> Edit Access
                    </button>
                    {!isRoot && (
                      <button 
                        onClick={() => handleDelete(u)}
                        title="Delete user"
                        style={{ color: '#EF4444', backgroundColor: '#FEE2E2', border: '1px solid #FECACA', padding: '6px 10px', borderRadius: 6, cursor: 'pointer', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center' }}
                      >
                        <Trash2 size={13} />
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Add / Edit User Modal */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(17, 24, 39, 0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ backgroundColor: 'white', width: '100%', maxWidth: 540, borderRadius: 16, overflow: 'hidden', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)' }}>
            
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#F9FAFB' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 700, margin: 0, color: '#111827' }}>
                  {isEditing ? `Edit Permissions: @${userForm.username}` : 'Add New Dashboard User'}
                </h3>
                <p style={{ margin: '2px 0 0', fontSize: '0.8rem', color: '#6B7280' }}>
                  Configure credentials and property visibility.
                </p>
              </div>
              <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6B7280' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} style={{ padding: 24, maxHeight: '80vh', overflowY: 'auto' }}>
              
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                    Full Name
                  </label>
                  <input 
                    type="text" 
                    value={userForm.name} 
                    onChange={e => setUserForm({ ...userForm, name: e.target.value })}
                    placeholder="e.g. Rahul Sharma"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.9rem', boxSizing: 'border-box' }}
                    required 
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                    Role
                  </label>
                  <select 
                    value={userForm.role}
                    onChange={e => setUserForm({ ...userForm, role: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.9rem', boxSizing: 'border-box' }}
                  >
                    <option value="staff">Staff Member</option>
                    <option value="manager">Hotel Manager</option>
                    <option value="superadmin">Super Admin (All Access)</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 24 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                    Username {isEditing && '(Fixed)'}
                  </label>
                  <input 
                    type="text" 
                    disabled={isEditing}
                    value={userForm.username} 
                    onChange={e => setUserForm({ ...userForm, username: e.target.value })}
                    placeholder="e.g. rahul_viceroy"
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.9rem', boxSizing: 'border-box', backgroundColor: isEditing ? '#F3F4F6' : 'white' }}
                    required 
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                    {isEditing ? 'New Password (Leave blank to keep)' : 'Password'}
                  </label>
                  <input 
                    type="password" 
                    value={userForm.password} 
                    onChange={e => setUserForm({ ...userForm, password: e.target.value })}
                    placeholder={isEditing ? '••••••••' : 'Enter password'}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.9rem', boxSizing: 'border-box' }}
                    required={!isEditing}
                  />
                </div>
              </div>

              {/* Property Permission Assignment */}
              <div style={{ backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12, padding: 18, marginBottom: 24 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#111827' }}>
                      Allowed Property Access
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#6B7280' }}>
                      Select which properties this user can view and manage on their dashboard.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button 
                      type="button" 
                      onClick={handleSelectAllProperties}
                      style={{ fontSize: '0.75rem', color: '#2563EB', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}
                    >
                      Select All
                    </button>
                    <span style={{ color: '#CBD5E1' }}>|</span>
                    <button 
                      type="button" 
                      onClick={handleClearAllProperties}
                      style={{ fontSize: '0.75rem', color: '#6B7280', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {userForm.role === 'superadmin' ? (
                  <div style={{ padding: '12px', borderRadius: 8, backgroundColor: '#ECFDF5', border: '1px solid #A7F3D0', fontSize: '0.82rem', color: '#065F46', fontWeight: 500 }}>
                    Super Admins automatically have unrestricted access to all current and future properties.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {properties.map(p => {
                      const isChecked = (userForm.allowedProperties || []).includes(p.id);
                      return (
                        <label 
                          key={p.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '10px 14px',
                            borderRadius: 8,
                            backgroundColor: isChecked ? '#EFF6FF' : 'white',
                            border: isChecked ? '1.5px solid #3B82F6' : '1px solid #E2E8F0',
                            cursor: 'pointer',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <input 
                              type="checkbox" 
                              checked={isChecked}
                              onChange={() => togglePropertyPermission(p.id)}
                              style={{ width: 17, height: 17, accentColor: '#1E40AF', cursor: 'pointer' }}
                            />
                            <div>
                              <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#111827' }}>{p.name}</div>
                              <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>{p.location}</div>
                            </div>
                          </div>
                          {isChecked && (
                            <span style={{ fontSize: '0.75rem', color: '#2563EB', fontWeight: 700 }}>
                              Granted
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Visible Menu Options / Tabs */}
              <div style={{ marginBottom: 24, paddingTop: 18, borderTop: '1px solid #E5E7EB' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <div>
                    <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#111827' }}>
                      Visible Menu Options
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#6B7280' }}>
                      Select which sidebar tabs this staff member can see and access.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button
                      type="button"
                      onClick={handleSelectAllTabs}
                      style={{ fontSize: '0.75rem', color: '#2563EB', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}
                    >
                      Select All
                    </button>
                    <span style={{ color: '#CBD5E1' }}>|</span>
                    <button
                      type="button"
                      onClick={handleClearAllTabs}
                      style={{ fontSize: '0.75rem', color: '#6B7280', background: 'none', border: 'none', cursor: 'pointer', fontWeight: 600 }}
                    >
                      Clear
                    </button>
                  </div>
                </div>

                {userForm.role === 'superadmin' ? (
                  <div style={{ padding: '12px', borderRadius: 8, backgroundColor: '#ECFDF5', border: '1px solid #A7F3D0', fontSize: '0.82rem', color: '#065F46', fontWeight: 500 }}>
                    Super Admins always have access to all menu tabs including Staff &amp; Permissions.
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 8 }}>
                    {STAFF_MENU_TABS.map(tab => {
                      const isChecked = (userForm.allowedTabs || []).includes(tab.id);
                      return (
                        <label
                          key={tab.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            padding: '9px 12px',
                            borderRadius: 8,
                            backgroundColor: isChecked ? '#EFF6FF' : 'white',
                            border: isChecked ? '1.5px solid #3B82F6' : '1px solid #E2E8F0',
                            cursor: 'pointer',
                            fontSize: '0.85rem',
                            fontWeight: 600,
                            color: isChecked ? '#1E40AF' : '#374151'
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleTabPermission(tab.id)}
                            style={{ width: 16, height: 16, accentColor: '#1E40AF', cursor: 'pointer' }}
                          />
                          <span>{tab.label}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
                <button 
                  type="button" 
                  onClick={() => setShowModal(false)}
                  style={{ padding: '10px 18px', borderRadius: 8, border: '1px solid #D1D5DB', backgroundColor: 'white', color: '#4B5563', fontWeight: 500, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  style={{ padding: '10px 22px', borderRadius: 8, border: 'none', backgroundColor: '#0A192F', color: 'white', fontWeight: 600, cursor: 'pointer' }}
                >
                  {isEditing ? 'Save Changes' : 'Create User'}
                </button>
              </div>

            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function GuestsView() {
  const [guests, setGuests] = React.useState([]);

  React.useEffect(() => {
    const fetchGuests = async () => {
      try {
        const res = await fetch('/api/guests');
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          setGuests(data);
          return;
        }
      } catch (err) {
        console.error("Failed to fetch guests from API:", err);
      }
      const saved = localStorage.getItem('registeredUsers');
      if (saved) {
        setGuests(JSON.parse(saved));
      }
    };
    fetchGuests();
  }, []);

  const handleDeleteGuest = async (guest) => {
    if (!window.confirm(`Are you sure you want to delete guest account "${guest.name}" (${guest.email})?`)) {
      return;
    }

    try {
      if (guest.id) {
        await fetch(`/api/guests/${guest.id}`, { method: 'DELETE' });
      }
      // Also update local storage if fallback was used
      const saved = localStorage.getItem('registeredUsers');
      if (saved) {
        const parsed = JSON.parse(saved);
        const filtered = parsed.filter(u => u.email !== guest.email && u.id !== guest.id);
        localStorage.setItem('registeredUsers', JSON.stringify(filtered));
      }
      setGuests(prev => prev.filter(g => g.email !== guest.email && (!guest.id || g.id !== guest.id)));
    } catch (err) {
      console.error("Failed to delete guest:", err);
      alert("Failed to delete guest account.");
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h2 style={{ fontSize: '1.5rem', fontWeight: 700, color: '#111827', margin: 0 }}>Registered Guests</h2>
        <div style={{ padding: '8px 16px', backgroundColor: '#EFF6FF', color: '#3B82F6', borderRadius: 8, fontWeight: 600, fontSize: '0.9rem' }}>
          Total: {guests.length}
        </div>
      </div>

      <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', overflow: 'hidden' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.9rem' }}>
          <thead>
            <tr style={{ backgroundColor: '#F9FAFB', borderBottom: '1px solid #E5E7EB', color: '#4B5563' }}>
              <th style={{ textAlign: 'left', padding: '16px 24px', fontWeight: 600 }}>Name</th>
              <th style={{ textAlign: 'left', padding: '16px 24px', fontWeight: 600 }}>Email Address</th>
              <th style={{ textAlign: 'left', padding: '16px 24px', fontWeight: 600 }}>Phone Number</th>
              <th style={{ textAlign: 'left', padding: '16px 24px', fontWeight: 600 }}>Status</th>
              <th style={{ textAlign: 'right', padding: '16px 24px', fontWeight: 600 }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {guests.map((g, i) => (
              <tr key={g.id || i} style={{ borderBottom: i === guests.length - 1 ? 'none' : '1px solid #E5E7EB' }}>
                <td style={{ padding: '16px 24px', display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ width: 36, height: 36, borderRadius: '50%', backgroundColor: '#EFF6FF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 600, color: '#3B82F6' }}>
                    {g.name?.charAt(0) || 'G'}
                  </div>
                  <span style={{ fontWeight: 500, color: '#111827' }}>{g.name}</span>
                </td>
                <td style={{ padding: '16px 24px', color: '#4B5563' }}>{g.email}</td>
                <td style={{ padding: '16px 24px', color: '#4B5563' }}>{g.phone || 'N/A'}</td>
                <td style={{ padding: '16px 24px' }}>
                  <span style={{ padding: '6px 12px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 600, color: '#10B981', backgroundColor: '#ECFDF5' }}>
                    Active
                  </span>
                </td>
                <td style={{ padding: '16px 24px', textAlign: 'right' }}>
                  <button 
                    onClick={() => handleDeleteGuest(g)}
                    title="Delete guest account"
                    style={{ 
                      color: '#EF4444', 
                      background: 'none', 
                      border: 'none', 
                      padding: 8, 
                      cursor: 'pointer',
                      borderRadius: 6,
                      transition: 'background 0.2s',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                    onMouseEnter={e => e.currentTarget.style.backgroundColor = '#FEE2E2'}
                    onMouseLeave={e => e.currentTarget.style.backgroundColor = 'transparent'}
                  >
                    <Trash2 size={16} />
                  </button>
                </td>
              </tr>
            ))}
            {guests.length === 0 && (
              <tr>
                <td colSpan="5" style={{ padding: '40px 24px', textAlign: 'center', color: '#6B7280' }}>
                  No guests have registered yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PropertiesView({ properties, bookings = [], addProperty, removeProperty, updateProperty, rooms }) {
  const [showModal, setShowModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [formData, setFormData] = useState({
    id: '', name: '', location: '', image: '', pricePerNight: 0,
    propertyType: 'hotel', capacity: 0,
    amenities: [{ name: 'Free WiFi', icon: 'Wifi' }]
  });
  const [customAmenity, setCustomAmenity] = useState('');
  const [customAmenitiesList, setCustomAmenitiesList] = useState([]);

  const availableAmenities = [
    { name: 'Free WiFi', icon: 'Wifi' },
    { name: 'Restaurant', icon: 'Coffee' },
    { name: 'Swimming Pool', icon: 'Waves' },
    { name: 'Parking', icon: 'Car' },
    { name: 'Central AC', icon: 'Wind' },
    { name: 'Banquet Stage & Lighting', icon: 'Sparkles' },
    { name: 'In-House Catering', icon: 'Coffee' },
    { name: 'Audio & Mic System', icon: 'Headset' },
    { name: 'Bridal Dressing Room', icon: 'BedDouble' },
    { name: 'Central Location', icon: 'MapPin' }
  ];

  const allAvailableAmenities = [
    ...availableAmenities,
    ...customAmenitiesList,
    ...formData.amenities.filter(a => 
      !availableAmenities.some(av => av.name === a.name) && 
      !customAmenitiesList.some(ca => ca.name === a.name)
    )
  ];

  const toggleAmenity = (amenity) => {
    setFormData(prev => {
      const exists = prev.amenities.some(a => a.name === amenity.name);
      if (exists) {
        return { ...prev, amenities: prev.amenities.filter(a => a.name !== amenity.name) };
      } else {
        return { ...prev, amenities: [...prev.amenities, amenity] };
      }
    });
  };

  const handleAddCustomAmenity = () => {
    if (customAmenity.trim()) {
      const newAmenity = { name: customAmenity.trim(), icon: 'Star' };
      
      setCustomAmenitiesList(prev => {
        if (!prev.some(a => a.name === newAmenity.name) && !availableAmenities.some(a => a.name === newAmenity.name)) {
          return [...prev, newAmenity];
        }
        return prev;
      });

      setFormData(prev => {
        if (!prev.amenities.some(a => a.name === newAmenity.name)) {
          return { ...prev, amenities: [...prev.amenities, newAmenity] };
        }
        return prev;
      });
      setCustomAmenity('');
    }
  };

  const removeCustomAmenity = (amenity) => {
    setCustomAmenitiesList(prev => prev.filter(a => a.name !== amenity.name));
    setFormData(prev => ({
      ...prev,
      amenities: prev.amenities.filter(a => a.name !== amenity.name)
    }));
  };

  const handleImageUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsUploading(true);
    const data = new FormData();
    data.append('image', file);

    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        body: data,
      });
      const result = await res.json();
      if (result.success) {
        setFormData(prev => ({ ...prev, image: `${result.url}` }));
      }
    } catch (err) {
      console.error("Upload failed", err);
      alert("Failed to upload image.");
    } finally {
      setIsUploading(false);
    }
  };

  const handleOpenAdd = () => {
    setIsEditing(false);
    setFormData({ 
      id: '', name: '', location: '', image: '', pricePerNight: 5000, 
      propertyType: 'hotel', capacity: 0,
      status: 'active',
      amenities: [{ name: 'Free WiFi', icon: 'Wifi' }] 
    });
    setShowModal(true);
  };

  const handleOpenEdit = (p) => {
    setIsEditing(true);
    setFormData({
      ...p,
      propertyType: p.propertyType || 'hotel',
      capacity: p.capacity || 0,
      status: p.status || 'active'
    });
    setShowModal(true);
  };

  const [isSaving, setIsSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.location) return;
    
    setIsSaving(true);
    try {
      if (isEditing) {
        await updateProperty(formData.id, formData);
      } else {
        await addProperty({ ...formData, roomsAvailable: 0 }); // Legacy fallback
      }
      setShowModal(false);
    } catch (err) {
      alert("Failed to save property changes: " + err.message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32 }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 600, color: '#111827', marginBottom: 4 }}>Properties Management</h1>
          <p style={{ color: '#6B7280', fontSize: '0.95rem' }}>Manage your hotel portfolio and details.</p>
        </div>
        <button 
          onClick={handleOpenAdd}
          style={{ backgroundColor: 'var(--primary)', color: 'white', padding: '10px 20px', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500, fontSize: '0.95rem', border: 'none', cursor: 'pointer' }}
        >
          <Plus size={18} /> Add Property
        </button>
      </div>

      <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', overflow: 'hidden' }}>
        <div className="admin-table-responsive">
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead style={{ backgroundColor: '#F9FAFB' }}>
            <tr>
              <th style={thStyle}>Property Details</th>
              <th style={thStyle}>Location</th>
              <th style={thStyle}>Status</th>
              <th style={thStyle}>Room Types</th>
              <th style={thStyle}>Total Inventory</th>
              <th style={{ ...thStyle, textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {properties.map((p, idx) => {
              const propRooms = rooms.filter(r => r.propertyId === p.id);
              const totalInventory = propRooms.reduce((sum, r) => sum + r.totalUnits, 0);
              const pStatus = p.status || 'active';

              return (
                <tr key={p.id} style={{ borderBottom: idx === properties.length - 1 ? 'none' : '1px solid #E5E7EB' }}>
                  <td style={tdStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                      <img src={p.image} alt={p.name} style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover' }} />
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontWeight: 600, color: '#111827', fontSize: '0.95rem' }}>{p.name}</span>
                          <span style={{
                            padding: '2px 8px',
                            borderRadius: 12,
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            backgroundColor: p.propertyType === 'banquet' ? '#FEF3C7' : '#EFF6FF',
                            color: p.propertyType === 'banquet' ? '#92400E' : '#1E40AF'
                          }}>
                            {p.propertyType === 'banquet' ? '🏛️ Banquet' : '🏨 Hotel'}
                          </span>
                        </div>
                        <div style={{ color: '#6B7280', fontSize: '0.8rem', marginTop: 2 }}>
                          ID: #{p.id.substring(0, 6).toUpperCase()}
                          {p.propertyType === 'banquet' && p.capacity > 0 && ` • Capacity: ${p.capacity} Guests`}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td style={{ ...tdStyle, color: '#4B5563' }}>{p.location}</td>
                  <td style={tdStyle}>
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '4px 10px',
                      borderRadius: 20,
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      backgroundColor: pStatus === 'active' ? '#ECFDF5' : (pStatus === 'coming_soon' ? '#FEF3C7' : '#F1F5F9'),
                      color: pStatus === 'active' ? '#065F46' : (pStatus === 'coming_soon' ? '#92400E' : '#475569'),
                      border: pStatus === 'active' ? '1px solid #A7F3D0' : (pStatus === 'coming_soon' ? '1px solid #FDE68A' : '1px solid #CBD5E1')
                    }}>
                      {pStatus === 'active' && '● Live & Bookable'}
                      {pStatus === 'coming_soon' && '⏳ Coming Soon'}
                      {pStatus === 'disabled' && '🔒 Disabled / Hidden'}
                    </span>
                  </td>
                  <td style={{ ...tdStyle, color: '#4B5563' }}>
                    {p.propertyType === 'banquet' ? 'Event Hall Space' : `${propRooms.length} Types`}
                  </td>
                  <td style={{ ...tdStyle, color: '#111827', fontWeight: 600 }}>
                    {p.propertyType === 'banquet' ? (p.capacity > 0 ? `${p.capacity} Guests` : 'Event Space') : `${totalInventory} Rooms`}
                  </td>
                  <td style={{ ...tdStyle, textAlign: 'right' }}>
                    <button 
                      onClick={() => exportCorporateHotelExcel({ bookings, properties, rooms, filterHotel: p.id, filterDate: 'all' })}
                      title={`Export Excel report for ${p.name}`}
                      style={{ 
                        color: '#059669', 
                        backgroundColor: '#ECFDF5', 
                        border: '1px solid #A7F3D0', 
                        padding: '6px 12px', 
                        borderRadius: 6, 
                        cursor: 'pointer', 
                        marginRight: 8,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        fontSize: '0.8rem',
                        fontWeight: 600
                      }}
                      onMouseEnter={e => e.currentTarget.style.backgroundColor = '#D1FAE5'}
                      onMouseLeave={e => e.currentTarget.style.backgroundColor = '#ECFDF5'}
                    >
                      <FileSpreadsheet size={15} /> Export Report
                    </button>
                    <button onClick={() => handleOpenEdit(p)} title="Edit property" style={{ color: '#3B82F6', background: 'none', border: 'none', padding: 8, cursor: 'pointer' }}><Edit2 size={16} /></button>
                    <button 
                      onClick={() => { if (window.confirm('Delete this property?')) removeProperty(p.id); }}
                      title="Delete property"
                      style={{ color: '#EF4444', background: 'none', border: 'none', padding: 8, cursor: 'pointer' }}
                    >
                      <Trash2 size={16} />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        </div>
      </div>

      {showModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(17, 24, 39, 0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ backgroundColor: 'white', width: '100%', maxWidth: 560, borderRadius: 16, overflow: 'hidden' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 600 }}>{isEditing ? 'Edit Property' : 'Add New Property'}</h2>
              <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <form onSubmit={handleSubmit} style={{ padding: 24 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 16, marginBottom: 20 }}>
                <div>
                  <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Property Category</label>
                  <select 
                    value={formData.propertyType || 'hotel'} 
                    onChange={e => setFormData({ ...formData, propertyType: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', backgroundColor: 'white', fontWeight: 500 }}
                  >
                    <option value="hotel">🏨 Hotel / Stay</option>
                    <option value="banquet">🏛️ Banquet / Event Hall</option>
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Availability Status</label>
                  <select 
                    value={formData.status || 'active'} 
                    onChange={e => setFormData({ ...formData, status: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', backgroundColor: 'white', fontWeight: 500 }}
                  >
                    <option value="active">🟢 Active (Open for Booking)</option>
                    <option value="coming_soon">⏳ Coming Soon (Preview Only)</option>
                    <option value="disabled">🔒 Disabled / Hidden</option>
                  </select>
                </div>
                {formData.propertyType === 'banquet' && (
                  <div>
                    <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Max Capacity</label>
                    <input 
                      type="number" 
                      placeholder="e.g. 350"
                      value={formData.capacity || ''} 
                      onChange={e => setFormData({ ...formData, capacity: parseInt(e.target.value) || 0 })}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }}
                    />
                  </div>
                )}
              </div>

              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Property / Hall Name</label>
                <input type="text" value={formData.name} onChange={e => setFormData({...formData, name: e.target.value})} style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} required />
              </div>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Location</label>
                <input type="text" value={formData.location} onChange={e => setFormData({...formData, location: e.target.value})} style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} required />
              </div>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Property Image</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  {formData.image && (
                    <img src={formData.image} alt="Preview" style={{ width: 64, height: 64, borderRadius: 8, objectFit: 'cover', border: '1px solid #E5E7EB' }} />
                  )}
                  <div style={{ flex: 1 }}>
                    <input 
                      type="file" 
                      accept="image/*"
                      onChange={handleImageUpload} 
                      style={{ width: '100%', padding: '8px', borderRadius: 8, border: '1px dashed #D1D5DB', backgroundColor: '#F9FAFB', cursor: 'pointer' }} 
                    />
                    {isUploading && <span style={{ fontSize: '0.75rem', color: '#3B82F6', marginTop: 4, display: 'block' }}>Uploading...</span>}
                  </div>
                </div>
              </div>
              <div style={{ marginBottom: 32 }}>
                <label style={{ display: 'block', marginBottom: 12, fontSize: '0.85rem', fontWeight: 500 }}>Amenities</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  {allAvailableAmenities.map(amenity => {
                    const isSelected = formData.amenities.some(a => a.name === amenity.name);
                    const isCustom = !availableAmenities.some(av => av.name === amenity.name);
                    return (
                      <button
                        key={amenity.name}
                        type="button"
                        onClick={() => toggleAmenity(amenity)}
                        style={{
                          padding: '8px 16px',
                          borderRadius: 20,
                          border: `1px solid ${isSelected ? 'var(--primary)' : '#E5E7EB'}`,
                          backgroundColor: isSelected ? '#EFF6FF' : 'white',
                          color: isSelected ? 'var(--primary)' : '#4B5563',
                          fontSize: '0.85rem',
                          fontWeight: 500,
                          cursor: 'pointer',
                          transition: 'all 0.2s',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6
                        }}
                      >
                        {amenity.name}
                        {isCustom && (
                          <span 
                            onClick={(e) => { e.stopPropagation(); removeCustomAmenity(amenity); }}
                            style={{ 
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              width: 18,
                              height: 18,
                              borderRadius: '50%',
                              backgroundColor: isSelected ? 'rgba(16, 38, 65, 0.1)' : '#F3F4F6',
                              color: isSelected ? 'var(--primary)' : '#9CA3AF',
                              fontSize: '12px',
                              lineHeight: 1
                            }}
                          >
                            ×
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                
                <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                  <input
                    type="text"
                    placeholder="Add custom amenity..."
                    value={customAmenity}
                    onChange={(e) => setCustomAmenity(e.target.value)}
                    onKeyDown={(e) => { if(e.key === 'Enter') { e.preventDefault(); handleAddCustomAmenity(); } }}
                    style={{ flex: 1, padding: '8px 14px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.9rem' }}
                  />
                  <button 
                    type="button"
                    onClick={handleAddCustomAmenity}
                    style={{ padding: '8px 16px', backgroundColor: '#F3F4F6', color: '#374151', borderRadius: 8, border: '1px solid #D1D5DB', fontWeight: 500, cursor: 'pointer' }}
                  >
                    Add
                  </button>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
                <button type="button" onClick={() => setShowModal(false)} disabled={isSaving} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid #D1D5DB', background: 'white', cursor: isSaving ? 'not-allowed' : 'pointer' }}>Cancel</button>
                <button type="submit" disabled={isSaving} style={{ padding: '10px 20px', borderRadius: 8, backgroundColor: 'var(--primary)', color: 'white', border: 'none', cursor: isSaving ? 'not-allowed' : 'pointer', opacity: isSaving ? 0.7 : 1 }}>
                  {isSaving ? 'Saving...' : 'Save Property'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

function BookingsView({ bookings = [], properties = [], rooms = [], removeBooking, searchQuery = '', isSuperAdmin = false, resetKey = 0 }) {
  const [copiedBookingId, setCopiedBookingId] = useState(null);
  const [generatingForId, setGeneratingForId] = useState(null);
  const [viewingBooking, setViewingBooking] = useState(null);

  useEffect(() => {
    setViewingBooking(null);
  }, [resetKey]);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [selectedPropertyId, setSelectedPropertyId] = useState('all');
  const [bookingSourceTab, setBookingSourceTab] = useState('all'); // 'all' | 'direct' | 'ota' | 'upcoming' | 'checked_in' | 'cancelled'
  const [channelFilter, setChannelFilter] = useState('all');
  const [channelSort, setChannelSort] = useState('none'); // 'none' | 'asc' | 'desc'
  const [syncingOtas, setSyncingOtas] = useState(false);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState(true);
  const [togglingAutoSync, setTogglingAutoSync] = useState(false);
  const [checkingInId, setCheckingInId] = useState(null);
  const [checkedInMap, setCheckedInMap] = useState({});
  const [reconcilingId, setReconcilingId] = useState(null);
  const [reconciledMap, setReconciledMap] = useState({});
  const [markingNoShowId, setMarkingNoShowId] = useState(null);
  const [noShowMap, setNoShowMap] = useState({});

  useEffect(() => {
    fetch('/api/ota/logs')
      .then(r => r.json())
      .then(data => {
        if (typeof data.autoSyncEnabled === 'boolean') {
          setAutoSyncEnabled(data.autoSyncEnabled);
        }
      })
      .catch(() => {});
  }, []);

  const handleToggleAutoSync = async () => {
    const next = !autoSyncEnabled;
    setTogglingAutoSync(true);
    try {
      const res = await fetch('/api/ota/auto-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next })
      });
      const data = await res.json();
      if (data.success) {
        setAutoSyncEnabled(Boolean(data.autoSyncEnabled));
      } else {
        alert(data.error || 'Could not update auto-sync setting.');
      }
    } catch {
      alert('Error updating auto-sync setting.');
    } finally {
      setTogglingAutoSync(false);
    }
  };

  const isOtaBooking = (b) => {
    const src = String(b?.source || '').trim().toUpperCase();
    return Boolean((src && src !== 'DIRECT' && src !== 'WEBSITE') || b?.ota_booking_id);
  };

  const isCancelledBooking = (b) => String(b?.status || '').toLowerCase().includes('cancel');
  const isCheckedInBooking = (b) => Number(b?.checked_in) === 1 || b?.checked_in === true || Boolean(checkedInMap[b?.id]) || String(b?.status || '').toLowerCase().includes('checked in');
  const isCurrentBooking = (b) => {
    if (isCancelledBooking(b) || isCheckedInBooking(b) || isNoShowBooking(b) || !b?.checkIn) return false;
    try {
      return isSameDay(parseISO(b.checkIn), new Date());
    } catch {
      return false;
    }
  };
  const isUpcomingBooking = (b) => {
    if (isCancelledBooking(b) || isCheckedInBooking(b) || isNoShowBooking(b)) return false;
    if (b?.checkIn) {
      try {
        if (isSameDay(parseISO(b.checkIn), new Date())) return false;
      } catch {}
    }
    return true;
  };
  const isReconciledBooking = (b) => Number(b?.reconciled) === 1 || b?.reconciled === true || Boolean(reconciledMap[b?.id]);
  const isNoShowBooking = (b) => Number(b?.no_show) === 1 || b?.no_show === true || Boolean(noShowMap[b?.id]);

  const handleNoShow = async (booking) => {
    if (!window.confirm(`Mark ${formatOrderNumber(booking)} (${booking.name || 'Guest'}) as No Show?`)) return;
    setMarkingNoShowId(booking.id);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(booking.id)}/no-show`, {
        method: 'POST'
      });
      const data = await res.json();
      if (data.success) {
        setNoShowMap(prev => ({ ...prev, [booking.id]: data.no_show_at || true }));
      } else {
        alert(data.error || 'Failed to mark as No Show.');
      }
    } catch {
      alert('Error marking booking as No Show.');
    } finally {
      setMarkingNoShowId(null);
    }
  };

  const handleReconcile = async (booking) => {
    if (!window.confirm(`Mark booking ${formatOrderNumber(booking)} (${booking.name || 'Guest'}) as Reconciled?`)) return;
    setReconcilingId(booking.id);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(booking.id)}/reconcile`, {
        method: 'POST'
      });
      const data = await res.json();
      if (data.success) {
        setReconciledMap(prev => ({ ...prev, [booking.id]: data.reconciled_at || true }));
      } else {
        alert(data.error || 'Failed to mark as reconciled.');
      }
    } catch {
      alert('Error marking booking as reconciled.');
    } finally {
      setReconcilingId(null);
    }
  };

  const handlePrintVoucher = (booking) => {
    const orderCode = formatOrderNumber(booking);
    const channelLabel = isOtaBooking(booking) ? (booking.source || 'OTA') : 'Direct Booking';
    const isPaidFlag = orderCode.startsWith('#PAID_');
    const selectedProp = properties.find(p => String(p.id) === String(booking.hotelId) || (p.name || '').toLowerCase() === (booking.hotelName || '').toLowerCase());
    const propLocation = selectedProp?.location || 'Bengaluru, Karnataka';
    const selectedRoom = rooms.find(r => r.id === booking.roomId);
    const roomName = selectedRoom ? selectedRoom.name : 'Standard / Deluxe Room';

    const ciStr = safeFormatDate(booking.checkIn, 'dd MMM yyyy');
    const coStr = safeFormatDate(booking.checkOut, 'dd MMM yyyy');
    let nightsCount = 1;
    try {
      if (booking.checkIn && booking.checkOut) {
        const diff = Math.round((parseISO(booking.checkOut) - parseISO(booking.checkIn)) / 86400000);
        nightsCount = Math.max(1, diff);
      }
    } catch {}

    let pricing = null;
    if (booking.pricing_json) {
      try {
        pricing = typeof booking.pricing_json === 'string' ? JSON.parse(booking.pricing_json) : booking.pricing_json;
      } catch {}
    }

    const fmtAmt = (val) => `₹${Number(val || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const printedAt = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

    const pricingRowsHtml = pricing
      ? `
        ${pricing.supplierAmount != null ? `<tr><td>Supplier Amount</td><td class="right">${fmtAmt(pricing.supplierAmount)}</td></tr>` : ''}
        ${pricing.totalTax != null ? `<tr><td>Total Tax (GST)</td><td class="right">${fmtAmt(pricing.totalTax)}</td></tr>` : ''}
        ${pricing.variableTax != null ? `<tr><td>Variable Tax</td><td class="right">${fmtAmt(pricing.variableTax)}</td></tr>` : ''}
        ${pricing.commissionAmount != null ? `<tr><td>Commission Amount</td><td class="right neg">${fmtAmt(pricing.commissionAmount)}</td></tr>` : ''}
        ${pricing.paymentStatus ? `<tr><td>OTA Payment Status</td><td class="right">${pricing.paymentStatus}</td></tr>` : ''}
      `
      : `<tr><td>Room Tariff Subtotal</td><td class="right">${fmtAmt(booking.amount)}</td></tr>`;

    const statusBadges = [
      `<span class="badge ${isPaidFlag ? 'badge-paid' : 'badge-unpaid'}">${isPaidFlag ? 'PAID' : 'UNPAID'}</span>`,
      isCancelledBooking(booking) ? '<span class="badge badge-danger">CANCELLED</span>' : '',
      isCheckedInBooking(booking) ? '<span class="badge badge-info">CHECKED IN</span>' : '',
      isNoShowBooking(booking) ? '<span class="badge badge-danger">NO SHOW</span>' : '',
      isReconciledBooking(booking) ? '<span class="badge badge-purple">RECONCILED</span>' : ''
    ].filter(Boolean).join(' ');

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Voucher ${orderCode} - ${booking.hotelName || 'Hotel Sabharwal'}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
      color: #111827;
      margin: 0;
      padding: 0;
      background: #fff;
    }
    .voucher {
      max-width: 186mm;
      margin: 0 auto;
      border: 1.5px solid #0A192F;
      border-radius: 10px;
      overflow: hidden;
    }
    .header {
      background: #0A192F;
      color: #fff;
      padding: 20px 24px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .brand h1 { margin: 0; font-size: 20px; letter-spacing: 0.5px; }
    .brand p { margin: 3px 0 0; font-size: 11px; color: #93C5FD; letter-spacing: 1.2px; text-transform: uppercase; }
    .doc-title { text-align: right; }
    .doc-title .tag {
      display: inline-block;
      background: #D9B15E;
      color: #0A192F;
      font-weight: 800;
      font-size: 11px;
      letter-spacing: 1px;
      padding: 4px 10px;
      border-radius: 4px;
    }
    .doc-title .ref { margin-top: 6px; font-size: 15px; font-weight: 800; font-family: monospace; }
    .body { padding: 20px 24px; }
    .meta-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      padding-bottom: 14px;
      margin-bottom: 16px;
      border-bottom: 1px solid #E5E7EB;
    }
    .badges { display: flex; gap: 6px; flex-wrap: wrap; }
    .badge {
      display: inline-block;
      font-size: 10px;
      font-weight: 800;
      letter-spacing: 0.5px;
      padding: 3px 8px;
      border-radius: 12px;
      border: 1px solid transparent;
    }
    .badge-paid { background: #DCFCE7; color: #15803D; border-color: #86EFAC; }
    .badge-unpaid { background: #FEF3C7; color: #B45309; border-color: #FCD34D; }
    .badge-info { background: #DBEAFE; color: #1E40AF; border-color: #93C5FD; }
    .badge-danger { background: #FEE2E2; color: #B91C1C; border-color: #FCA5A5; }
    .badge-purple { background: #EDE9FE; color: #6D28D9; border-color: #C4B5FD; }
    .section { margin-bottom: 16px; }
    .section-title {
      font-size: 11px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      color: #0A192F;
      border-bottom: 1.5px solid #E5E7EB;
      padding-bottom: 4px;
      margin-bottom: 10px;
    }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; }
    .box {
      background: #F9FAFB;
      border: 1px solid #E5E7EB;
      border-radius: 8px;
      padding: 10px 12px;
    }
    .label { font-size: 10px; text-transform: uppercase; color: #6B7280; font-weight: 700; letter-spacing: 0.4px; }
    .val { font-size: 13px; font-weight: 700; color: #111827; margin-top: 3px; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    td { padding: 7px 4px; border-bottom: 1px solid #F3F4F6; color: #374151; }
    td.right { text-align: right; font-weight: 600; color: #111827; }
    td.neg { color: #DC2626; }
    tr.total td {
      border-top: 1.5px solid #0A192F;
      border-bottom: none;
      padding-top: 10px;
      font-size: 15px;
      font-weight: 800;
      color: #0A192F;
    }
    .notes {
      background: #FFFBEB;
      border: 1px solid #FDE68A;
      border-radius: 6px;
      padding: 10px 12px;
      font-size: 11.5px;
      color: #92400E;
      line-height: 1.5;
    }
    .signatures {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 32px;
      margin-top: 28px;
      padding-top: 10px;
    }
    .sig-line {
      border-top: 1px dashed #9CA3AF;
      padding-top: 6px;
      text-align: center;
      font-size: 11px;
      color: #4B5563;
      font-weight: 600;
    }
    .footer {
      background: #F9FAFB;
      border-top: 1px solid #E5E7EB;
      padding: 10px 24px;
      display: flex;
      justify-content: space-between;
      font-size: 10px;
      color: #6B7280;
    }
    .payment-stamp {
      display: inline-block;
      transform: rotate(-4deg);
      font-size: 16px;
      font-weight: 900;
      letter-spacing: 1.8px;
      padding: 4px 12px;
      border-radius: 6px;
      text-transform: uppercase;
      border: 3px double currentColor;
      box-shadow: inset 0 0 0 1px currentColor;
      background: #FFFFFF;
      line-height: 1.1;
    }
    .payment-stamp.paid { color: #15803D; }
    .payment-stamp.due { color: #DC2626; }
    .channel-info {
      font-size: 14.5px;
      font-weight: 700;
      color: #111827;
      background: #F3F4F6;
      border: 1px solid #D1D5DB;
      padding: 6px 12px;
      border-radius: 8px;
    }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <div class="voucher">
    <div class="header">
      <div class="brand">
        <h1>${booking.hotelName || 'Hotel Sabharwal Hospitality'}</h1>
        <p>${propLocation} • Sabharwal Group (Estd. 1965)</p>
      </div>
      <div class="doc-title">
        <div class="tag">BOOKING VOUCHER</div>
        <div class="ref">${orderCode}</div>
      </div>
    </div>

    <div class="body">
      <div class="meta-bar">
        <div class="badges" style="align-items:center;">${statusBadges}</div>
        <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;">
          <div class="payment-stamp ${isPaidFlag ? 'paid' : 'due'}">${isPaidFlag ? 'PAID' : 'COLLECT PAYMENT'}</div>
          <div class="channel-info">
            <strong>Channel:</strong> ${channelLabel}
            ${booking.ota_booking_id ? ` &nbsp;|&nbsp; <strong>OTA Ref:</strong> <span style="font-family:monospace;">${booking.ota_booking_id}</span>` : ''}
          </div>
        </div>
      </div>

      <div class="section">
        <div class="section-title">Guest Information</div>
        <div class="grid-3">
          <div class="box"><div class="label">Guest Name</div><div class="val">${booking.name || 'Guest'}</div></div>
          <div class="box"><div class="label">Phone Number</div><div class="val">${booking.phone || 'Not provided'}</div></div>
          <div class="box"><div class="label">Email Address</div><div class="val" style="font-size:11.5px;word-break:break-all;">${booking.email || 'Not provided'}</div></div>
        </div>
      </div>

      <div class="section">
        <div class="section-title">Reservation &amp; Stay Details</div>
        <div class="grid-3" style="margin-bottom:10px;">
          <div class="box"><div class="label">Check-In Date</div><div class="val">${ciStr}</div></div>
          <div class="box"><div class="label">Check-Out Date</div><div class="val">${coStr}</div></div>
          <div class="box"><div class="label">Duration</div><div class="val">${nightsCount} Night${nightsCount > 1 ? 's' : ''}</div></div>
        </div>
        <div class="grid-3">
          <div class="box"><div class="label">Room Type</div><div class="val">${roomName}</div></div>
          <div class="box"><div class="label">Rooms</div><div class="val">${booking.rooms || 1} Room(s)</div></div>
          <div class="box"><div class="label">Occupancy</div><div class="val">${booking.adults || 1} Adult(s)${booking.children ? `, ${booking.children} Child(ren)` : ''}</div></div>
        </div>
      </div>

      <div class="section">
        <div class="section-title">Payment &amp; Pricing Breakdown</div>
        <table>
          <tbody>
            ${pricingRowsHtml}
            <tr><td>Payment Channel</td><td class="right">${booking.paymentMethod || 'Pay at Desk'}</td></tr>
            ${booking.txnId ? `<tr><td>Transaction ID</td><td class="right" style="font-family:monospace;">${booking.txnId}</td></tr>` : ''}
            ${booking.refundStatus ? `<tr><td style="color:#6D28D9;font-weight:700;">Refund (${booking.refundStatus})</td><td class="right" style="color:#6D28D9;">${fmtAmt(booking.refundAmount)}</td></tr>` : ''}
            <tr class="total"><td>Total Amount</td><td class="right">${fmtAmt(booking.amount)}</td></tr>
          </tbody>
        </table>
      </div>

      ${booking.notes ? `
      <div class="section">
        <div class="section-title">Booking Notes / Remarks</div>
        <div class="notes">${String(booking.notes).replace(/</g, '&lt;').replace(/>/g, '&gt;')}</div>
      </div>` : ''}

      <div class="section" style="margin-bottom:0;">
        <div class="section-title">Front Desk Record &amp; Signatures</div>
        <div class="grid-2" style="margin-bottom:10px;">
          <div class="box"><div class="label">ID Proof Type &amp; Number</div><div class="val" style="height:16px;"></div></div>
          <div class="box"><div class="label">Assigned Room No.</div><div class="val" style="height:16px;"></div></div>
        </div>
        <div class="signatures">
          <div class="sig-line">Guest Signature</div>
          <div class="sig-line">Reception / Authorized Signatory</div>
        </div>
      </div>
    </div>

    <div class="footer">
      <span>Booking Date: ${booking.createdAt || '-'}</span>
      <span>Printed: ${printedAt}</span>
      <span>Internal Office Filing Copy</span>
    </div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`;

    const win = window.open('', '_blank', 'width=850,height=1000');
    if (!win) {
      alert('Please allow pop-ups for this site to print the voucher.');
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
  };

  const handleCheckIn = async (booking) => {
    if (!window.confirm(`Mark ${booking.name || 'this guest'} as Checked In?`)) return;
    setCheckingInId(booking.id);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(booking.id)}/check-in`, {
        method: 'POST'
      });
      const data = await res.json();
      if (data.success) {
        setCheckedInMap(prev => ({ ...prev, [booking.id]: data.checked_in_at || true }));
      } else {
        alert(data.error || 'Failed to mark as checked in.');
      }
    } catch {
      alert('Error marking guest as checked in.');
    } finally {
      setCheckingInId(null);
    }
  };

  const handleSyncOtas = async () => {
    setSyncingOtas(true);
    try {
      const res = await fetch('/api/ota/sync', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        alert(`OTA Email Sync Complete!\n\nScanned: ${data.scanned}\nImported: ${data.imported}\nCancelled: ${data.cancelled || 0}\nSkipped: ${data.skipped}\nFailed: ${data.failed}`);
        if (data.imported > 0 || data.cancelled > 0) {
          window.location.reload();
        }
      } else {
        alert(data.message || data.error || 'OTA Sync could not run. Please check OTA_IMAP_USER and OTA_IMAP_PASS env vars.');
      }
    } catch {
      alert('Error connecting to server for OTA sync.');
    } finally {
      setSyncingOtas(false);
    }
  };

  const formatOrderNumber = (bookingOrId) => {
    const isObj = bookingOrId && typeof bookingOrId === 'object';
    const id = isObj ? bookingOrId.id : bookingOrId;
    if (id == null || id === '') return '#UNPAID_HSH_000';
    const raw = String(id).replace(/^#/, '');
    const numPart = /^\d+$/.test(raw) ? raw.padStart(3, '0') : raw.substring(0, 8).toUpperCase();
    const status = String(isObj ? bookingOrId.status || '' : '').toLowerCase();
    const method = String(isObj ? bookingOrId.paymentMethod || '' : '').toLowerCase();
    const isPaid = !(status.includes('unpaid') || status.includes('pay at desk') || status.includes('pending')) &&
      (status.includes('paid') || method.includes('online') || method.includes('icici') || method.includes('gateway') || method.includes('upi') || method.includes('card'));
    const lowerName = String(isObj ? bookingOrId.hotelName || '' : '').trim().toLowerCase();
    let propCode = 'HSH';
    if (lowerName.includes('residency')) propCode = 'HSR';
    else if (lowerName.includes('viceroy')) propCode = 'HSV';
    else if (lowerName.includes('inn')) propCode = 'HSI';
    else {
      const words = lowerName.split(/\s+/).filter(Boolean);
      propCode = words.length === 0 ? 'HSH' : (words.length === 1 ? words[0].slice(0, 3).toUpperCase() : words.map(w => w[0]).join('').slice(0, 4).toUpperCase());
    }
    return `#${isPaid ? 'PAID' : 'UNPAID'}_${propCode}_${numPart}`;
  };

  const safeFormatDate = (dateVal, formatStr = 'dd MMM yyyy') => {
    if (!dateVal) return '-';
    try {
      return format(parseISO(dateVal), formatStr);
    } catch {
      return String(dateVal);
    }
  };

  const handleGenerateBookingLink = async (booking) => {
    setGeneratingForId(booking.id);
    try {
      const res = await fetch('/api/payment-links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: booking.id,
          customerName: booking.name,
          customerEmail: booking.email,
          customerPhone: booking.phone,
          hotelId: booking.hotelId,
          hotelName: booking.hotelName,
          amount: booking.amount,
          purpose: `Room Reservation #${String(booking.id).slice(0, 8)} (${booking.hotelName})`
        })
      });
      const data = await res.json();
      if (data.success && data.paymentUrl) {
        if (navigator.clipboard) {
          navigator.clipboard.writeText(data.paymentUrl);
          setCopiedBookingId(booking.id);
          setTimeout(() => setCopiedBookingId(null), 3000);
        }
      } else {
        alert(data.error || 'Failed to create payment link.');
      }
    } catch (err) {
      alert('Error creating payment link for booking.');
    } finally {
      setGeneratingForId(null);
    }
  };

  const propertyScopedBookings = (bookings || []).filter(b => {
    if (!b) return false;
    if (selectedPropertyId === 'all') return true;
    const matchId = String(b.hotelId) === String(selectedPropertyId) || String(b.propertyId) === String(selectedPropertyId);
    const targetProp = properties.find(p => String(p.id) === String(selectedPropertyId));
    const matchName = targetProp && (b.hotelName || '').toLowerCase().trim() === (targetProp.name || '').toLowerCase().trim();
    return matchId || matchName;
  });

  const getChannelLabel = (b) => (isOtaBooking(b) ? String(b.source || 'OTA') : 'Direct Booking');
  const availableChannels = Array.from(new Set(propertyScopedBookings.map(getChannelLabel))).sort((a, b) => a.localeCompare(b));

  const filteredBookings = propertyScopedBookings.filter(b => {
    if (!b) return false;

    // Channel provider dropdown filter
    if (channelFilter !== 'all' && getChannelLabel(b).toLowerCase() !== channelFilter.toLowerCase()) {
      return false;
    }

    // Source & status tab filter
    if (bookingSourceTab === 'current' && !isCurrentBooking(b)) return false;
    if (bookingSourceTab === 'direct' && isOtaBooking(b)) return false;
    if (bookingSourceTab === 'ota' && !isOtaBooking(b)) return false;
    if (bookingSourceTab === 'upcoming' && !isUpcomingBooking(b)) return false;
    if (bookingSourceTab === 'checked_in' && !isCheckedInBooking(b)) return false;
    if (bookingSourceTab === 'cancelled' && !isCancelledBooking(b)) return false;
    if (bookingSourceTab === 'reconciled' && !isReconciledBooking(b)) return false;
    if (bookingSourceTab === 'no_show' && !isNoShowBooking(b)) return false;

    const q = (searchQuery || '').toLowerCase();
    const nameStr = (b.name || '').toLowerCase();
    const hotelStr = (b.hotelName || '').toLowerCase();
    const idStr = (b.id != null ? String(b.id) : '').toLowerCase();
    const statusStr = (b.status || '').toLowerCase();
    const sourceStr = (b.source || '').toLowerCase();
    const otaRefStr = (b.ota_booking_id || '').toLowerCase();
    return nameStr.includes(q) || 
           hotelStr.includes(q) || 
           idStr.includes(q) || 
           statusStr.includes(q) ||
           sourceStr.includes(q) ||
           otaRefStr.includes(q);
  }).sort((a, b) => {
    if (channelSort === 'asc') return getChannelLabel(a).localeCompare(getChannelLabel(b));
    if (channelSort === 'desc') return getChannelLabel(b).localeCompare(getChannelLabel(a));
    return 0;
  });

  // If viewing a single booking order detail page (Shopify / Havoc CRM style)
  if (viewingBooking) {
    const b = viewingBooking;
    const isPaid = (b.status || '').toLowerCase().includes('paid') || (b.status || '').toLowerCase().includes('confirmed');
    const orderCode = formatOrderNumber(b);
    let checkInFormatted = '-';
    let checkOutFormatted = '-';
    try {
      if (b.checkIn) checkInFormatted = format(parseISO(b.checkIn), 'dd MMM yyyy, hh:mm a');
      if (b.checkOut) checkOutFormatted = format(parseISO(b.checkOut), 'dd MMM yyyy, hh:mm a');
    } catch (e) {}

    const selectedRoom = rooms.find(r => r.id === b.roomId);
    const roomName = selectedRoom ? selectedRoom.name : 'Deluxe Executive Room';

    return (
      <div style={{ maxWidth: 1200, margin: '0 auto', paddingBottom: 60 }}>
        {/* Breadcrumb Navigation */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', color: '#6B7280', marginBottom: 16 }}>
          <button 
            onClick={() => setViewingBooking(null)} 
            style={{ background: 'none', border: 'none', color: '#4B5563', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, padding: 0, fontWeight: 500 }}
          >
            ← Orders
          </button>
          <span>&gt;</span>
          <span style={{ color: '#111827', fontWeight: 600 }}>Order {orderCode}</span>
        </div>

        {/* Top Header Row */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 24 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: '2rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>
                Order {orderCode}
              </h1>
              <span style={{ 
                padding: '4px 12px', 
                borderRadius: 20, 
                fontSize: '0.75rem', 
                fontWeight: 700, 
                letterSpacing: '0.04em',
                backgroundColor: isPaid ? '#ECFDF5' : '#FEF3C7', 
                color: isPaid ? '#059669' : '#D97706',
                border: isPaid ? '1px solid #A7F3D0' : '1px solid #FDE68A'
              }}>
                {isPaid ? 'PAID' : 'PAYMENT PENDING'}
              </span>
              <span style={{ 
                padding: '4px 12px', 
                borderRadius: 20, 
                fontSize: '0.75rem', 
                fontWeight: 700, 
                letterSpacing: '0.04em',
                backgroundColor: '#EFF6FF', 
                color: '#2563EB',
                border: '1px solid #BFDBFE'
              }}>
                {b.status === 'Checked In' ? 'CHECKED IN' : b.status === 'Completed' ? 'COMPLETED' : 'CONFIRMED'}
              </span>
              {isCheckedInBooking(b) && (
                <span style={{ padding: '4px 12px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 700, backgroundColor: '#DCFCE7', color: '#15803D', border: '1px solid #86EFAC' }}>
                  ✓ CHECKED IN
                </span>
              )}
              {isNoShowBooking(b) && (
                <span style={{ padding: '4px 12px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 700, backgroundColor: '#FEE2E2', color: '#B91C1C', border: '1px solid #FCA5A5' }}>
                  NO SHOW
                </span>
              )}
              {isReconciledBooking(b) && (
                <span style={{ padding: '4px 12px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 700, backgroundColor: '#EDE9FE', color: '#6D28D9', border: '1px solid #C4B5FD' }}>
                  ✓ RECONCILED
                </span>
              )}
            </div>
            <div style={{ fontSize: '0.85rem', color: '#6B7280', marginTop: 6 }}>
              Placed on {b.createdAt ? b.createdAt : 'Recent Reservation'}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {!isCancelledBooking(b) && !isCheckedInBooking(b) && !isNoShowBooking(b) && (
              <button
                type="button"
                onClick={() => handleCheckIn(b)}
                disabled={checkingInId === b.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: '#15803D',
                  color: 'white',
                  padding: '10px 16px',
                  borderRadius: 10,
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  border: 'none',
                  cursor: checkingInId === b.id ? 'not-allowed' : 'pointer'
                }}
              >
                <Check size={16} /> {checkingInId === b.id ? 'Saving...' : 'Check In'}
              </button>
            )}
            {!isCancelledBooking(b) && !isCheckedInBooking(b) && !isNoShowBooking(b) && (
              <button
                type="button"
                onClick={() => handleNoShow(b)}
                disabled={markingNoShowId === b.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: '#FEF2F2',
                  color: '#DC2626',
                  padding: '10px 16px',
                  borderRadius: 10,
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  border: '1px solid #FECACA',
                  cursor: markingNoShowId === b.id ? 'not-allowed' : 'pointer'
                }}
              >
                <AlertTriangle size={16} /> {markingNoShowId === b.id ? 'Saving...' : 'No Show'}
              </button>
            )}
            {isSuperAdmin && !isReconciledBooking(b) && (
              <button
                type="button"
                onClick={() => handleReconcile(b)}
                disabled={reconcilingId === b.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  backgroundColor: '#EDE9FE',
                  color: '#6D28D9',
                  padding: '10px 16px',
                  borderRadius: 10,
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  border: '1px solid #C4B5FD',
                  cursor: reconcilingId === b.id ? 'not-allowed' : 'pointer'
                }}
              >
                <CheckCircle size={16} /> {reconcilingId === b.id ? 'Saving...' : 'Reconciled'}
              </button>
            )}
            {(!b.paymentMethod || b.paymentMethod.toLowerCase().includes('desk') || (b.status && b.status.includes('Pay at Desk'))) && (
              <button
                onClick={() => handleGenerateBookingLink(b)}
                disabled={generatingForId === b.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: '#2563EB',
                  color: 'white',
                  padding: '10px 18px',
                  borderRadius: 10,
                  fontWeight: 600,
                  fontSize: '0.9rem',
                  border: 'none',
                  cursor: generatingForId === b.id ? 'not-allowed' : 'pointer',
                  boxShadow: '0 2px 8px rgba(37, 99, 235, 0.25)'
                }}
              >
                <Link2 size={16} /> {copiedBookingId === b.id ? 'Link Copied!' : generatingForId === b.id ? 'Generating...' : 'Collect Payment'}
              </button>
            )}
            <button
              type="button"
              onClick={() => handlePrintVoucher(b)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                backgroundColor: '#0A192F',
                color: 'white',
                padding: '10px 16px',
                borderRadius: 10,
                fontWeight: 600,
                fontSize: '0.9rem',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              <Download size={16} /> Print Voucher
            </button>
            <button
              onClick={() => setViewingBooking(null)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                backgroundColor: '#F3F4F6',
                color: '#374151',
                padding: '10px 16px',
                borderRadius: 10,
                fontWeight: 600,
                fontSize: '0.9rem',
                border: '1px solid #D1D5DB',
                cursor: 'pointer'
              }}
            >
              Back to List
            </button>
          </div>
        </div>

        {/* Highlight Banner / Note */}
        <div style={{ 
          backgroundColor: '#FFFBEB', 
          border: '1px solid #FCD34D', 
          borderRadius: 14, 
          padding: '16px 20px', 
          marginBottom: 24, 
          display: 'flex', 
          justifyContent: 'space-between', 
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, color: '#92400E', fontSize: '0.88rem', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
              <span>⭐</span> RESERVATION SUMMARY & STAY DETAILS
            </div>
            <div style={{ fontSize: '0.86rem', color: '#B45309', marginTop: 4 }}>
              Guest scheduled for check-in at <strong>{b.hotelName}</strong>. Check-in: {checkInFormatted} • Check-out: {checkOutFormatted}
            </div>
          </div>
          <span style={{ 
            backgroundColor: '#78350F', 
            color: '#FEF3C7', 
            padding: '5px 12px', 
            borderRadius: 8, 
            fontSize: '0.78rem', 
            fontWeight: 700, 
            letterSpacing: '0.04em' 
          }}>
            {b.hotelName}
          </span>
        </div>

        {/* 2-Column Main Layout: Left Side (Items & Payment Info), Right Side (Customer & Tags) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(300px, 1fr)', gap: 24, alignItems: 'start' }}>
          
          {/* Left Column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            
            {/* Reserved Items Card */}
            <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', padding: 24, boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#111827' }}>
                  Items ({b.rooms || 1})
                </h3>
              </div>

              {/* Item Card Box */}
              <div style={{ border: '1px solid #F3F4F6', borderRadius: 12, padding: 18, backgroundColor: '#FAFAFA' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontWeight: 800, fontSize: '0.95rem', color: '#111827', textTransform: 'uppercase' }}>
                        ROOM RESERVATION
                      </span>
                      <span style={{ 
                        display: 'inline-flex', 
                        alignItems: 'center', 
                        gap: 4, 
                        backgroundColor: '#FCE7F3', 
                        color: '#BE185D', 
                        padding: '3px 10px', 
                        borderRadius: 16, 
                        fontSize: '0.75rem', 
                        fontWeight: 700 
                      }}>
                        <span style={{ width: 6, height: 6, borderRadius: '50%', backgroundColor: '#BE185D' }}></span>
                        {roomName}
                      </span>
                      <span style={{ 
                        backgroundColor: '#EFF6FF', 
                        color: '#1D4ED8', 
                        padding: '3px 10px', 
                        borderRadius: 16, 
                        fontSize: '0.75rem', 
                        fontWeight: 700 
                      }}>
                        {b.rooms || 1} Room(s)
                      </span>
                      <span style={{ 
                        backgroundColor: isPaid ? '#ECFDF5' : '#FEF3C7', 
                        color: isPaid ? '#059669' : '#D97706', 
                        padding: '3px 10px', 
                        borderRadius: 16, 
                        fontSize: '0.75rem', 
                        fontWeight: 700 
                      }}>
                        {isPaid ? 'PAID' : 'PENDING'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginTop: 12, fontSize: '0.82rem', color: '#4B5563' }}>
                      <span style={{ backgroundColor: '#EEF2FF', color: '#4338CA', padding: '3px 8px', borderRadius: 6, fontFamily: 'monospace', fontWeight: 600 }}>
                        Ref: #{String(b.id).slice(0, 8)}
                      </span>
                      <span>Occupancy: {b.adults || 1} Adult(s) {b.children ? `• ${b.children} Child(ren)` : ''}</span>
                    </div>

                    <div style={{ marginTop: 10, fontSize: '0.84rem', color: '#4B5563' }}>
                      <div><strong>Check-In:</strong> {checkInFormatted}</div>
                      <div><strong>Check-Out:</strong> {checkOutFormatted}</div>
                    </div>
                  </div>

                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '1.3rem', fontWeight: 800, color: '#111827' }}>
                      ₹{Number(b.amount || 0).toLocaleString('en-IN')}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: '#6B7280', marginTop: 2 }}>
                      Inclusive of Taxes
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Payment Info Card */}
            <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', padding: 24, boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#111827' }}>
                  Payment Info
                </h3>
                <span style={{ 
                  padding: '4px 10px', 
                  borderRadius: 16, 
                  fontSize: '0.75rem', 
                  fontWeight: 700, 
                  backgroundColor: isPaid ? '#ECFDF5' : '#FEF3C7', 
                  color: isPaid ? '#059669' : '#D97706' 
                }}>
                  {isPaid ? 'PAID' : 'UNPAID'}
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.9rem' }}>
                {(() => {
                  let pricing = null;
                  if (b.pricing_json) {
                    try {
                      pricing = typeof b.pricing_json === 'string' ? JSON.parse(b.pricing_json) : b.pricing_json;
                    } catch {
                      pricing = null;
                    }
                  }
                  if (!pricing) {
                    return (
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6B7280' }}>
                        <span>Tariff Subtotal</span>
                        <span style={{ fontWeight: 600, color: '#111827' }}>₹{Number(b.amount || 0).toLocaleString('en-IN')}</span>
                      </div>
                    );
                  }
                  return (
                    <>
                      {pricing.supplierAmount != null && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6B7280' }}>
                          <span>Supplier Amount</span>
                          <span style={{ fontWeight: 600, color: '#111827' }}>₹{Number(pricing.supplierAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                      )}
                      {pricing.totalTax != null && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6B7280' }}>
                          <span>Total Tax (GST)</span>
                          <span style={{ fontWeight: 600, color: '#111827' }}>₹{Number(pricing.totalTax).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                      )}
                      {pricing.variableTax != null && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6B7280' }}>
                          <span>Variable Tax</span>
                          <span style={{ fontWeight: 600, color: '#111827' }}>₹{Number(pricing.variableTax).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                      )}
                      {pricing.commissionAmount != null && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6B7280' }}>
                          <span>Commission Amount</span>
                          <span style={{ fontWeight: 600, color: '#DC2626' }}>₹{Number(pricing.commissionAmount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                        </div>
                      )}
                      {pricing.paymentStatus && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6B7280' }}>
                          <span>OTA Payment Status</span>
                          <span style={{ fontWeight: 600, color: '#111827' }}>{pricing.paymentStatus}</span>
                        </div>
                      )}
                    </>
                  );
                })()}
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6B7280' }}>
                  <span>Payment Channel</span>
                  <span style={{ fontWeight: 600, color: '#111827' }}>{b.paymentMethod || 'Pay at Desk'}</span>
                </div>
                {b.ota_booking_id && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6B7280' }}>
                    <span>OTA Confirmation #</span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#92400E' }}>{b.ota_booking_id}</span>
                  </div>
                )}
                {b.txnId && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#6B7280' }}>
                    <span>Gateway Transaction ID</span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#1E40AF' }}>{b.txnId}</span>
                  </div>
                )}
                {b.refundStatus && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', color: '#7C3AED' }}>
                    <span>Refund Status</span>
                    <span style={{ fontWeight: 700 }}>{b.refundStatus} (₹{Number(b.refundAmount || 0).toLocaleString('en-IN')})</span>
                  </div>
                )}
                <div style={{ borderTop: '1px solid #E5E7EB', paddingTop: 12, marginTop: 4, display: 'flex', justifyContent: 'space-between', fontSize: '1.05rem', fontWeight: 700, color: '#111827' }}>
                  <span>Total Amount</span>
                  <span style={{ color: '#059669' }}>₹{Number(b.amount || 0).toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

          </div>

          {/* Right Column: Customer Info & Tags */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            
            {/* Customer Info Card */}
            <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', padding: 22, boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#111827' }}>Order info</h4>
              </div>

              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#9CA3AF', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 12 }}>
                CONTACT INFO
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
                <div style={{ 
                  width: 40, 
                  height: 40, 
                  borderRadius: '50%', 
                  backgroundColor: '#FEE2E2', 
                  color: '#DC2626', 
                  fontWeight: 800, 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center',
                  fontSize: '1rem' 
                }}>
                  {(b.name || 'G').charAt(0).toUpperCase()}
                </div>
                <div>
                  <div style={{ fontWeight: 700, color: '#111827', fontSize: '0.98rem' }}>{b.name || 'Guest'}</div>
                  <div style={{ fontSize: '0.78rem', color: '#6B7280' }}>Verified Guest</div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: '0.86rem', color: '#4B5563' }}>
                <div>
                  <span style={{ color: '#9CA3AF' }}>Email: </span>
                  <span style={{ color: '#111827', fontWeight: 500 }}>{b.email || 'Not provided'}</span>
                </div>
                <div>
                  <span style={{ color: '#9CA3AF' }}>Phone: </span>
                  <span style={{ color: '#111827', fontWeight: 500 }}>{b.phone || 'Not provided'}</span>
                </div>
              </div>
            </div>

            {/* Tags Card */}
            <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', padding: 22, boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', fontWeight: 700, color: '#374151', marginBottom: 12 }}>
                <Tag size={15} color="#D97706" /> Tags
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <span style={{ 
                  padding: '6px 12px', 
                  borderRadius: 8, 
                  fontSize: '0.82rem', 
                  fontWeight: 600, 
                  backgroundColor: '#F3F4F6', 
                  color: '#4B5563',
                  border: '1px solid #E5E7EB' 
                }}>
                  {b.paymentMethod || '[Cash / Desk]'}
                </span>
                <span style={{ 
                  padding: '6px 12px', 
                  borderRadius: 8, 
                  fontSize: '0.82rem', 
                  fontWeight: 600, 
                  backgroundColor: '#EFF6FF', 
                  color: '#1E40AF',
                  border: '1px solid #DBEAFE' 
                }}>
                  {b.hotelName}
                </span>
              </div>
            </div>

          </div>

        </div>
      </div>
    );
  }

  const selectedPropertyObj = properties.find(p => String(p.id) === String(selectedPropertyId));

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 600, color: '#111827', marginBottom: 4 }}>
            {selectedPropertyId === 'all' ? 'All Bookings' : `${selectedPropertyObj?.name || 'Property'} Bookings`}
          </h1>
          <p style={{ color: '#6B7280', fontSize: '0.95rem' }}>
            {selectedPropertyId === 'all' 
              ? 'Select a property card below to filter reservations, or view all properties.' 
              : `Showing reservations specifically for ${selectedPropertyObj?.name}.`}
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleSyncOtas}
            disabled={syncingOtas}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              backgroundColor: '#1E40AF',
              color: 'white',
              padding: '10px 18px',
              borderRadius: 8,
              fontWeight: 600,
              fontSize: '0.9rem',
              border: 'none',
              cursor: syncingOtas ? 'not-allowed' : 'pointer',
              opacity: syncingOtas ? 0.7 : 1
            }}
          >
            <RotateCcw size={16} /> {syncingOtas ? 'Syncing OTAs...' : 'Sync OTAs'}
          </button>
          <button
            onClick={() => exportCorporateHotelExcel({ bookings: filteredBookings, properties, rooms, filterHotel: selectedPropertyId, filterDate: 'all' })}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              backgroundColor: '#059669',
              color: 'white',
              padding: '10px 18px',
              borderRadius: 8,
              fontWeight: 600,
              fontSize: '0.9rem',
              border: 'none',
              cursor: 'pointer'
            }}
          >
            <FileSpreadsheet size={16} /> Export to Excel
          </button>
        </div>
      </div>

      {/* Property Selector Cards */}
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', 
        gap: 16, 
        marginBottom: 28 
      }}>
        {/* "All Properties" Card */}
        {(() => {
          const isSelected = selectedPropertyId === 'all';
          const totalCount = (bookings || []).length;
          const totalRev = (bookings || []).reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
          return (
            <div
              key="all"
              onClick={() => setSelectedPropertyId('all')}
              style={{
                backgroundColor: 'white',
                borderRadius: 14,
                padding: '18px 20px',
                border: isSelected ? '2px solid #2563EB' : '1px solid #E5E7EB',
                boxShadow: isSelected ? '0 4px 14px rgba(37, 99, 235, 0.15)' : '0 1px 3px rgba(0,0,0,0.04)',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              {isSelected && (
                <div style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: 4,
                  backgroundColor: '#2563EB'
                }} />
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ 
                  width: 40, 
                  height: 40, 
                  borderRadius: 10, 
                  backgroundColor: isSelected ? '#EFF6FF' : '#F3F4F6',
                  color: isSelected ? '#2563EB' : '#4B5563',
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center' 
                }}>
                  <Building2 size={20} />
                </div>
                <span style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  padding: '3px 8px',
                  borderRadius: 20,
                  backgroundColor: isSelected ? '#DBEAFE' : '#F3F4F6',
                  color: isSelected ? '#1E40AF' : '#4B5563'
                }}>
                  {totalCount} Bookings
                </span>
              </div>
              <div style={{ fontWeight: 700, fontSize: '1.05rem', color: isSelected ? '#1E40AF' : '#111827', marginBottom: 4 }}>
                All Properties
              </div>
              <div style={{ fontSize: '0.82rem', color: '#6B7280', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
                <span>Total Volume:</span>
                <span style={{ fontWeight: 700, color: '#111827' }}>₹{totalRev.toLocaleString('en-IN')}</span>
              </div>
            </div>
          );
        })()}

        {/* Individual Property Cards */}
        {properties.map(p => {
          const isSelected = selectedPropertyId === String(p.id);
          const propBookings = (bookings || []).filter(b => 
            String(b.hotelId) === String(p.id) || 
            String(b.propertyId) === String(p.id) || 
            (b.hotelName && (b.hotelName || '').toLowerCase().trim() === (p.name || '').toLowerCase().trim())
          );
          const propCount = propBookings.length;
          const propRev = propBookings.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);

          return (
            <div
              key={p.id}
              onClick={() => setSelectedPropertyId(String(p.id))}
              style={{
                backgroundColor: 'white',
                borderRadius: 14,
                padding: '18px 20px',
                border: isSelected ? '2px solid #2563EB' : '1px solid #E5E7EB',
                boxShadow: isSelected ? '0 4px 14px rgba(37, 99, 235, 0.15)' : '0 1px 3px rgba(0,0,0,0.04)',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                position: 'relative',
                overflow: 'hidden'
              }}
            >
              {isSelected && (
                <div style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: 4,
                  backgroundColor: '#2563EB'
                }} />
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <div style={{ 
                  width: 40, 
                  height: 40, 
                  borderRadius: 10, 
                  backgroundColor: isSelected ? '#EFF6FF' : '#F9FAFB',
                  color: isSelected ? '#2563EB' : '#6B7280',
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center',
                  border: '1px solid #E5E7EB'
                }}>
                  <Building2 size={20} />
                </div>
                <span style={{
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  padding: '3px 8px',
                  borderRadius: 20,
                  backgroundColor: isSelected ? '#DBEAFE' : '#F3F4F6',
                  color: isSelected ? '#1E40AF' : '#6B7280'
                }}>
                  {propCount} {propCount === 1 ? 'Booking' : 'Bookings'}
                </span>
              </div>
              <div style={{ 
                fontWeight: 700, 
                fontSize: '1.02rem', 
                color: isSelected ? '#1E40AF' : '#111827', 
                marginBottom: 4,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }} title={p.name}>
                {p.name}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#9CA3AF', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 4 }}>
                <MapPin size={12} /> {p.location || 'Sabharwal Hotels'}
              </div>
              <div style={{ fontSize: '0.82rem', color: '#6B7280', display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTop: '1px dashed #F3F4F6' }}>
                <span>Collected:</span>
                <span style={{ fontWeight: 700, color: '#111827' }}>₹{propRev.toLocaleString('en-IN')}</span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Booking Category & Status Filter Tabs */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
        {[
          { id: 'current', label: `Current Bookings (${propertyScopedBookings.filter(isCurrentBooking).length})` },
          { id: 'upcoming', label: `Upcoming (${propertyScopedBookings.filter(isUpcomingBooking).length})` },
          { id: 'all', label: `All Bookings (${propertyScopedBookings.length})` },
          { id: 'cancelled', label: `Cancelled (${propertyScopedBookings.filter(isCancelledBooking).length})` },
          { id: 'direct', label: `Direct (${propertyScopedBookings.filter(b => !isOtaBooking(b)).length})` },
          { id: 'ota', label: `OTA Bookings (${propertyScopedBookings.filter(b => isOtaBooking(b)).length})` },
          { id: 'checked_in', label: `Checked In (${propertyScopedBookings.filter(isCheckedInBooking).length})` },
          { id: 'no_show', label: `No Show (${propertyScopedBookings.filter(isNoShowBooking).length})` },
          { id: 'reconciled', label: `Reconciled (${propertyScopedBookings.filter(isReconciledBooking).length})` }
        ].map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setBookingSourceTab(tab.id)}
            style={{
              padding: '8px 16px',
              borderRadius: 20,
              fontSize: '0.84rem',
              fontWeight: 700,
              border: bookingSourceTab === tab.id ? '1px solid #1E40AF' : '1px solid #D1D5DB',
              backgroundColor: bookingSourceTab === tab.id ? '#EFF6FF' : 'white',
              color: bookingSourceTab === tab.id ? '#1E40AF' : '#4B5563',
              cursor: 'pointer'
            }}
          >
            {tab.label}
          </button>
        ))}

        <select
          value={channelFilter}
          onChange={e => setChannelFilter(e.target.value)}
          aria-label="Filter by channel provider"
          style={{
            marginLeft: 'auto',
            padding: '8px 14px',
            borderRadius: 20,
            fontSize: '0.84rem',
            fontWeight: 600,
            border: channelFilter !== 'all' ? '1.5px solid #1E40AF' : '1px solid #D1D5DB',
            backgroundColor: channelFilter !== 'all' ? '#EFF6FF' : 'white',
            color: channelFilter !== 'all' ? '#1E40AF' : '#374151',
            cursor: 'pointer',
            outline: 'none'
          }}
        >
          <option value="all">All Channels ({propertyScopedBookings.length})</option>
          {availableChannels.map(ch => (
            <option key={ch} value={ch}>
              {ch} ({propertyScopedBookings.filter(b => getChannelLabel(b) === ch).length})
            </option>
          ))}
        </select>
      </div>

      <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', overflow: 'hidden' }}>
        <div className="admin-table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
        <table className="mobile-card-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead style={{ backgroundColor: '#F9FAFB' }}>
            <tr>
              <th style={{ ...thStyle, whiteSpace: 'nowrap' }}>Booking ID</th>
              <th
                style={{ ...thStyle, whiteSpace: 'nowrap', cursor: 'pointer', userSelect: 'none' }}
                title="Click to sort by channel provider"
                onClick={() => setChannelSort(prev => (prev === 'none' ? 'asc' : prev === 'asc' ? 'desc' : 'none'))}
              >
                Channel Name {channelSort === 'asc' ? '▲' : channelSort === 'desc' ? '▼' : '↕'}
              </th>
              <th style={thStyle}>Guest Name</th>
              <th style={thStyle}>Hotel</th>
              <th style={thStyle}>Check In - Check Out</th>
              <th style={thStyle}>Amount</th>
              <th style={thStyle}>Status</th>
              <th style={{ ...thStyle, textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredBookings.map((b, idx) => (
              <tr key={b.id} style={{ borderBottom: idx === filteredBookings.length - 1 ? 'none' : '1px solid #E5E7EB' }}>
                <td data-label="Booking ID" style={{ ...tdStyle, color: '#6B7280', fontSize: '0.85rem', whiteSpace: 'nowrap' }}>
                  <button
                    onClick={() => setViewingBooking(b)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#2563EB',
                      fontWeight: 700,
                      cursor: 'pointer',
                      padding: 0,
                      textDecoration: 'underline',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {formatOrderNumber(b)}
                  </button>
                </td>
                <td data-label="Channel" style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                  {isOtaBooking(b) ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <span style={{
                        display: 'inline-block',
                        width: 'fit-content',
                        padding: '4px 10px',
                        borderRadius: 20,
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        backgroundColor: '#FEF3C7',
                        color: '#92400E',
                        border: '1px solid #FDE68A'
                      }}>
                        {b.source || 'OTA'}
                      </span>
                      {b.ota_booking_id && (
                        <span style={{ fontSize: '0.7rem', color: '#6B7280', fontFamily: 'monospace' }}>
                          #{b.ota_booking_id}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span style={{
                      display: 'inline-block',
                      padding: '4px 10px',
                      borderRadius: 20,
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      backgroundColor: '#EFF6FF',
                      color: '#1E40AF',
                      border: '1px solid #BFDBFE'
                    }}>
                      Direct Booking
                    </span>
                  )}
                </td>
                <td data-label="Guest" style={{ ...tdStyle, fontWeight: 500, color: '#111827', textAlign: 'right' }}>
                  <div style={{ fontWeight: 600, color: '#111827' }}>{b.name}</div>
                  {(b.phone || b.email) && (
                    <div style={{ fontSize: '0.78rem', color: '#6B7280', marginTop: 2 }}>
                      {[b.phone, b.email].filter(Boolean).join(' • ')}
                    </div>
                  )}
                </td>
                <td data-label="Hotel" style={{ ...tdStyle, color: '#4B5563', textAlign: 'right' }}>
                  <div style={{ fontWeight: 500, color: '#374151' }}>{b.hotelName}</div>
                  <div style={{ fontSize: '0.78rem', color: '#6B7280' }}>
                    {b.rooms ? `${b.rooms} Room(s)` : '1 Room'} {b.adults ? `• ${b.adults} Adult(s)` : ''}
                  </div>
                </td>
                <td data-label="Dates" style={{ ...tdStyle, color: '#4B5563', textAlign: 'right' }}>{safeFormatDate(b.checkIn)} - {safeFormatDate(b.checkOut)}</td>
                <td data-label="Amount" style={{ ...tdStyle, fontWeight: 500, textAlign: 'right' }}>
                  <span style={{ fontSize: '1rem', fontWeight: 700, color: '#111827' }}>₹{(b.amount || 0).toLocaleString()}</span>
                  {b.paymentMethod && (
                    <div style={{ fontSize: '0.75rem', color: '#6B7280', marginTop: 2 }}>{b.paymentMethod}</div>
                  )}
                </td>
                <td data-label="Status" style={tdStyle}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                    <span style={{ padding: '6px 12px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 600, 
                      color: b.status?.includes('Confirmed') ? '#10B981' : b.status === 'Checked In' ? '#3B82F6' : b.status?.includes('Cancelled') ? '#DC2626' : '#F59E0B',
                      backgroundColor: b.status?.includes('Confirmed') ? '#ECFDF5' : b.status === 'Checked In' ? '#EFF6FF' : b.status?.includes('Cancelled') ? '#FEE2E2' : '#FEF3C7' }}>
                      {b.status}
                    </span>
                    {isCheckedInBooking(b) && (
                      <span style={{ padding: '3px 9px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 700, backgroundColor: '#DBEAFE', color: '#1E40AF', border: '1px solid #93C5FD' }}>
                        ✓ Checked In
                      </span>
                    )}
                    {isReconciledBooking(b) && (
                      <span style={{ padding: '3px 9px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 700, backgroundColor: '#EDE9FE', color: '#6D28D9', border: '1px solid #C4B5FD' }}>
                        ✓ Reconciled
                      </span>
                    )}
                    {isNoShowBooking(b) && (
                      <span style={{ padding: '3px 9px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 700, backgroundColor: '#FEE2E2', color: '#B91C1C', border: '1px solid #FCA5A5' }}>
                        No Show
                      </span>
                    )}
                  </div>
                </td>
                <td className="actions-cell" style={{ ...tdStyle, textAlign: 'right', whiteSpace: 'nowrap' }}>
                  {!isCancelledBooking(b) && !isCheckedInBooking(b) && !isNoShowBooking(b) && (
                    <>
                      <button
                        type="button"
                        onClick={() => handleCheckIn(b)}
                        disabled={checkingInId === b.id}
                        title="Mark guest as checked in"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          marginRight: 6,
                          padding: '6px 10px',
                          borderRadius: 6,
                          border: '1px solid #86EFAC',
                          backgroundColor: '#DCFCE7',
                          color: '#15803D',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: checkingInId === b.id ? 'not-allowed' : 'pointer'
                        }}
                      >
                        <Check size={13} /> {checkingInId === b.id ? '...' : 'Check In'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleNoShow(b)}
                        disabled={markingNoShowId === b.id}
                        title="Mark guest as No Show"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          marginRight: 6,
                          padding: '6px 10px',
                          borderRadius: 6,
                          border: '1px solid #FECACA',
                          backgroundColor: '#FEF2F2',
                          color: '#DC2626',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          cursor: markingNoShowId === b.id ? 'not-allowed' : 'pointer'
                        }}
                      >
                        <AlertTriangle size={13} /> {markingNoShowId === b.id ? '...' : 'No Show'}
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => setViewingBooking(b)}
                    title="View complete booking order details"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      marginRight: 6,
                      padding: '6px 10px',
                      borderRadius: 6,
                      border: '1px solid #D1D5DB',
                      backgroundColor: '#F3F4F6',
                      color: '#374151',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    <Eye size={13} /> View Order
                  </button>
                  {(!b.paymentMethod || b.paymentMethod.toLowerCase().includes('desk') || (b.status && b.status.includes('Pay at Desk'))) && (
                    <button
                      onClick={() => handleGenerateBookingLink(b)}
                      disabled={generatingForId === b.id}
                      title="Copy online payment link for this guest"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        marginRight: 6,
                        padding: '6px 10px',
                        borderRadius: 6,
                        border: copiedBookingId === b.id ? '1px solid #10B981' : '1px solid #D1D5DB',
                        backgroundColor: copiedBookingId === b.id ? '#ECFDF5' : '#F3F4F6',
                        color: copiedBookingId === b.id ? '#059669' : '#374151',
                        fontSize: '0.78rem',
                        fontWeight: 600,
                        cursor: generatingForId === b.id ? 'not-allowed' : 'pointer'
                      }}
                    >
                      {copiedBookingId === b.id ? <Check size={13} /> : <Link2 size={13} />}
                      {copiedBookingId === b.id ? 'Link Copied!' : generatingForId === b.id ? 'Generating...' : 'Payment Link'}
                    </button>
                  )}
                  {(() => {
                    const bStatus = String(b.status || '').toLowerCase();
                    const isLocked = bStatus.includes('paid') || bStatus.includes('refund') || Boolean(b.refundStatus) || Boolean(b.txnId);
                    return isLocked ? (
                      <span
                        title="Paid & refunded bookings are permanently locked and cannot be deleted"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '5px 8px',
                          borderRadius: 6,
                          fontSize: '0.72rem',
                          fontWeight: 600,
                          color: '#6B7280',
                          backgroundColor: '#F3F4F6',
                          border: '1px solid #E5E7EB'
                        }}
                      >
                        🔒 Locked
                      </span>
                    ) : (
                      <button 
                        onClick={() => { if (window.confirm('Delete this booking?')) removeBooking(b.id); }}
                        style={{ color: '#EF4444', background: 'none', border: 'none', padding: 6, cursor: 'pointer' }}
                        title="Delete booking"
                      >
                        <Trash2 size={16} />
                      </button>
                    );
                  })()}
                </td>
              </tr>
            ))}
            {filteredBookings.length === 0 && <tr><td colSpan="8" style={{padding: 40, textAlign: 'center'}}>No bookings found.</td></tr>}
          </tbody>
        </table>
        </div>
      </div>

      {/* Booking Details Modal */}
      {selectedBooking && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ backgroundColor: 'white', borderRadius: 16, width: '100%', maxWidth: 560, overflow: 'hidden', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15)' }}>
            <div style={{ padding: '18px 22px', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#F9FAFB' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#111827' }}>
                  Order {formatOrderNumber(selectedBooking)}
                </h3>
                <div style={{ fontSize: '0.8rem', color: '#6B7280', marginTop: 2 }}>
                  {selectedBooking.createdAt ? `Created: ${selectedBooking.createdAt}` : 'Reservation Details'}
                </div>
              </div>
              <button 
                onClick={() => setSelectedBooking(null)}
                style={{ background: 'none', border: 'none', color: '#6B7280', cursor: 'pointer', padding: 4 }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18, maxHeight: '80vh', overflowY: 'auto' }}>
              {/* Guest Information */}
              <div style={{ backgroundColor: '#F9FAFB', borderRadius: 12, padding: '16px 18px', border: '1px solid #E5E7EB' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>
                  Guest Information
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>Guest Name</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#111827', marginTop: 2 }}>
                      {selectedBooking.name || 'Not provided'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>Phone Number</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#111827', marginTop: 2 }}>
                      {selectedBooking.phone || 'Not provided'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>Email Address</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#111827', marginTop: 2 }}>
                      {selectedBooking.email || 'Not provided'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>Guests & Occupancy</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#111827', marginTop: 2 }}>
                      {selectedBooking.rooms || 1} Room(s) • {selectedBooking.adults || 1} Adult(s) {selectedBooking.children ? `• ${selectedBooking.children} Child(ren)` : ''}
                    </div>
                  </div>
                </div>
              </div>

              {/* Stay & Room Details */}
              <div style={{ backgroundColor: '#F9FAFB', borderRadius: 12, padding: '16px 18px', border: '1px solid #E5E7EB' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>
                  Stay & Property Details
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>Hotel / Property</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#111827', marginTop: 2 }}>
                      {selectedBooking.hotelName || 'Sabharwal Hotel'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>Room Type / ID</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#111827', marginTop: 2 }}>
                      {selectedBooking.roomId ? (rooms.find(r => r.id === selectedBooking.roomId)?.name || selectedBooking.roomId) : 'Standard Room'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>Check-in Date</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#111827', marginTop: 2 }}>
                      {safeFormatDate(selectedBooking.checkIn, 'dd MMM yyyy, hh:mm a')}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>Check-out Date</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#111827', marginTop: 2 }}>
                      {safeFormatDate(selectedBooking.checkOut, 'dd MMM yyyy, hh:mm a')}
                    </div>
                  </div>
                </div>
                {selectedBooking.notes && (
                  <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px dashed #E5E7EB' }}>
                    <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>Special Requests / Notes:</div>
                    <div style={{ fontSize: '0.88rem', color: '#374151', marginTop: 2 }}>{selectedBooking.notes}</div>
                  </div>
                )}
              </div>

              {/* Payment & Status */}
              <div style={{ backgroundColor: '#F9FAFB', borderRadius: 12, padding: '16px 18px', border: '1px solid #E5E7EB' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>
                  Billing & Payment Status
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>Total Amount</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#059669', marginTop: 2 }}>
                      ₹{Number(selectedBooking.amount || 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>Payment Method</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 600, color: '#111827', marginTop: 2 }}>
                      {selectedBooking.paymentMethod || 'Pay at Desk'}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>Booking Status</div>
                    <div style={{ marginTop: 4 }}>
                      <span style={{ padding: '4px 10px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 600, 
                        color: selectedBooking.status?.includes('Confirmed') ? '#10B981' : selectedBooking.status === 'Checked In' ? '#3B82F6' : selectedBooking.status?.includes('Cancelled') ? '#DC2626' : '#F59E0B',
                        backgroundColor: selectedBooking.status?.includes('Confirmed') ? '#ECFDF5' : selectedBooking.status === 'Checked In' ? '#EFF6FF' : selectedBooking.status?.includes('Cancelled') ? '#FEE2E2' : '#FEF3C7' }}>
                        {selectedBooking.status}
                      </span>
                    </div>
                  </div>
                  {selectedBooking.txnId && (
                    <div>
                      <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>Transaction Ref / PG ID</div>
                      <div style={{ fontSize: '0.82rem', fontFamily: 'monospace', fontWeight: 600, color: '#1E40AF', marginTop: 2 }}>
                        {selectedBooking.txnId}
                      </div>
                    </div>
                  )}
                  {selectedBooking.refundStatus && (
                    <div>
                      <div style={{ fontSize: '0.75rem', color: '#6B7280' }}>Refund Status</div>
                      <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#7C3AED', marginTop: 2 }}>
                        {selectedBooking.refundStatus} (₹{Number(selectedBooking.refundAmount || 0).toLocaleString('en-IN')})
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div style={{ padding: '16px 22px', borderTop: '1px solid #E5E7EB', display: 'flex', justifyContent: 'flex-end', gap: 10, backgroundColor: '#F9FAFB' }}>
              {(!selectedBooking.paymentMethod || selectedBooking.paymentMethod.toLowerCase().includes('desk') || (selectedBooking.status && selectedBooking.status.includes('Pay at Desk'))) && (
                <button
                  onClick={() => handleGenerateBookingLink(selectedBooking)}
                  disabled={generatingForId === selectedBooking.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '8px 14px',
                    borderRadius: 8,
                    backgroundColor: '#D97706',
                    color: 'white',
                    border: 'none',
                    fontWeight: 600,
                    fontSize: '0.85rem',
                    cursor: 'pointer'
                  }}
                >
                  <Link2 size={14} /> Send Payment Link
                </button>
              )}
              <button
                onClick={() => setSelectedBooking(null)}
                style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #D1D5DB', backgroundColor: 'white', color: '#374151', fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer' }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function RoomsView({ properties, rooms, addRoomType, removeRoomType, updateRoomType }) {
  const [selectedPropertyId, setSelectedPropertyId] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [imageUploading, setImageUploading] = useState(false);
  const [roomForm, setRoomForm] = useState({
    id: '', name: '', type: 'Standard', pricePerNight: 0, capacity: 2, totalUnits: 1, images: []
  });

  // Copy inventory states
  const [copyModalData, setCopyModalData] = useState({
    isOpen: false,
    mode: 'single', // 'single' room or 'all' rooms of a property
    sourceRoom: null,
    sourceProperty: null,
    targetPropertyId: ''
  });

  const handleOpenCopySingle = (room) => {
    const srcProp = properties.find(p => p.id === room.propertyId);
    const otherProps = properties.filter(p => p.id !== room.propertyId);
    setCopyModalData({
      isOpen: true,
      mode: 'single',
      sourceRoom: room,
      sourceProperty: srcProp,
      targetPropertyId: otherProps.length > 0 ? otherProps[0].id : ''
    });
  };

  const handleOpenCopyAll = (sourceProperty) => {
    const otherProps = properties.filter(p => p.id !== sourceProperty.id);
    setCopyModalData({
      isOpen: true,
      mode: 'all',
      sourceRoom: null,
      sourceProperty,
      targetPropertyId: otherProps.length > 0 ? otherProps[0].id : ''
    });
  };

  const handleExecuteCopy = async () => {
    if (!copyModalData.targetPropertyId) {
      return alert("Please select a target property.");
    }

    if (copyModalData.mode === 'single' && copyModalData.sourceRoom) {
      const src = copyModalData.sourceRoom;
      const copiedRoom = {
        name: src.name,
        type: src.type,
        pricePerNight: src.pricePerNight,
        discountPercent: src.discountPercent ?? 20,
        extraBedPrice: src.extraBedPrice ?? 300,
        capacity: src.capacity,
        totalUnits: src.totalUnits,
        images: src.images || [],
        propertyId: copyModalData.targetPropertyId
      };
      await addRoomType(copiedRoom);
      alert(`Room "${src.name}" successfully copied to selected property!`);
    } else if (copyModalData.mode === 'all' && copyModalData.sourceProperty) {
      const propRooms = rooms.filter(r => r.propertyId === copyModalData.sourceProperty.id);
      if (propRooms.length === 0) {
        return alert("There are no rooms in this property to copy.");
      }
      for (const r of propRooms) {
        const copiedRoom = {
          name: r.name,
          type: r.type,
          pricePerNight: r.pricePerNight,
          discountPercent: r.discountPercent ?? 20,
          extraBedPrice: r.extraBedPrice ?? 300,
          capacity: r.capacity,
          totalUnits: r.totalUnits,
          images: r.images || [],
          propertyId: copyModalData.targetPropertyId
        };
        await addRoomType(copiedRoom);
      }
      alert(`All ${propRooms.length} room types copied successfully to target property!`);
    }

    setCopyModalData({ isOpen: false, mode: 'single', sourceRoom: null, sourceProperty: null, targetPropertyId: '' });
  };

  const handleOpenAdd = (propId) => {
    setSelectedPropertyId(propId);
    setRoomForm({ id: '', name: '', type: 'Standard', pricePerNight: 0, discountPercent: 20, extraBedPrice: 300, capacity: 2, totalUnits: 1, images: [] });
    setIsEditing(false);
    setShowAddModal(true);
  };

  const handleOpenEdit = (room) => {
    setSelectedPropertyId(room.propertyId);
    setRoomForm({ ...room, images: room.images || [] });
    setIsEditing(true);
    setShowAddModal(true);
  };

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files);
    if (!files.length) return;
    
    setImageUploading(true);
    const newImages = [...(roomForm.images || [])];
    
    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append('image', file);
        
        const res = await fetch('/api/upload', {
          method: 'POST',
          body: formData
        });
        
        const data = await res.json();
        if (data.success) {
          newImages.push(data.url);
        }
      }
      setRoomForm(prev => ({ ...prev, images: newImages }));
    } catch (error) {
      console.error("Failed to upload images", error);
      alert("Failed to upload images");
    } finally {
      setImageUploading(false);
    }
  };

  const removeImage = (index) => {
    const newImages = [...roomForm.images];
    newImages.splice(index, 1);
    setRoomForm(prev => ({ ...prev, images: newImages }));
  };

  const handleAddSubmit = (e) => {
    e.preventDefault();
    if (!roomForm.name || !selectedPropertyId) return;
    
    const formattedData = {
      ...roomForm,
      propertyId: selectedPropertyId,
      pricePerNight: parseInt(roomForm.pricePerNight) || 0,
      discountPercent: Math.min(90, Math.max(0, parseInt(roomForm.discountPercent) || 0)),
      extraBedPrice: parseInt(roomForm.extraBedPrice) || 500,
      capacity: parseInt(roomForm.capacity) || 1,
      totalUnits: parseInt(roomForm.totalUnits) || 1
    };

    if (isEditing) {
      updateRoomType(roomForm.id, formattedData);
    } else {
      addRoomType(formattedData);
    }
    setShowAddModal(false);
  };

  return (
    <>
      <div style={{ marginBottom: 32 }}>
        <h1 style={{ fontSize: '1.8rem', fontWeight: 600, color: '#111827', marginBottom: 4 }}>Rooms Management</h1>
        <p style={{ color: '#6B7280', fontSize: '0.95rem' }}>Select a property below to manage its specific room types and pricing.</p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        {properties.map(p => {
          const propRooms = rooms.filter(r => r.propertyId === p.id);
          return (
            <div key={p.id} style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', overflow: 'hidden' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px', backgroundColor: '#F9FAFB', borderBottom: '1px solid #E5E7EB' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
                  <img src={p.image} alt={p.name} style={{ width: 48, height: 48, borderRadius: 8, objectFit: 'cover' }} />
                  <div>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#111827', margin: 0 }}>{p.name}</h3>
                    <p style={{ fontSize: '0.85rem', color: '#6B7280', margin: 0 }}>{p.location} • {propRooms.length} Room Types</p>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {propRooms.length > 0 && properties.length > 1 && (
                    <button 
                      onClick={() => handleOpenCopyAll(p)}
                      title="Copy all rooms from this property to another hotel"
                      style={{ backgroundColor: 'white', color: '#4B5563', padding: '8px 14px', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 6, fontWeight: 500, fontSize: '0.85rem', border: '1px solid #D1D5DB', cursor: 'pointer' }}
                    >
                      <Copy size={15} color="#4B5563" /> Copy All to Another Hotel
                    </button>
                  )}
                  <button 
                    onClick={() => handleOpenAdd(p.id)}
                    style={{ backgroundColor: 'var(--primary)', color: 'white', padding: '8px 16px', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500, fontSize: '0.85rem', border: 'none', cursor: 'pointer' }}
                  >
                    <Plus size={16} /> Add Room Type
                  </button>
                </div>
              </div>
              
              <div style={{ padding: '0' }}>
                {propRooms.length > 0 ? (
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr>
                        <th style={{ padding: '12px 24px', fontSize: '0.75rem', textTransform: 'uppercase', color: '#6B7280', fontWeight: 600, borderBottom: '1px solid #E5E7EB' }}>Room Name</th>
                        <th style={{ padding: '12px 24px', fontSize: '0.75rem', textTransform: 'uppercase', color: '#6B7280', fontWeight: 600, borderBottom: '1px solid #E5E7EB' }}>Capacity</th>
                        <th style={{ padding: '12px 24px', fontSize: '0.75rem', textTransform: 'uppercase', color: '#6B7280', fontWeight: 600, borderBottom: '1px solid #E5E7EB' }}>Units</th>
                        <th style={{ padding: '12px 24px', fontSize: '0.75rem', textTransform: 'uppercase', color: '#6B7280', fontWeight: 600, borderBottom: '1px solid #E5E7EB' }}>Price / Night</th>
                        <th style={{ padding: '12px 24px', fontSize: '0.75rem', textTransform: 'uppercase', color: '#6B7280', fontWeight: 600, borderBottom: '1px solid #E5E7EB', textAlign: 'right' }}>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {propRooms.map((r, idx) => (
                        <tr key={r.id} style={{ borderBottom: idx === propRooms.length - 1 ? 'none' : '1px solid #E5E7EB' }}>
                          <td style={{ padding: '16px 24px' }}>
                            <div style={{ fontWeight: 600, color: '#111827', fontSize: '0.95rem' }}>{r.name}</div>
                            <div style={{ color: '#6B7280', fontSize: '0.8rem', marginTop: 2 }}>{r.type}</div>
                          </td>
                          <td style={{ padding: '16px 24px', color: '#4B5563', fontSize: '0.9rem' }}>{r.capacity} Guests</td>
                          <td style={{ padding: '16px 24px', color: '#4B5563', fontSize: '0.9rem', fontWeight: 500 }}>{r.totalUnits}</td>
                          <td style={{ padding: '16px 24px', color: '#10B981', fontSize: '0.95rem', fontWeight: 600 }}>₹{(r.pricePerNight || 0).toLocaleString()}</td>
                          <td style={{ padding: '16px 24px', textAlign: 'right' }}>
                            {properties.length > 1 && (
                              <button 
                                onClick={() => handleOpenCopySingle(r)} 
                                title="Copy this room type to another property" 
                                style={{ color: '#059669', background: 'none', border: 'none', padding: 8, cursor: 'pointer', marginRight: 4 }}
                              >
                                <Copy size={16} />
                              </button>
                            )}
                            <button onClick={() => handleOpenEdit(r)} title="Edit room" style={{ color: '#3B82F6', background: 'none', border: 'none', padding: 8, cursor: 'pointer' }}><Edit2 size={16} /></button>
                            <button 
                              onClick={() => { if (window.confirm('Delete this room type?')) removeRoomType(r.id); }}
                              title="Delete room"
                              style={{ color: '#EF4444', background: 'none', border: 'none', padding: 8, cursor: 'pointer' }}
                            >
                              <Trash2 size={16} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div style={{ padding: '32px', textAlign: 'center', color: '#6B7280', fontSize: '0.95rem' }}>
                    No rooms added for this property yet.
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {properties.length === 0 && (
          <div style={{ padding: 40, textAlign: 'center', color: '#6B7280', backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB' }}>
            No properties found. Please add a property first.
          </div>
        )}
      </div>

      {showAddModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(17, 24, 39, 0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ backgroundColor: 'white', width: '100%', maxWidth: 500, borderRadius: 16, overflow: 'hidden' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 600 }}>{isEditing ? 'Edit Room Type' : 'Add Room to Property'}</h2>
              <button onClick={() => setShowAddModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <form onSubmit={handleAddSubmit} style={{ padding: 24 }}>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Room Name</label>
                <input type="text" value={roomForm.name} onChange={e => setRoomForm({...roomForm, name: e.target.value})} style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} placeholder="e.g. Ocean View Suite" required />
              </div>
              <div style={{ marginBottom: 24 }}>
                <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Room Category</label>
                <select value={roomForm.type} onChange={e => setRoomForm({...roomForm, type: e.target.value})} style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }}>
                  <option>Standard</option>
                  <option>Deluxe</option>
                  <option>Premium</option>
                  <option>Suite</option>
                  <option>Cottage</option>
                  <option>Villa</option>
                </select>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 16, marginBottom: 32 }}>
                <div>
                  <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Price (₹)</label>
                  <input type="number" min="0" value={roomForm.pricePerNight} onChange={e => setRoomForm({...roomForm, pricePerNight: e.target.value})} style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} required />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Discount (%)</label>
                  <input type="number" min="0" max="90" value={roomForm.discountPercent || ''} onChange={e => setRoomForm({...roomForm, discountPercent: e.target.value})} style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} placeholder="0" />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Extra Bed (₹)</label>
                  <input type="number" min="0" value={roomForm.extraBedPrice ?? 500} onChange={e => setRoomForm({...roomForm, extraBedPrice: e.target.value})} style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} placeholder="500" />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Capacity</label>
                  <input type="number" min="1" value={roomForm.capacity} onChange={e => setRoomForm({...roomForm, capacity: e.target.value})} style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} required />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Units</label>
                  <input type="number" min="1" value={roomForm.totalUnits} onChange={e => setRoomForm({...roomForm, totalUnits: e.target.value})} style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} required />
                </div>
              </div>
              <div style={{ marginBottom: 32 }}>
                <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Room Images</label>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
                  {roomForm.images && roomForm.images.map((img, idx) => (
                    <div key={idx} style={{ position: 'relative', width: 80, height: 80, borderRadius: 8, overflow: 'hidden', border: '1px solid #E5E7EB' }}>
                      <img src={`${img}`} alt="Room preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      <button type="button" onClick={() => removeImage(idx)} style={{ position: 'absolute', top: 4, right: 4, background: 'rgba(0,0,0,0.5)', color: 'white', border: 'none', borderRadius: '50%', width: 20, height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><X size={12} /></button>
                    </div>
                  ))}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <input type="file" multiple accept="image/*" id="room-images" style={{ display: 'none' }} onChange={handleImageUpload} />
                  <label htmlFor="room-images" style={{ padding: '8px 16px', borderRadius: 8, border: '1px solid #D1D5DB', background: '#F9FAFB', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 500 }}>
                    {imageUploading ? 'Uploading...' : 'Upload Images'}
                  </label>
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
                <button type="button" onClick={() => setShowAddModal(false)} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid #D1D5DB', background: 'white', cursor: 'pointer' }}>Cancel</button>
                <button type="submit" style={{ padding: '10px 20px', borderRadius: 8, backgroundColor: 'var(--primary)', color: 'white', border: 'none', cursor: 'pointer' }}>{isEditing ? 'Update Room' : 'Save Room Type'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Copy Inventory Modal */}
      {copyModalData.isOpen && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(17, 24, 39, 0.6)', zIndex: 110, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ backgroundColor: 'white', width: '100%', maxWidth: 480, borderRadius: 16, overflow: 'hidden', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 36, height: 36, borderRadius: 8, backgroundColor: '#ECFDF5', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669' }}>
                  <Copy size={18} />
                </div>
                <h2 style={{ fontSize: '1.2rem', fontWeight: 600, color: '#111827', margin: 0 }}>
                  {copyModalData.mode === 'all' ? 'Copy All Room Inventory' : 'Copy Room Type'}
                </h2>
              </div>
              <button onClick={() => setCopyModalData(prev => ({ ...prev, isOpen: false }))} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#6B7280' }}>
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: 24 }}>
              <div style={{ backgroundColor: '#F9FAFB', borderRadius: 12, padding: 16, border: '1px solid #E5E7EB', marginBottom: 20 }}>
                <div style={{ fontSize: '0.8rem', textTransform: 'uppercase', color: '#6B7280', fontWeight: 600, marginBottom: 4 }}>
                  Source {copyModalData.mode === 'all' ? 'Property' : 'Room'}
                </div>
                {copyModalData.mode === 'all' ? (
                  <div style={{ fontWeight: 600, color: '#111827', fontSize: '1rem' }}>
                    {copyModalData.sourceProperty?.name}
                    <span style={{ display: 'block', fontSize: '0.85rem', color: '#059669', fontWeight: 500, marginTop: 2 }}>
                      {rooms.filter(r => r.propertyId === copyModalData.sourceProperty?.id).length} room type(s) will be cloned
                    </span>
                  </div>
                ) : (
                  <div>
                    <div style={{ fontWeight: 600, color: '#111827', fontSize: '1rem' }}>
                      {copyModalData.sourceRoom?.name} ({copyModalData.sourceRoom?.type})
                    </div>
                    <div style={{ fontSize: '0.85rem', color: '#6B7280', marginTop: 2 }}>
                      ₹{(copyModalData.sourceRoom?.pricePerNight || 0).toLocaleString()} • {copyModalData.sourceRoom?.totalUnits} units • {copyModalData.sourceRoom?.capacity} guests
                    </div>
                  </div>
                )}
              </div>

              <div style={{ marginBottom: 24 }}>
                <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 600, color: '#374151' }}>
                  Select Destination Property:
                </label>
                <select 
                  value={copyModalData.targetPropertyId}
                  onChange={e => setCopyModalData(prev => ({ ...prev, targetPropertyId: e.target.value }))}
                  style={{ width: '100%', padding: '12px 14px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.95rem', backgroundColor: 'white' }}
                >
                  {properties
                    .filter(p => copyModalData.mode === 'all' 
                      ? p.id !== copyModalData.sourceProperty?.id 
                      : p.id !== copyModalData.sourceRoom?.propertyId
                    )
                    .map(p => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.location})
                      </option>
                    ))}
                </select>
                <p style={{ margin: '8px 0 0', fontSize: '0.8rem', color: '#6B7280' }}>
                  This will duplicate the room configuration and total units into the destination hotel inventory.
                </p>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
                <button 
                  type="button" 
                  onClick={() => setCopyModalData(prev => ({ ...prev, isOpen: false }))} 
                  style={{ padding: '10px 18px', borderRadius: 8, border: '1px solid #D1D5DB', background: 'white', cursor: 'pointer', fontWeight: 500 }}
                >
                  Cancel
                </button>
                <button 
                  type="button" 
                  onClick={handleExecuteCopy}
                  style={{ padding: '10px 22px', borderRadius: 8, backgroundColor: '#059669', color: 'white', border: 'none', cursor: 'pointer', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <Copy size={16} /> Confirm & Copy
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}


function PaymentsView({ bookings = [], properties = [] }) {
  const [filterMethod, setFilterMethod] = useState('all');
  const [filterHotel, setFilterHotel] = useState('all');
  const [activeSubTab, setActiveSubTab] = useState('transactions'); // 'transactions' | 'links'
  const [paymentLinks, setPaymentLinks] = useState([]);
  const [loadingLinks, setLoadingLinks] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const [refundModal, setRefundModal] = useState({ open: false, item: null, type: 'link', amount: '', reason: '' });
  const [refunding, setRefunding] = useState(false);
  const [linkForm, setLinkForm] = useState({
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    hotelId: properties[0]?.id || '',
    amount: '0',
    purpose: ''
  });
  const [sendingEmailLinkId, setSendingEmailLinkId] = useState(null);
  const [linkSearch, setLinkSearch] = useState('');
  const [linkStatusFilter, setLinkStatusFilter] = useState('all');
  const [linkSort, setLinkSort] = useState('newest');
  const [deletingLinkId, setDeletingLinkId] = useState(null);
  const [deletingAllPending, setDeletingAllPending] = useState(false);

  const fetchPaymentLinks = async () => {
    setLoadingLinks(true);
    try {
      const res = await fetch('/api/payment-links');
      const data = await res.json();
      if (data.success && data.links) {
        setPaymentLinks(data.links);
      }
    } catch (e) {
      console.error('Failed to fetch payment links:', e);
    } finally {
      setLoadingLinks(false);
    }
  };

  useEffect(() => {
    fetchPaymentLinks();
  }, []);

  const handleOpenRefundModal = (item, type = 'link') => {
    const defaultAmount = type === 'link' ? (item.amount || '') : (item.amount || '');
    setRefundModal({
      open: true,
      item,
      type,
      amount: defaultAmount,
      reason: ''
    });
  };

  const handleProcessRefund = async (e) => {
    e.preventDefault();
    if (!refundModal.item || !refundModal.amount) return;
    const confirmMsg = `Are you sure you want to refund ₹${Number(refundModal.amount).toLocaleString('en-IN')} via ICICI Bank Orange PG? This action cannot be reversed.`;
    if (!window.confirm(confirmMsg)) return;

    setRefunding(true);
    try {
      const endpoint = refundModal.type === 'link' 
        ? `/api/payment-links/${encodeURIComponent(refundModal.item.id)}/refund`
        : `/api/bookings/${encodeURIComponent(refundModal.item.id)}/refund`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: Number(refundModal.amount),
          reason: refundModal.reason
        })
      });
      const data = await res.json();
      if (data.success) {
        alert(`Refund Successful!\n\nRefund Reference ID: ${data.refundTxnId || 'Processed'}\nStatus: ${data.status || 'Refunded'}`);
        setRefundModal({ open: false, item: null, type: 'link', amount: '', reason: '' });
        fetchPaymentLinks();
        if (window.location) {
          // If in context of bookings, refresh the page or trigger re-fetch
          setTimeout(() => {
            window.location.reload();
          }, 600);
        }
      } else {
        alert(`Refund Failed: ${data.error || 'Gateway returned an error.'}`);
      }
    } catch (err) {
      alert('Error communicating with server during refund.');
    } finally {
      setRefunding(false);
    }
  };

  const handleCreateLink = async (e) => {
    e.preventDefault();
    if (!linkForm.customerName || !linkForm.amount) return;

    setCreating(true);
    try {
      const selectedProp = properties.find(p => p.id === linkForm.hotelId);
      const res = await fetch('/api/payment-links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...linkForm,
          hotelName: selectedProp ? selectedProp.name : 'Hotel Sabharwal Grand',
          amount: Number(linkForm.amount)
        })
      });
      const data = await res.json();
      if (data.success) {
        setShowCreateModal(false);
        setLinkForm({
          customerName: '',
          customerEmail: '',
          customerPhone: '',
          hotelId: properties[0]?.id || '',
          amount: '0',
          purpose: ''
        });
        fetchPaymentLinks();
        // Automatically copy generated link
        const emailNote = data.emailSent
          ? '\n\nEmail also sent to customer.'
          : (linkForm.customerEmail ? `\n\nNote: Email could not be sent (${data.emailError || 'SMTP not configured'}).` : '');
        const waNote = data.whatsappSent
          ? '\nWhatsApp payment link sent directly via Interakt!'
          : (linkForm.customerPhone ? `\nNote: WhatsApp could not be sent (${data.whatsappError || 'Interakt not configured'}).` : '');
        if (navigator.clipboard && data.paymentUrl) {
          navigator.clipboard.writeText(data.paymentUrl);
          alert('Payment link created and copied to clipboard!\n\n' + data.paymentUrl + emailNote + waNote);
        }
      } else {
        alert(data.error || 'Failed to create payment link.');
      }
    } catch (err) {
      alert('Error creating payment link.');
    } finally {
      setCreating(false);
    }
  };

  const copyToClipboard = (url, id) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2500);
    }
  };

  const handleDeletePaymentLink = async (id) => {
    if (!window.confirm('Delete this pending payment link?')) return;
    setDeletingLinkId(id);
    try {
      const res = await fetch(`/api/payment-links/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setPaymentLinks(prev => prev.filter(pl => pl.id !== id));
      } else {
        alert(data.error || 'Failed to delete payment link.');
      }
    } catch {
      alert('Error deleting payment link.');
    } finally {
      setDeletingLinkId(null);
    }
  };

  const handleSendPaymentLinkEmail = async (pl) => {
    let targetEmail = pl.customerEmail || '';
    if (!targetEmail) {
      targetEmail = window.prompt('Enter customer email address to send this payment link:');
      if (!targetEmail || !targetEmail.trim()) return;
    }
    setSendingEmailLinkId(pl.id);
    try {
      const res = await fetch(`/api/payment-links/${encodeURIComponent(pl.id)}/send-email`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail.trim() })
      });
      const data = await res.json();
      if (data.success) {
        alert(data.message || `Payment link sent to ${targetEmail.trim()}!`);
        fetchPaymentLinks();
      } else {
        alert(data.error || 'Failed to send email. Please check SMTP settings in Admin → Settings.');
      }
    } catch {
      alert('Error sending payment link email.');
    } finally {
      setSendingEmailLinkId(null);
    }
  };

  const handleDeleteAllPending = async () => {
    const deletableCount = paymentLinks.filter(pl => ['pending', 'failed'].includes(String(pl.status || '').toLowerCase())).length;
    if (deletableCount === 0) {
      alert('There are no pending or failed payment links to delete.');
      return;
    }
    if (!window.confirm(`Delete all ${deletableCount} pending/failed payment link(s)? This cannot be undone.`)) return;
    setDeletingAllPending(true);
    try {
      const res = await fetch('/api/payment-links/pending', { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setPaymentLinks(prev => prev.filter(pl => !['pending', 'failed'].includes(String(pl.status || '').toLowerCase())));
      } else {
        alert(data.error || 'Failed to delete pending payment links.');
      }
    } catch {
      alert('Error deleting pending payment links.');
    } finally {
      setDeletingAllPending(false);
    }
  };

  const buildWhatsAppShareUrl = (pl, linkUrl) => {
    const rawDigits = String(pl.customerPhone || '').replace(/\D/g, '');
    const waPhone = rawDigits.length === 10 ? `91${rawDigits}` : rawDigits;
    const msg = `Hi ${pl.customerName || 'Guest'}!\n\nHere is your secure payment link${pl.purpose ? ` for ${pl.purpose}` : ''}:\n• Amount Due: ₹${Number(pl.amount || 0).toFixed(2)}\n• Payment Link: ${linkUrl}\n\nTap the link above to complete your payment online.`;
    return waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
  };

  const filteredPaymentLinks = paymentLinks
    .filter(pl => {
      if (linkStatusFilter === 'paid' && !(pl.status === 'Paid' && pl.refundStatus !== 'Refunded')) return false;
      if (linkStatusFilter === 'pending' && pl.status === 'Paid') return false;
      if (linkStatusFilter === 'refunded' && pl.refundStatus !== 'Refunded' && pl.refundStatus !== 'Partially Refunded') return false;
      const q = linkSearch.trim().toLowerCase();
      if (!q) return true;
      return (
        String(pl.customerName || '').toLowerCase().includes(q) ||
        String(pl.customerPhone || '').toLowerCase().includes(q) ||
        String(pl.id || '').toLowerCase().includes(q) ||
        String(pl.txnId || '').toLowerCase().includes(q) ||
        String(pl.purpose || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (linkSort === 'oldest') return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
      if (linkSort === 'amount_high') return Number(b.amount || 0) - Number(a.amount || 0);
      if (linkSort === 'amount_low') return Number(a.amount || 0) - Number(b.amount || 0);
      return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
    });

  // Compute summary stats
  const totalReceived = bookings.reduce((sum, b) => {
    if (b.status === 'Confirmed' || b.status === 'Checked In' || b.status === 'Completed') {
      return sum + (b.amount || 0);
    }
    return sum;
  }, 0);

  const onlineTransactions = bookings.filter(b => {
    const m = (b.paymentMethod || '').toLowerCase();
    return m.includes('online') || m.includes('gateway') || m.includes('card');
  });

  const deskTransactions = bookings.filter(b => {
    const m = (b.paymentMethod || '').toLowerCase();
    return m.includes('desk') || m.includes('cash') || m.includes('arrival');
  });

  const filteredBookings = bookings.filter(b => {
    if (filterHotel !== 'all' && b.hotelId !== filterHotel && b.hotelName !== filterHotel) {
      return false;
    }
    if (filterMethod === 'online') {
      const m = (b.paymentMethod || '').toLowerCase();
      if (!m.includes('online') && !m.includes('gateway') && !m.includes('card') && m !== '') return false;
    } else if (filterMethod === 'desk') {
      const m = (b.paymentMethod || '').toLowerCase();
      if (!m.includes('desk') && !m.includes('cash') && !m.includes('arrival')) return false;
    }
    return true;
  });

  const getMethodBadge = (b) => {
    const raw = (b.paymentMethod || '').toLowerCase();
    const isPayAtDesk = raw.includes('desk') || raw.includes('arrival') || (b.status && b.status.includes('Pay at Desk'));
    
    if (isPayAtDesk) {
      return (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 8, fontSize: '0.8rem', fontWeight: 600, backgroundColor: '#FEF3C7', color: '#92400E', border: '1px solid #FDE68A' }}>
          <Building2 size={13} /> Pay at Desk
        </span>
      );
    }

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 8, fontSize: '0.8rem', fontWeight: 600, backgroundColor: '#EFF6FF', color: '#1E40AF', border: '1px solid #BFDBFE' }}>
          <CreditCard size={13} /> {b.paymentMethod || 'ICICI Orange PG'}
        </span>
        {b.txnId && (
          <span style={{ fontSize: '0.72rem', color: '#6B7280', fontFamily: 'monospace' }}>
            Txn: {b.txnId}
          </span>
        )}
      </div>
    );
  };

  const getStatusBadge = (status) => {
    const s = status || 'Confirmed';
    if (s.includes('Cancelled')) {
      return <span style={{ padding: '4px 10px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 600, color: '#DC2626', backgroundColor: '#FEE2E2' }}>Cancelled</span>;
    }
    if (s.includes('Pay at Desk')) {
      return <span style={{ padding: '4px 10px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 600, color: '#D97706', backgroundColor: '#FEF3C7' }}>Due on Arrival</span>;
    }
    return <span style={{ padding: '4px 10px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 600, color: '#059669', backgroundColor: '#ECFDF5' }}>Paid & Confirmed</span>;
  };

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 700, color: '#111827', margin: '0 0 4px', fontFamily: 'var(--font-serif)' }}>Payments & Transactions</h1>
          <p style={{ color: '#6B7280', fontSize: '0.95rem', margin: 0 }}>Review verified transactions, create & share payment links, and manage collections.</p>
        </div>

        <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            onClick={() => setShowCreateModal(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              backgroundColor: '#D97706',
              color: 'white',
              padding: '9px 16px',
              borderRadius: 8,
              fontWeight: 600,
              fontSize: '0.88rem',
              border: 'none',
              cursor: 'pointer',
              boxShadow: '0 2px 6px rgba(217, 119, 6, 0.25)'
            }}
          >
            <Plus size={16} /> Create Payment Link
          </button>
        </div>
      </div>

      {/* Sub tabs: Transactions vs Payment Links */}
      <div style={{ display: 'flex', gap: 8, borderBottom: '1px solid #E5E7EB', marginBottom: 24 }}>
        <button
          onClick={() => setActiveSubTab('transactions')}
          style={{
            padding: '10px 18px',
            fontSize: '0.9rem',
            fontWeight: 600,
            border: 'none',
            background: 'none',
            color: activeSubTab === 'transactions' ? '#1E40AF' : '#6B7280',
            borderBottom: activeSubTab === 'transactions' ? '2px solid #1E40AF' : '2px solid transparent',
            cursor: 'pointer'
          }}
        >
          All Transactions ({bookings.length})
        </button>
        <button
          onClick={() => setActiveSubTab('links')}
          style={{
            padding: '10px 18px',
            fontSize: '0.9rem',
            fontWeight: 600,
            border: 'none',
            background: 'none',
            color: activeSubTab === 'links' ? '#1E40AF' : '#6B7280',
            borderBottom: activeSubTab === 'links' ? '2px solid #1E40AF' : '2px solid transparent',
            cursor: 'pointer'
          }}
        >
          Payment Links ({paymentLinks.length})
        </button>
        <button
          onClick={() => setActiveSubTab('refunded')}
          style={{
            padding: '10px 18px',
            fontSize: '0.9rem',
            fontWeight: 600,
            border: 'none',
            background: 'none',
            color: activeSubTab === 'refunded' ? '#7C3AED' : '#6B7280',
            borderBottom: activeSubTab === 'refunded' ? '2px solid #7C3AED' : '2px solid transparent',
            cursor: 'pointer'
          }}
        >
          Refunded ({paymentLinks.filter(pl => pl.refundStatus === 'Refunded' || pl.refundStatus === 'Partially Refunded').length + bookings.filter(b => b.refundStatus === 'Refunded' || b.refundStatus === 'Partially Refunded').length})
        </button>
      </div>

      {activeSubTab === 'refunded' ? (
        <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', padding: 24, boxShadow: '0 4px 16px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#111827' }}>Refunded Payments</h3>
              <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: '#6B7280' }}>All refunded and partially refunded payment links and bookings.</p>
            </div>
            <button type="button" onClick={fetchPaymentLinks} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '7px 14px', borderRadius: 8, border: '1px solid #D1D5DB', backgroundColor: 'white', color: '#1E3A8A', fontSize: '0.82rem', fontWeight: 700, cursor: 'pointer' }}>
              <RotateCcw size={13} /> Refresh
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[
              ...paymentLinks.filter(pl => pl.refundStatus === 'Refunded' || pl.refundStatus === 'Partially Refunded').map(pl => ({
                key: `link-${pl.id}`,
                kind: 'Payment Link',
                id: pl.id,
                name: pl.customerName,
                contact: [pl.customerPhone, pl.customerEmail].filter(Boolean).join(' • '),
                amount: pl.amount,
                refundAmount: pl.refundAmount,
                refundStatus: pl.refundStatus,
                refundTxnId: pl.refundTxnId,
                refundedAt: pl.refundedAt
              })),
              ...bookings.filter(b => b.refundStatus === 'Refunded' || b.refundStatus === 'Partially Refunded').map(b => ({
                key: `booking-${b.id}`,
                kind: 'Booking',
                id: b.id,
                name: b.name,
                contact: [b.phone, b.email].filter(Boolean).join(' • '),
                amount: b.amount,
                refundAmount: b.refundAmount,
                refundStatus: b.refundStatus,
                refundTxnId: b.refundTxnId,
                refundedAt: b.refundedAt
              }))
            ].map(item => (
              <div key={item.key} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, padding: '16px 18px', borderRadius: 12, border: '1px solid #DDD6FE', backgroundColor: '#FAF5FF' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span style={{ fontSize: '1.1rem', fontWeight: 800, color: '#111827' }}>₹{Number(item.refundAmount || item.amount || 0).toFixed(2)}</span>
                    <span style={{ padding: '2px 9px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 800, backgroundColor: '#EDE9FE', color: '#6D28D9' }}>{(item.refundStatus || 'Refunded').toUpperCase()}</span>
                    <span style={{ padding: '2px 8px', borderRadius: 6, fontSize: '0.7rem', fontWeight: 600, backgroundColor: 'white', color: '#4B5563', border: '1px solid #E5E7EB' }}>{item.kind}</span>
                  </div>
                  <div style={{ fontSize: '0.88rem', color: '#374151' }}>
                    <strong>{item.name}</strong>{item.contact ? ` • ${item.contact}` : ''}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#6B7280', marginTop: 2 }}>
                    Ref: <span style={{ fontFamily: 'monospace' }}>#{item.id}</span>
                    {item.refundTxnId ? ` • Refund Txn: ${item.refundTxnId}` : ''}
                    {item.refundedAt ? ` • ${item.refundedAt}` : ''}
                  </div>
                </div>
              </div>
            ))}
            {paymentLinks.filter(pl => pl.refundStatus === 'Refunded' || pl.refundStatus === 'Partially Refunded').length === 0 &&
             bookings.filter(b => b.refundStatus === 'Refunded' || b.refundStatus === 'Partially Refunded').length === 0 && (
              <div style={{ padding: '40px 20px', textAlign: 'center', color: '#6B7280', border: '1px dashed #D1D5DB', borderRadius: 12 }}>
                No refunded payments yet.
              </div>
            )}
          </div>
        </div>
      ) : activeSubTab === 'links' ? (
        <div>
          <div style={{ marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Link2 size={24} color="#111827" />
              <h2 style={{ margin: 0, fontSize: '1.65rem', fontWeight: 800, color: '#111827', letterSpacing: '-0.02em' }}>Payment Links</h2>
            </div>
            <p style={{ margin: '6px 0 0', fontSize: '0.9rem', color: '#6B7280' }}>
              Generate custom payment links with any amount and send them via WhatsApp or Copy link.
            </p>
          </div>

          <div className="payment-links-grid">
            {/* Left Card: Generate Payment Link Form */}
            <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', padding: 24, boxShadow: '0 4px 20px rgba(0,0,0,0.03)', minWidth: 0, boxSizing: 'border-box' }}>
              <h3 style={{ margin: '0 0 20px', fontSize: '1.15rem', fontWeight: 800, color: '#111827', display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ color: '#F59E0B', fontSize: '1.2rem' }}>⚡</span> Generate Payment Link
              </h3>

              <form onSubmit={handleCreateLink} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
                    Amount to Charge (₹) *
                  </label>
                  <div style={{ display: 'flex', alignItems: 'center', border: '1px solid #D1D5DB', borderRadius: 10, padding: '0 14px', backgroundColor: '#FFFFFF' }}>
                    <span style={{ fontSize: '1.1rem', fontWeight: 800, color: '#DC2626', marginRight: 8 }}>₹</span>
                    <input
                      type="number"
                      min="1"
                      step="any"
                      required
                      value={linkForm.amount}
                      onChange={e => setLinkForm({ ...linkForm, amount: e.target.value })}
                      placeholder="0"
                      style={{ width: '100%', padding: '12px 0', border: 'none', outline: 'none', fontSize: '1.15rem', fontWeight: 800, color: '#111827' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
                    Customer Name
                  </label>
                  <input
                    type="text"
                    required
                    value={linkForm.customerName}
                    onChange={e => setLinkForm({ ...linkForm, customerName: e.target.value })}
                    placeholder="e.g. Rahul Sharma"
                    style={{ width: '100%', padding: '11px 14px', borderRadius: 10, border: '1px solid #D1D5DB', fontSize: '0.92rem', outline: 'none', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
                    Phone / WhatsApp Number *
                  </label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <div style={{ padding: '11px 12px', borderRadius: 10, border: '1px solid #D1D5DB', backgroundColor: '#F9FAFB', fontSize: '0.85rem', fontWeight: 700, color: '#111827', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center' }}>
                      IN +91
                    </div>
                    <input
                      type="tel"
                      required
                      value={linkForm.customerPhone}
                      onChange={e => setLinkForm({ ...linkForm, customerPhone: e.target.value })}
                      placeholder="10-digit mobile number"
                      style={{ flex: 1, minWidth: 0, padding: '11px 14px', borderRadius: 10, border: '1px solid #D1D5DB', fontSize: '0.92rem', outline: 'none', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
                    Email Address (Receives Receipt)
                  </label>
                  <input
                    type="email"
                    value={linkForm.customerEmail}
                    onChange={e => setLinkForm({ ...linkForm, customerEmail: e.target.value })}
                    placeholder="e.g. customer@gmail.com"
                    style={{ width: '100%', padding: '11px 14px', borderRadius: 10, border: '1px solid #D1D5DB', fontSize: '0.92rem', outline: 'none', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
                    Payment Purpose / Notes
                  </label>
                  <input
                    type="text"
                    value={linkForm.purpose}
                    onChange={e => setLinkForm({ ...linkForm, purpose: e.target.value })}
                    placeholder="e.g. Room Booking / Advance / Balance"
                    style={{ width: '100%', padding: '11px 14px', borderRadius: 10, border: '1px solid #D1D5DB', fontSize: '0.92rem', outline: 'none', boxSizing: 'border-box' }}
                  />
                </div>

                <button
                  type="submit"
                  disabled={creating}
                  style={{
                    marginTop: 6,
                    width: '100%',
                    padding: '13px 20px',
                    borderRadius: 10,
                    border: 'none',
                    background: 'linear-gradient(135deg, #D9B15E 0%, #C7993C 100%)',
                    color: '#111827',
                    fontSize: '0.95rem',
                    fontWeight: 800,
                    cursor: creating ? 'not-allowed' : 'pointer',
                    opacity: creating ? 0.7 : 1,
                    boxShadow: '0 4px 12px rgba(199, 153, 60, 0.35)'
                  }}
                >
                  {creating ? 'Generating...' : 'Generate Link ›'}
                </button>
              </form>
            </div>

            {/* Right Card: Generated Payment Links List */}
            <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', padding: 24, boxShadow: '0 4px 20px rgba(0,0,0,0.03)', minWidth: 0, boxSizing: 'border-box', overflow: 'hidden' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginBottom: 18 }}>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#111827' }}>Generated Payment Links</h3>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button
                    type="button"
                    onClick={handleDeleteAllPending}
                    disabled={deletingAllPending}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '7px 14px',
                      borderRadius: 8,
                      border: '1px solid #FECACA',
                      backgroundColor: '#FEF2F2',
                      color: '#DC2626',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: deletingAllPending ? 'not-allowed' : 'pointer',
                      opacity: deletingAllPending ? 0.7 : 1
                    }}
                  >
                    <Trash2 size={14} />
                    {deletingAllPending ? 'Deleting...' : 'Delete All Pending'}
                  </button>
                  <button
                    type="button"
                    onClick={fetchPaymentLinks}
                    disabled={loadingLinks}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '7px 14px',
                      borderRadius: 8,
                      border: '1px solid #D1D5DB',
                      backgroundColor: 'white',
                      color: '#1E3A8A',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      cursor: loadingLinks ? 'not-allowed' : 'pointer'
                    }}
                  >
                    <RotateCcw size={13} />
                    {loadingLinks ? 'Refreshing...' : 'Refresh'}
                  </button>
                </div>
              </div>

              {/* Search & Filter Row */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 18 }}>
                <div style={{ flex: 1, minWidth: 200, display: 'flex', alignItems: 'center', gap: 8, padding: '8px 12px', borderRadius: 8, border: '1px solid #D1D5DB', backgroundColor: '#FFFFFF' }}>
                  <Search size={15} color="#6B7280" />
                  <input
                    type="text"
                    value={linkSearch}
                    onChange={e => setLinkSearch(e.target.value)}
                    placeholder="Search name, phone, #ID, Txn ID..."
                    style={{ border: 'none', outline: 'none', width: '100%', fontSize: '0.86rem', color: '#111827' }}
                  />
                </div>
                <select
                  value={linkStatusFilter}
                  onChange={e => setLinkStatusFilter(e.target.value)}
                  style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid #D1D5DB', backgroundColor: 'white', fontSize: '0.86rem', fontWeight: 500, color: '#111827', outline: 'none' }}
                >
                  <option value="all">All Statuses</option>
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                  <option value="refunded">Refunded</option>
                </select>
                <select
                  value={linkSort}
                  onChange={e => setLinkSort(e.target.value)}
                  style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid #D1D5DB', backgroundColor: 'white', fontSize: '0.86rem', fontWeight: 500, color: '#111827', outline: 'none' }}
                >
                  <option value="newest">Newest First</option>
                  <option value="oldest">Oldest First</option>
                  <option value="amount_high">Highest Amount</option>
                  <option value="amount_low">Lowest Amount</option>
                </select>
              </div>

              {/* Stacked Payment Link Cards */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {filteredPaymentLinks.map(pl => {
                  const linkUrl = `${window.location.origin}/pay/${pl.id}`;
                  const isPaid = pl.status === 'Paid';
                  const isDeletable = ['pending', 'failed'].includes(String(pl.status || '').toLowerCase());
                  const isRefunded = pl.refundStatus === 'Refunded';
                  const isCopied = copiedId === pl.id;
                  const waUrl = buildWhatsAppShareUrl(pl, linkUrl);
                  let createdLabel = '';
                  if (pl.createdAt) {
                    try {
                      createdLabel = format(parseISO(pl.createdAt), 'd MMM, h:mm a');
                    } catch {
                      createdLabel = String(pl.createdAt);
                    }
                  }

                  return (
                    <div
                      key={pl.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 14,
                        padding: '16px 18px',
                        borderRadius: 12,
                        border: '1px solid #E5E7EB',
                        backgroundColor: '#FFFFFF',
                        boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 220 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
                          <span style={{ fontSize: '1.15rem', fontWeight: 800, color: '#111827' }}>
                            ₹{Number(pl.amount || 0).toFixed(2)}
                          </span>
                          {isRefunded ? (
                            <span style={{ padding: '2px 9px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.04em', backgroundColor: '#F5F3FF', color: '#7C3AED' }}>
                              REFUNDED
                            </span>
                          ) : isPaid ? (
                            <span style={{ padding: '2px 9px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.04em', backgroundColor: '#DCFCE7', color: '#15803D' }}>
                              PAID
                            </span>
                          ) : (
                            <span style={{ padding: '2px 9px', borderRadius: 20, fontSize: '0.7rem', fontWeight: 800, letterSpacing: '0.04em', backgroundColor: '#FEF3C7', color: '#B45309' }}>
                              PENDING
                            </span>
                          )}
                        </div>

                        <div style={{ fontSize: '0.88rem', color: '#374151', marginBottom: 2 }}>
                          <strong style={{ color: '#111827' }}>{pl.customerName}</strong>
                          {pl.customerPhone ? ` • ${pl.customerPhone}` : ''}
                        </div>

                        <div style={{ fontSize: '0.78rem', color: '#6B7280', lineHeight: 1.45 }}>
                          {pl.purpose && (
                            <span style={{ color: '#DC2626', fontWeight: 500 }}>{pl.purpose} • </span>
                          )}
                          <span style={{ fontFamily: 'monospace', color: '#6B7280' }}>#{pl.id}</span>
                          {createdLabel ? ` • ${createdLabel}` : ''}
                        </div>

                        {pl.txnId && (
                          <div style={{ fontSize: '0.78rem', color: '#DC2626', marginTop: 3, fontWeight: 600 }}>
                            Txn ID: <span style={{ color: '#111827', fontFamily: 'monospace' }}>{pl.txnId}</span>
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(linkUrl, pl.id)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '7px 12px',
                            borderRadius: 8,
                            border: isCopied ? '1px solid #86EFAC' : '1px solid #E5E7EB',
                            backgroundColor: isCopied ? '#ECFDF5' : '#F9FAFB',
                            color: isCopied ? '#15803D' : '#374151',
                            fontSize: '0.8rem',
                            fontWeight: 600,
                            cursor: 'pointer'
                          }}
                        >
                          {isCopied ? <Check size={13} /> : <Copy size={13} />}
                          {isCopied ? 'Copied' : 'Copy'}
                        </button>

                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            padding: '7px 12px',
                            borderRadius: 8,
                            border: '1px solid #BBF7D0',
                            backgroundColor: '#ECFDF5',
                            color: '#15803D',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            textDecoration: 'none'
                          }}
                        >
                          <Send size={13} />
                          WhatsApp
                        </a>

                        {!isPaid && (
                          <button
                            type="button"
                            onClick={() => handleSendPaymentLinkEmail(pl)}
                            disabled={sendingEmailLinkId === pl.id}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              padding: '7px 12px',
                              borderRadius: 8,
                              border: '1px solid #BFDBFE',
                              backgroundColor: '#EFF6FF',
                              color: '#1D4ED8',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                              cursor: sendingEmailLinkId === pl.id ? 'not-allowed' : 'pointer'
                            }}
                          >
                            <Mail size={13} />
                            {sendingEmailLinkId === pl.id ? 'Sending...' : 'Email'}
                          </button>
                        )}

                        <a
                          href={`/pay/${pl.id}`}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            padding: '7px 12px',
                            borderRadius: 8,
                            border: '1px solid #FDE68A',
                            backgroundColor: '#FFFBEB',
                            color: '#B45309',
                            fontSize: '0.8rem',
                            fontWeight: 700,
                            textDecoration: 'none'
                          }}
                        >
                          Open <ExternalLink size={12} />
                        </a>

                        {isPaid && !isRefunded ? (
                          <button
                            type="button"
                            onClick={() => handleOpenRefundModal(pl, 'link')}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              padding: '7px 12px',
                              borderRadius: 8,
                              border: '1px solid #FECACA',
                              backgroundColor: '#FEF2F2',
                              color: '#DC2626',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            <RotateCcw size={13} />
                            Refund
                          </button>
                        ) : isDeletable ? (
                          <button
                            type="button"
                            onClick={() => handleDeletePaymentLink(pl.id)}
                            disabled={deletingLinkId === pl.id}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 5,
                              padding: '7px 12px',
                              borderRadius: 8,
                              border: '1px solid #FECACA',
                              backgroundColor: '#FEF2F2',
                              color: '#DC2626',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                              cursor: deletingLinkId === pl.id ? 'not-allowed' : 'pointer'
                            }}
                          >
                            <Trash2 size={13} />
                            {deletingLinkId === pl.id ? '...' : 'Delete'}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}

                {filteredPaymentLinks.length === 0 && (
                  <div style={{ padding: '40px 20px', textAlign: 'center', color: '#6B7280', border: '1px dashed #D1D5DB', borderRadius: 12 }}>
                    {paymentLinks.length === 0
                      ? 'No payment links created yet. Use the form on the left to generate your first payment link.'
                      : 'No payment links match your search or filter.'}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Filter Toolbar */}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 20 }}>
            <select 
              value={filterHotel} 
              onChange={e => setFilterHotel(e.target.value)}
              style={{ padding: '9px 14px', borderRadius: 8, border: '1px solid #D1D5DB', backgroundColor: 'white', fontSize: '0.88rem', color: '#111827', fontWeight: 500, outline: 'none' }}
            >
              <option value="all">All Hotels</option>
              {properties.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>

            <select 
              value={filterMethod} 
              onChange={e => setFilterMethod(e.target.value)}
              style={{ padding: '9px 14px', borderRadius: 8, border: '1px solid #D1D5DB', backgroundColor: 'white', fontSize: '0.88rem', color: '#111827', fontWeight: 500, outline: 'none' }}
            >
              <option value="all">All Methods</option>
              <option value="online">Online Gateway</option>
              <option value="desk">Pay at Desk</option>
            </select>
          </div>

          {/* Metrics Row */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 20, marginBottom: 28 }}>
            <div style={{ backgroundColor: 'white', borderRadius: 12, padding: '20px 24px', border: '1px solid #E5E7EB', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Transaction Volume</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#111827', marginTop: 8 }}>₹{totalReceived.toLocaleString()}</div>
              <div style={{ fontSize: '0.8rem', color: '#059669', marginTop: 4 }}>Across {bookings.length} reservations</div>
            </div>

            <div style={{ backgroundColor: 'white', borderRadius: 12, padding: '20px 24px', border: '1px solid #E5E7EB', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Online Gateway</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#1E40AF', marginTop: 8 }}>{onlineTransactions.length}</div>
              <div style={{ fontSize: '0.8rem', color: '#6B7280', marginTop: 4 }}>UPI, Cards & Netbanking</div>
            </div>

            <div style={{ backgroundColor: 'white', borderRadius: 12, padding: '20px 24px', border: '1px solid #E5E7EB', boxShadow: '0 2px 8px rgba(0,0,0,0.02)' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#6B7280', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Front Desk Collection</div>
              <div style={{ fontSize: '1.75rem', fontWeight: 800, color: '#D97706', marginTop: 8 }}>{deskTransactions.length}</div>
              <div style={{ fontSize: '0.8rem', color: '#6B7280', marginTop: 4 }}>Pay upon check-in</div>
            </div>
          </div>
        </>
      )}

      {/* Main Transactions Table (only if on transactions tab) */}
      {activeSubTab === 'transactions' && (
      <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', overflow: 'hidden', boxShadow: '0 4px 16px rgba(0,0,0,0.02)' }}>
        <div className="admin-table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%' }}>
        <table className="mobile-card-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left' }}>
          <thead style={{ backgroundColor: '#F9FAFB' }}>
            <tr>
              <th style={thStyle}>Date & Time</th>
              <th style={thStyle}>Transaction / Order ID</th>
              <th style={thStyle}>Guest & Hotel</th>
              <th style={thStyle}>Amount</th>
              <th style={thStyle}>Payment Channel</th>
              <th style={thStyle}>Status</th>
              <th style={{ ...thStyle, textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredBookings.map((b, idx) => {
              let displayDate = '-';
              if (b.checkIn) {
                try {
                  displayDate = format(parseISO(b.checkIn), 'dd MMM yyyy, HH:mm');
                } catch (e) {
                  displayDate = b.checkIn;
                }
              }

              // Compute clean order reference (#PAID_HSR_008 / #UNPAID_HSR_008)
              const orderId = (() => {
                const id = b?.id;
                if (id == null || id === '') return `#UNPAID_HSH_${String(idx + 101)}`;
                const raw = String(id).replace(/^#/, '');
                const numPart = /^\d+$/.test(raw) ? raw.padStart(3, '0') : raw.substring(0, 8).toUpperCase();
                const status = String(b?.status || '').toLowerCase();
                const method = String(b?.paymentMethod || '').toLowerCase();
                const isPaid = !(status.includes('unpaid') || status.includes('pay at desk') || status.includes('pending')) &&
                  (status.includes('paid') || method.includes('online') || method.includes('icici') || method.includes('gateway') || method.includes('upi') || method.includes('card'));
                const lowerName = String(b?.hotelName || '').trim().toLowerCase();
                let propCode = 'HSH';
                if (lowerName.includes('residency')) propCode = 'HSR';
                else if (lowerName.includes('viceroy')) propCode = 'HSV';
                else if (lowerName.includes('inn')) propCode = 'HSI';
                else {
                  const words = lowerName.split(/\s+/).filter(Boolean);
                  propCode = words.length === 0 ? 'HSH' : (words.length === 1 ? words[0].slice(0, 3).toUpperCase() : words.map(w => w[0]).join('').slice(0, 4).toUpperCase());
                }
                return `#${isPaid ? 'PAID' : 'UNPAID'}_${propCode}_${numPart}`;
              })();

              return (
                <tr key={b.id || idx} style={{ borderBottom: idx === filteredBookings.length - 1 ? 'none' : '1px solid #E5E7EB' }}>
                  <td data-label="Date" style={{ ...tdStyle, color: '#4B5563', whiteSpace: 'nowrap' }}>
                    <div style={{ fontWeight: 500, color: '#111827', textAlign: 'right' }}>{displayDate}</div>
                    <div style={{ fontSize: '0.78rem', color: '#9CA3AF', textAlign: 'right' }}>Check-in Scheduled</div>
                  </td>
                  <td data-label="Order ID" style={tdStyle}>
                    <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#374151', fontSize: '0.88rem', backgroundColor: '#F3F4F6', padding: '3px 8px', borderRadius: 6 }}>
                      {orderId}
                    </span>
                  </td>
                  <td data-label="Guest & Hotel" style={tdStyle}>
                    <div style={{ fontWeight: 600, color: '#111827', textAlign: 'right' }}>{b.name || 'Guest'}</div>
                    <div style={{ fontSize: '0.8rem', color: '#6B7280', marginTop: 2, textAlign: 'right' }}>
                      {b.hotelName || 'Sabharwal Hotel'} {b.rooms ? `• ${b.rooms} Room(s)` : ''}
                    </div>
                  </td>
                  <td data-label="Amount" style={{ ...tdStyle, whiteSpace: 'nowrap' }}>
                    <span style={{ fontSize: '1.05rem', fontWeight: 700, color: '#111827' }}>
                      ₹{(b.amount || 0).toLocaleString()}
                    </span>
                  </td>
                  <td data-label="Channel" style={tdStyle}>
                    {getMethodBadge(b)}
                  </td>
                  <td data-label="Status" style={tdStyle}>
                    {getStatusBadge(b.status)}
                    {b.refundStatus && (
                      <div style={{ marginTop: 4 }}>
                        <span style={{ padding: '2px 8px', borderRadius: 12, fontSize: '0.7rem', fontWeight: 600, color: '#7C3AED', backgroundColor: '#F5F3FF', border: '1px solid #DDD6FE' }}>
                          Refund: ₹{Number(b.refundAmount || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="actions-cell" style={{ ...tdStyle, textAlign: 'right', whiteSpace: 'nowrap' }}>
                    {((b.paymentMethod || '').toLowerCase().includes('online') || b.txnId || b.iciciOrderId) && 
                     !b.status?.includes('Cancelled') && b.refundStatus !== 'Refunded' ? (
                      <button
                        onClick={() => handleOpenRefundModal(b, 'booking')}
                        title="Initiate refund via ICICI Orange PG"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          padding: '6px 12px',
                          borderRadius: 6,
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          backgroundColor: '#FEF2F2',
                          color: '#DC2626',
                          border: '1px solid #FECACA',
                          cursor: 'pointer'
                        }}
                      >
                        <RotateCcw size={13} />
                        Refund
                      </button>
                    ) : (
                      <span style={{ fontSize: '0.8rem', color: '#9CA3AF' }}>-</span>
                    )}
                  </td>
                </tr>
              );
            })}
            {filteredBookings.length === 0 && (
              <tr>
                <td colSpan="7" style={{ padding: '48px 24px', textAlign: 'center', color: '#6B7280' }}>
                  No payment transactions found matching the selected filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        </div>
      </div>
      )}

      {/* Create Payment Link Modal */}
      {showCreateModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ backgroundColor: 'white', borderRadius: 16, width: '100%', maxWidth: 480, overflow: 'hidden', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#111827' }}>Generate Payment Link</h3>
              <button onClick={() => setShowCreateModal(false)} style={{ background: 'none', border: 'none', color: '#6B7280', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateLink} style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>Guest / Customer Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Kumar"
                  value={linkForm.customerName}
                  onChange={e => setLinkForm({ ...linkForm, customerName: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.9rem', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>Phone Number</label>
                  <input
                    type="tel"
                    placeholder="e.g. 9876543210"
                    value={linkForm.customerPhone}
                    onChange={e => setLinkForm({ ...linkForm, customerPhone: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.9rem', boxSizing: 'border-box' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>Amount (₹) *</label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="e.g. 2500"
                    value={linkForm.amount}
                    onChange={e => setLinkForm({ ...linkForm, amount: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.9rem', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>Guest Email (Optional)</label>
                <input
                  type="email"
                  placeholder="e.g. guest@example.com"
                  value={linkForm.customerEmail}
                  onChange={e => setLinkForm({ ...linkForm, customerEmail: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.9rem', boxSizing: 'border-box' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>Associated Hotel</label>
                <select
                  value={linkForm.hotelId}
                  onChange={e => setLinkForm({ ...linkForm, hotelId: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.9rem', boxSizing: 'border-box', backgroundColor: 'white' }}
                >
                  {properties.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>Purpose / Notes</label>
                <input
                  type="text"
                  placeholder="e.g. Advance Room Booking / Banquet Hall Booking"
                  value={linkForm.purpose}
                  onChange={e => setLinkForm({ ...linkForm, purpose: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.9rem', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 12 }}>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  style={{ padding: '10px 18px', borderRadius: 8, border: '1px solid #D1D5DB', backgroundColor: 'white', color: '#374151', fontWeight: 600, cursor: 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  style={{ padding: '10px 20px', borderRadius: 8, border: 'none', backgroundColor: '#D97706', color: 'white', fontWeight: 600, cursor: creating ? 'not-allowed' : 'pointer' }}
                >
                  {creating ? 'Generating...' : 'Generate & Copy Link'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ICICI Bank Refund Modal */}
      {refundModal.open && refundModal.item && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ backgroundColor: 'white', borderRadius: 16, width: '100%', maxWidth: 460, overflow: 'hidden', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15)' }}>
            <div style={{ padding: '18px 22px', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#FEF2F2' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 36, height: 36, borderRadius: '50%', backgroundColor: '#FEE2E2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#DC2626' }}>
                  <RotateCcw size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#991B1B' }}>Initiate Online Refund</h3>
                  <div style={{ fontSize: '0.78rem', color: '#B91C1C' }}>ICICI Bank Orange PG Live Gateway</div>
                </div>
              </div>
              <button 
                onClick={() => setRefundModal({ open: false, item: null, type: 'link', amount: '', reason: '' })} 
                disabled={refunding}
                style={{ background: 'none', border: 'none', color: '#6B7280', cursor: 'pointer' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleProcessRefund} style={{ padding: 22, display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div style={{ padding: '12px 14px', borderRadius: 10, backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', display: 'flex', flexDirection: 'column', gap: 6, fontSize: '0.85rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#6B7280' }}>Reference:</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: 600, color: '#111827' }}>
                    {refundModal.item.id}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#6B7280' }}>Customer / Guest:</span>
                  <span style={{ fontWeight: 600, color: '#111827' }}>
                    {refundModal.item.customerName || refundModal.item.name || 'Guest'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#6B7280' }}>Original Paid Amount:</span>
                  <span style={{ fontWeight: 700, color: '#059669', fontSize: '0.95rem' }}>
                    ₹{Number(refundModal.item.amount || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                  Refund Amount (₹) *
                </label>
                <input
                  type="number"
                  required
                  step="0.01"
                  min="1"
                  max={refundModal.item.amount}
                  value={refundModal.amount}
                  onChange={e => setRefundModal({ ...refundModal, amount: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '1rem', fontWeight: 700, boxSizing: 'border-box' }}
                />
                <span style={{ fontSize: '0.75rem', color: '#6B7280', marginTop: 4, display: 'block' }}>
                  Max refundable: ₹{Number(refundModal.item.amount || 0).toLocaleString('en-IN')}
                </span>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                  Reason for Refund (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Customer requested cancellation / Date change"
                  value={refundModal.reason}
                  onChange={e => setRefundModal({ ...refundModal, reason: e.target.value })}
                  style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.9rem', boxSizing: 'border-box' }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8, padding: '10px 12px', backgroundColor: '#FEF3C7', borderRadius: 8, border: '1px solid #FDE68A' }}>
                <AlertTriangle size={18} color="#D97706" style={{ flexShrink: 0, marginTop: 2 }} />
                <span style={{ fontSize: '0.78rem', color: '#92400E', lineHeight: 1.4 }}>
                  This will immediately trigger an online refund through the ICICI Bank Orange PG API to the customer's original payment method.
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginTop: 4 }}>
                <button
                  type="button"
                  disabled={refunding}
                  onClick={() => setRefundModal({ open: false, item: null, type: 'link', amount: '', reason: '' })}
                  style={{ padding: '10px 18px', borderRadius: 8, border: '1px solid #D1D5DB', backgroundColor: 'white', color: '#374151', fontWeight: 600, cursor: refunding ? 'not-allowed' : 'pointer' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={refunding}
                  style={{ 
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '10px 20px', 
                    borderRadius: 8, 
                    border: 'none', 
                    backgroundColor: refunding ? '#9CA3AF' : '#DC2626', 
                    color: 'white', 
                    fontWeight: 600, 
                    cursor: refunding ? 'not-allowed' : 'pointer' 
                  }}
                >
                  {refunding ? (
                    <>Processing Refund...</>
                  ) : (
                    <>
                      <RotateCcw size={15} /> Confirm Refund
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

function ReportsView({ bookings, properties, rooms = [], inventoryAlerts = [] }) {
  const [selectedPropertyFilter, setSelectedPropertyFilter] = useState('all');
  const [dateRangeFilter, setDateRangeFilter] = useState('all'); // 'all' | 'this_month' | 'last_month' | 'this_year'

  // Filter bookings according to selections
  const filteredBookings = bookings.filter(b => {
    if (selectedPropertyFilter !== 'all' && b.hotelName !== selectedPropertyFilter && b.hotelId !== selectedPropertyFilter) {
      return false;
    }

    if (dateRangeFilter !== 'all' && b.checkIn) {
      const bDate = parseISO(b.checkIn);
      const now = new Date();
      if (dateRangeFilter === 'this_month') {
        if (bDate.getMonth() !== now.getMonth() || bDate.getFullYear() !== now.getFullYear()) return false;
      } else if (dateRangeFilter === 'last_month') {
        const lastMonth = now.getMonth() === 0 ? 11 : now.getMonth() - 1;
        const lastMonthYear = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
        if (bDate.getMonth() !== lastMonth || bDate.getFullYear() !== lastMonthYear) return false;
      } else if (dateRangeFilter === 'this_year') {
        if (bDate.getFullYear() !== now.getFullYear()) return false;
      }
    }

    return true;
  });

  // Calculate revenue per property
  const revenueByProperty = {};
  properties.forEach(p => {
    revenueByProperty[p.name] = 0;
  });
  
  let totalRevenue = 0;
  let totalRoomsBooked = 0;
  let confirmedCount = 0;

  filteredBookings.forEach(b => {
    if (b.status === 'Confirmed' || b.status === 'Checked In' || b.status === 'Completed') {
      const propName = b.hotelName || 'General';
      if (revenueByProperty[propName] !== undefined) {
        revenueByProperty[propName] += b.amount || 0;
      } else {
        revenueByProperty[propName] = b.amount || 0;
      }
      totalRevenue += b.amount || 0;
      totalRoomsBooked += (b.rooms || 1);
      confirmedCount += 1;
    }
  });

  const propertyData = Object.keys(revenueByProperty).map(name => ({
    name,
    revenue: revenueByProperty[name],
    percentage: totalRevenue > 0 ? (revenueByProperty[name] / totalRevenue) * 100 : 0
  })).sort((a, b) => b.revenue - a.revenue);

  // Helper to trigger styled Corporate Excel download
  const exportToExcel = async () => {
    try {
      await exportCorporateHotelExcel({
        bookings,
        properties,
        rooms,
        filterHotel: selectedPropertyFilter,
        filterDate: dateRangeFilter
      });
    } catch (err) {
      console.error("Failed to export Excel report:", err);
      alert("Encountered an issue exporting the report. Please try again.");
    }
  };

  return (
    <>
      {/* Top Header & Export Action */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16, marginBottom: 32 }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 700, color: '#111827', marginBottom: 4 }}>Financial Reports & Analytics</h1>
          <p style={{ color: '#6B7280', fontSize: '0.95rem', margin: 0 }}>Analyze revenue, booking trends, and export complete Excel spreadsheets.</p>
        </div>

        {/* Export Excel Button */}
        <button
          onClick={() => exportToExcel('full')}
          style={{
            backgroundColor: '#059669',
            color: 'white',
            padding: '12px 24px',
            borderRadius: 10,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontWeight: 600,
            fontSize: '0.95rem',
            border: 'none',
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(5, 150, 105, 0.25)',
            transition: 'all 0.15s ease'
          }}
          onMouseEnter={e => e.currentTarget.style.backgroundColor = '#047857'}
          onMouseLeave={e => e.currentTarget.style.backgroundColor = '#059669'}
        >
          <FileSpreadsheet size={18} /> Export Excel Report
        </button>
      </div>

      {/* Filter Control Bar */}
      <div style={{ backgroundColor: 'white', padding: '18px 24px', borderRadius: 16, border: '1px solid #E5E7EB', marginBottom: 32, display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', color: '#6B7280', marginBottom: 6 }}>Filter Property</label>
            <select
              value={selectedPropertyFilter}
              onChange={e => setSelectedPropertyFilter(e.target.value)}
              style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.9rem', color: '#111827', backgroundColor: '#F9FAFB', outline: 'none', cursor: 'pointer' }}
            >
              <option value="all">All Properties</option>
              {properties.map(p => (
                <option key={p.id} value={p.name}>{p.name}</option>
              ))}
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, textTransform: 'uppercase', color: '#6B7280', marginBottom: 6 }}>Time Period</label>
            <select
              value={dateRangeFilter}
              onChange={e => setDateRangeFilter(e.target.value)}
              style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.9rem', color: '#111827', backgroundColor: '#F9FAFB', outline: 'none', cursor: 'pointer' }}
            >
              <option value="all">All Time</option>
              <option value="this_month">This Month</option>
              <option value="last_month">Last Month</option>
              <option value="this_year">This Year</option>
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: '0.85rem', color: '#6B7280' }}>
            Showing <strong>{filteredBookings.length}</strong> bookings ({confirmedCount} confirmed)
          </span>
          {(selectedPropertyFilter !== 'all' || dateRangeFilter !== 'all') && (
            <button
              onClick={() => { setSelectedPropertyFilter('all'); setDateRangeFilter('all'); }}
              style={{ background: 'none', border: 'none', color: '#EF4444', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Metrics Row */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 20, marginBottom: 32 }}>
        <div style={{ backgroundColor: 'white', padding: 24, borderRadius: 16, border: '1px solid #E5E7EB', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#6B7280', marginBottom: 8, textTransform: 'uppercase' }}>Total Realized Revenue</div>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: '#10B981', lineHeight: 1 }}>₹{totalRevenue.toLocaleString()}</div>
          <div style={{ fontSize: '0.8rem', color: '#9CA3AF', marginTop: 8 }}>From confirmed & completed stays</div>
        </div>

        <div style={{ backgroundColor: 'white', padding: 24, borderRadius: 16, border: '1px solid #E5E7EB', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#6B7280', marginBottom: 8, textTransform: 'uppercase' }}>Total Rooms Booked</div>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: '#111827', lineHeight: 1 }}>{totalRoomsBooked}</div>
          <div style={{ fontSize: '0.8rem', color: '#9CA3AF', marginTop: 8 }}>Across all room categories</div>
        </div>

        <div style={{ backgroundColor: 'white', padding: 24, borderRadius: 16, border: '1px solid #E5E7EB', boxShadow: '0 2px 4px rgba(0,0,0,0.02)' }}>
          <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#6B7280', marginBottom: 8, textTransform: 'uppercase' }}>Active Hotel Portfolio</div>
          <div style={{ fontSize: '2rem', fontWeight: 700, color: '#3B82F6', lineHeight: 1 }}>{properties.length}</div>
          <div style={{ fontSize: '0.8rem', color: '#9CA3AF', marginTop: 8 }}>{rooms.length} room types configured</div>
        </div>
      </div>
      
      {/* Charts & Breakdown */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(450px, 1fr))', gap: 24, marginBottom: 32 }}>
        
        {/* Revenue by Property */}
        <div style={{ backgroundColor: 'white', padding: 32, borderRadius: 16, border: '1px solid #E5E7EB', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 600, color: '#111827', margin: 0 }}>Revenue Breakdown by Hotel</h3>
            <span style={{ fontSize: '1.1rem', fontWeight: 700, color: '#10B981' }}>₹{totalRevenue.toLocaleString()}</span>
          </div>
          
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 24 }}>
            {propertyData.map((prop, idx) => (
              <div key={idx}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.9rem', marginBottom: 8, fontWeight: 500, color: '#4B5563' }}>
                  <span>{prop.name}</span>
                  <span style={{ fontWeight: 600, color: '#111827' }}>₹{prop.revenue.toLocaleString()} ({prop.percentage.toFixed(1)}%)</span>
                </div>
                <div style={{ width: '100%', height: 12, backgroundColor: '#F3F4F6', borderRadius: 6, overflow: 'hidden' }}>
                  <div style={{ height: '100%', backgroundColor: '#0A192F', width: `${prop.percentage}%`, borderRadius: 6, transition: 'width 1s ease-out' }}></div>
                </div>
              </div>
            ))}
            {propertyData.length === 0 && (
               <div style={{ padding: 40, textAlign: 'center', color: '#9CA3AF' }}>No properties found</div>
            )}
          </div>
        </div>

        {/* Monthly Occupancy Trends */}
        <div style={{ backgroundColor: 'white', padding: 32, borderRadius: 16, border: '1px solid #E5E7EB', display: 'flex', flexDirection: 'column' }}>
          <div style={{ marginBottom: 24 }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 600, color: '#111827', margin: 0 }}>Monthly Occupancy Trends</h3>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: '#6B7280' }}>Based on recent confirmed reservations</p>
          </div>
          
          <div style={{ flex: 1, display: 'flex', alignItems: 'flex-end', gap: 12, height: 200, paddingBottom: 16, borderBottom: '1px solid #E5E7EB' }}>
            {[45, 60, 30, 75, 85, 50, 95].map((height, i) => (
              <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                <div style={{ width: '100%', height: `${height}%`, backgroundColor: i === 6 ? '#0A192F' : '#E5E7EB', borderRadius: '4px 4px 0 0', transition: 'height 1s ease-out' }}></div>
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12, fontSize: '0.75rem', color: '#6B7280', fontWeight: 500 }}>
            <span>Apr</span>
            <span>May</span>
            <span>Jun</span>
            <span>Jul</span>
            <span>Aug</span>
            <span>Sep</span>
            <span>Oct</span>
          </div>
        </div>

      </div>

      {/* Recent Transactions Preview Table with Export Action */}
      <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', overflow: 'hidden' }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#111827', margin: 0 }}>Recent Reservation Transactions</h3>
            <p style={{ fontSize: '0.85rem', color: '#6B7280', margin: '4px 0 0' }}>Included directly in the exported Excel workbook</p>
          </div>
          <button
            onClick={() => exportToExcel('full')}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 16px', borderRadius: 8, border: '1px solid #D1D5DB', backgroundColor: '#F9FAFB', color: '#374151', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer' }}
          >
            <Download size={15} /> Download Spreadsheet
          </button>
        </div>

        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.9rem' }}>
          <thead style={{ backgroundColor: '#F9FAFB' }}>
            <tr>
              <th style={{ ...thStyle, whiteSpace: 'nowrap' }}>Booking ID</th>
              <th style={thStyle}>Guest</th>
              <th style={thStyle}>Hotel</th>
              <th style={thStyle}>Dates</th>
              <th style={thStyle}>Rooms</th>
              <th style={thStyle}>Amount</th>
              <th style={thStyle}>Status</th>
            </tr>
          </thead>
          <tbody>
            {filteredBookings.slice(0, 10).map((b, idx) => (
              <tr key={b.id} style={{ borderBottom: idx === filteredBookings.slice(0, 10).length - 1 ? 'none' : '1px solid #E5E7EB' }}>
                <td style={{ ...tdStyle, color: '#6B7280', fontSize: '0.85rem' }}>#{b.id.toString().substring(0, 8)}</td>
                <td style={{ ...tdStyle, fontWeight: 500, color: '#111827' }}>{b.name}</td>
                <td style={{ ...tdStyle, color: '#4B5563' }}>{b.hotelName}</td>
                <td style={{ ...tdStyle, color: '#4B5563' }}>
                  {b.checkIn ? format(parseISO(b.checkIn), 'dd MMM') : '-'} to {b.checkOut ? format(parseISO(b.checkOut), 'dd MMM yyyy') : '-'}
                </td>
                <td style={{ ...tdStyle, color: '#4B5563' }}>{b.rooms || 1}</td>
                <td style={{ ...tdStyle, fontWeight: 600, color: '#111827' }}>₹{(b.amount || 0).toLocaleString()}</td>
                <td style={tdStyle}>
                  <span style={{
                    padding: '4px 10px', borderRadius: 20, fontSize: '0.75rem', fontWeight: 600,
                    color: b.status === 'Confirmed' ? '#10B981' : b.status === 'Checked In' ? '#3B82F6' : '#F59E0B',
                    backgroundColor: b.status === 'Confirmed' ? '#ECFDF5' : b.status === 'Checked In' ? '#EFF6FF' : '#FEF3C7'
                  }}>
                    {b.status || 'Confirmed'}
                  </span>
                </td>
              </tr>
            ))}
            {filteredBookings.length === 0 && (
              <tr>
                <td colSpan="7" style={{ padding: 40, textAlign: 'center', color: '#6B7280' }}>
                  No reservations found for the selected filter criteria.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

function OffersView() {
  const { offers, addOffer, removeOffer, toggleOfferStatus, offersEnabled, toggleOffers, properties = [] } = useHotels();
  const [showModal, setShowModal] = useState(false);
  const [offerForm, setOfferForm] = useState({
    title: '',
    description: '',
    code: '',
    endDate: '',
    propertyId: 'all',
    discountPercent: '10'
  });

  const handleAddOffer = (e) => {
    e.preventDefault();
    if (!offerForm.title || !offerForm.code) return;

    const selectedProp = properties.find(p => String(p.id) === String(offerForm.propertyId));
    const newOffer = {
      id: Date.now(),
      title: offerForm.title,
      description: offerForm.description,
      code: offerForm.code.trim().toUpperCase(),
      status: 'Active',
      endDate: offerForm.endDate,
      expires: offerForm.endDate || 'No Expiry',
      propertyId: offerForm.propertyId || 'all',
      propertyName: offerForm.propertyId === 'all' ? 'All Properties' : (selectedProp?.name || 'Selected Property'),
      discountPercent: Math.min(100, Math.max(1, Number(offerForm.discountPercent) || 10))
    };

    addOffer(newOffer);
    setShowModal(false);
    setOfferForm({
      title: '',
      description: '',
      code: '',
      endDate: '',
      propertyId: 'all',
      discountPercent: '10'
    });
  };

  const handleRemoveOffer = (id) => {
    if (window.confirm("Are you sure you want to delete this offer?")) {
      removeOffer(id);
    }
  };

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32 }}>
        <div>
          <h1 style={{ fontSize: '1.8rem', fontWeight: 600, color: '#111827', marginBottom: 4 }}>Offers & Packages</h1>
          <p style={{ color: '#6B7280', fontSize: '0.95rem' }}>Create promotional codes and holiday bundles.</p>
        </div>
        <div style={{ display: 'flex', gap: 16 }}>
          <button onClick={toggleOffers} style={{ backgroundColor: offersEnabled ? '#EF4444' : '#10B981', color: 'white', padding: '10px 20px', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500, fontSize: '0.95rem', cursor: 'pointer', border: 'none' }}>
            {offersEnabled ? 'Disable Offers Page' : 'Enable Offers Page'}
          </button>
          <button onClick={() => setShowModal(true)} style={{ backgroundColor: 'var(--primary)', color: 'white', padding: '10px 20px', borderRadius: 8, display: 'flex', alignItems: 'center', gap: 8, fontWeight: 500, fontSize: '0.95rem', cursor: 'pointer', border: 'none' }}>
            <Plus size={18} /> New Campaign
          </button>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24 }}>
        {offers.map(offer => (
          <div key={offer.id} style={{ backgroundColor: 'white', padding: 24, borderRadius: 16, border: '1px solid #E5E7EB', position: 'relative' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16, gap: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{
                  padding: '4px 12px',
                  backgroundColor: offer.status === 'Disabled' ? '#F3F4F6' : '#ECFDF5',
                  color: offer.status === 'Disabled' ? '#6B7280' : '#10B981',
                  borderRadius: 20,
                  fontSize: '0.75rem',
                  fontWeight: 600
                }}>{offer.status || 'Active'}</span>
                <span style={{ padding: '4px 10px', backgroundColor: '#EFF6FF', color: '#1D4ED8', borderRadius: 20, fontSize: '0.75rem', fontWeight: 600 }}>
                  {offer.propertyName || (offer.propertyId && offer.propertyId !== 'all' ? (properties.find(p => String(p.id) === String(offer.propertyId))?.name || 'Selected Property') : 'All Properties')}
                </span>
                {offer.discountPercent && (
                  <span style={{ padding: '4px 10px', backgroundColor: '#FEF3C7', color: '#B45309', borderRadius: 20, fontSize: '0.75rem', fontWeight: 700 }}>
                    {offer.discountPercent}% OFF
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ color: '#6B7280', fontSize: '0.85rem' }}>
                  {offer.endDate ? `Valid until ${offer.endDate}` : `Expires: ${offer.expires || 'No Expiry'}`}
                </span>
                <button
                  onClick={() => toggleOfferStatus(offer.id, offer.status === 'Disabled' ? 'Active' : 'Disabled')}
                  style={{
                    padding: '4px 10px',
                    borderRadius: 6,
                    border: '1px solid #D1D5DB',
                    backgroundColor: offer.status === 'Disabled' ? '#ECFDF5' : '#FEF2F2',
                    color: offer.status === 'Disabled' ? '#059669' : '#DC2626',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  {offer.status === 'Disabled' ? 'Enable' : 'Disable'}
                </button>
                <button onClick={() => handleRemoveOffer(offer.id)} style={{ background: 'none', border: 'none', color: '#EF4444', cursor: 'pointer', display: 'flex' }} title="Delete Offer">
                  <Trash2 size={16} />
                </button>
              </div>
            </div>
            <h3 style={{ fontSize: '1.2rem', margin: '0 0 8px' }}>{offer.title}</h3>
            <p style={{ color: '#6B7280', fontSize: '0.9rem', marginBottom: 16 }}>{offer.description}</p>
            <div style={{ padding: '12px', backgroundColor: '#F9FAFB', borderRadius: 8, fontFamily: 'monospace', textAlign: 'center', letterSpacing: 2, fontWeight: 600 }}>{offer.code}</div>
          </div>
        ))}
        {offers.length === 0 && (
          <div style={{ padding: 40, backgroundColor: 'white', borderRadius: 16, border: '1px dashed #D1D5DB', textAlign: 'center', gridColumn: '1 / -1' }}>
            <Tag size={48} color="#9CA3AF" style={{ marginBottom: 16 }} />
            <h3 style={{ margin: '0 0 8px' }}>No active offers</h3>
            <p style={{ color: '#6B7280', fontSize: '0.95rem' }}>Create a new campaign to boost your bookings.</p>
          </div>
        )}
      </div>

      {showModal && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(17, 24, 39, 0.6)', zIndex: 100, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ backgroundColor: 'white', width: '100%', maxWidth: 500, borderRadius: 16, overflow: 'hidden' }}>
            <div style={{ padding: '20px 24px', borderBottom: '1px solid #E5E7EB', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 600 }}>Create New Offer</h2>
              <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', cursor: 'pointer' }}><X size={20} /></button>
            </div>
            <form onSubmit={handleAddOffer} style={{ padding: 24 }}>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Campaign Title</label>
                <input type="text" value={offerForm.title} onChange={e => setOfferForm({...offerForm, title: e.target.value})} style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} placeholder="e.g. Winter Getaway 20" required />
              </div>
              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Description</label>
                <textarea value={offerForm.description} onChange={e => setOfferForm({...offerForm, description: e.target.value})} style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', minHeight: 80 }} placeholder="Briefly describe the offer..."></textarea>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20 }}>
                <div>
                  <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Applicable Property</label>
                  <select
                    value={offerForm.propertyId}
                    onChange={e => setOfferForm({ ...offerForm, propertyId: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', backgroundColor: 'white' }}
                  >
                    <option value="all">All Properties</option>
                    {properties.map(p => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Discount (%)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={offerForm.discountPercent}
                    onChange={e => setOfferForm({ ...offerForm, discountPercent: e.target.value })}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }}
                    placeholder="e.g. 20"
                    required
                  />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 32 }}>
                <div>
                  <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>Promo Code</label>
                  <input type="text" value={offerForm.code} onChange={e => setOfferForm({...offerForm, code: e.target.value})} style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', textTransform: 'uppercase' }} placeholder="e.g. WINTER20" required />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: 8, fontSize: '0.85rem', fontWeight: 500 }}>End Date</label>
                  <input
                    type="date"
                    value={offerForm.endDate}
                    min={new Date().toISOString().split('T')[0]}
                    onChange={e => setOfferForm({...offerForm, endDate: e.target.value})}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }}
                    required
                  />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
                <button type="button" onClick={() => setShowModal(false)} style={{ padding: '10px 20px', borderRadius: 8, border: '1px solid #D1D5DB', background: 'white', cursor: 'pointer' }}>Cancel</button>
                <button type="submit" style={{ padding: '10px 20px', borderRadius: 8, backgroundColor: 'var(--primary)', color: 'white', border: 'none', cursor: 'pointer' }}>Publish Offer</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

function AdminCredentialsForm() {
  const [form, setForm] = useState({
    currentUsername: 'admin',
    currentPassword: '',
    newUsername: '',
    newPassword: '',
    confirmPassword: ''
  });
  const [status, setStatus] = useState({ type: '', message: '' });
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (form.newPassword && form.newPassword !== form.confirmPassword) {
      return setStatus({ type: 'error', message: 'New passwords do not match' });
    }
    if (!form.currentPassword) {
      return setStatus({ type: 'error', message: 'Current password is required' });
    }

    setIsLoading(true);
    setStatus({ type: '', message: '' });

    try {
      const res = await fetch('/api/admin/credentials', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      
      if (data.success) {
        setStatus({ type: 'success', message: 'Credentials updated successfully. You will need to use these next time you log in.' });
        setForm({ ...form, currentUsername: form.newUsername || form.currentUsername, currentPassword: '', newUsername: '', newPassword: '', confirmPassword: '' });
      } else {
        setStatus({ type: 'error', message: data.error || 'Failed to update credentials' });
      }
    } catch (err) {
      setStatus({ type: 'error', message: 'Failed to connect to server' });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', padding: 32 }}>
      <h3 style={{ fontSize: '1.2rem', fontWeight: 600, color: '#111827', marginBottom: 24 }}>Admin Credentials</h3>
      
      {status.message && (
        <div style={{ backgroundColor: status.type === 'error' ? '#FEE2E2' : '#D1FAE5', color: status.type === 'error' ? '#B91C1C' : '#065F46', padding: '12px 16px', borderRadius: 8, fontSize: '0.875rem', marginBottom: 20 }}>
          {status.message}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        <div style={{ marginBottom: 20 }}>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 8 }}>Current Username</label>
          <input type="text" value={form.currentUsername} onChange={e => setForm({...form, currentUsername: e.target.value})} required style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} />
        </div>
        
        <div style={{ marginBottom: 20 }}>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 8 }}>Current Password (Required)</label>
          <input type="password" value={form.currentPassword} onChange={e => setForm({...form, currentPassword: e.target.value})} required style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} />
        </div>

        <div style={{ height: 1, backgroundColor: '#E5E7EB', margin: '24px 0' }}></div>

        <div style={{ marginBottom: 20 }}>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 8 }}>New Username (Optional)</label>
          <input type="text" value={form.newUsername} onChange={e => setForm({...form, newUsername: e.target.value})} placeholder="Leave blank to keep current" style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} />
        </div>

        <div style={{ marginBottom: 20 }}>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 8 }}>New Password (Optional)</label>
          <input type="password" value={form.newPassword} onChange={e => setForm({...form, newPassword: e.target.value})} placeholder="Leave blank to keep current" style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} />
        </div>

        <div style={{ marginBottom: 24 }}>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 8 }}>Confirm New Password</label>
          <input type="password" value={form.confirmPassword} onChange={e => setForm({...form, confirmPassword: e.target.value})} disabled={!form.newPassword} required={!!form.newPassword} style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', backgroundColor: !form.newPassword ? '#F3F4F6' : 'white' }} />
        </div>

        <button type="submit" disabled={isLoading} style={{ backgroundColor: '#EF4444', color: 'white', padding: '10px 24px', border: 'none', borderRadius: 8, fontWeight: 500, cursor: isLoading ? 'not-allowed' : 'pointer', opacity: isLoading ? 0.7 : 1 }}>
          {isLoading ? 'Updating...' : 'Update Credentials'}
        </button>
      </form>
    </div>
  );
}

function StorageStatusCard() {
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/debug-storage')
      .then(r => r.json())
      .then(d => { setInfo(d); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const isPersistent = info?.envDATA_DIR || (info?.dbPath && info.dbPath.startsWith('/data'));

  return (
    <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', padding: 32, marginBottom: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <div>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 600, color: '#111827', margin: 0 }}>
            Deployment Data Persistence
          </h3>
          <p style={{ color: '#6B7280', fontSize: '0.85rem', marginTop: 4 }}>
            Status of permanent storage for hotel updates, photos, and bookings across redeployments.
          </p>
        </div>
        <span style={{ 
          padding: '6px 14px', 
          borderRadius: 20, 
          fontSize: '0.82rem', 
          fontWeight: 600,
          backgroundColor: isPersistent ? '#ECFDF5' : '#FEF3C7',
          color: isPersistent ? '#065F46' : '#92400E',
          display: 'flex',
          alignItems: 'center',
          gap: 6
        }}>
          {isPersistent ? '✓ Permanent Disk Active' : '⚠ Ephemeral Disk (Render Disk Not Attached)'}
        </span>
      </div>

      <div style={{ backgroundColor: '#F9FAFB', borderRadius: 10, padding: 16, border: '1px solid #E5E7EB', fontSize: '0.85rem', color: '#4B5563', lineHeight: 1.6 }}>
        {isPersistent ? (
          <div>
            <strong style={{ color: '#065F46' }}>Persistent Storage Configured:</strong>
            <p style={{ margin: '4px 0 0' }}>
              Database path: <code style={{ backgroundColor: '#EEF2FF', padding: '2px 6px', borderRadius: 4 }}>{info?.dbPath}</code><br/>
              Uploads directory: <code style={{ backgroundColor: '#EEF2FF', padding: '2px 6px', borderRadius: 4 }}>{info?.uploadsDir}</code><br/>
              All edits to properties, rooms, bookings, and locations remain permanent across every Git push and redeployment.
            </p>
          </div>
        ) : (
          <div>
            <strong style={{ color: '#92400E' }}>Why locations or edits reset without a Persistent Disk:</strong>
            <p style={{ margin: '4px 0 8px' }}>
              Render/cloud containers destroy their filesystem on every code push unless a Persistent Disk is attached. Any edits you make in the dashboard are written to the container's temporary disk. When you push to Git, Render starts a fresh container with the files from Git, discarding temporary changes.
            </p>
            <strong style={{ color: '#111827' }}>How to make all dashboard edits permanent forever:</strong>
            <ol style={{ margin: '6px 0 0', paddingLeft: 20 }}>
              <li>Go to your Render Dashboard &rarr; Your Web Service &rarr; <strong>Disks</strong> &rarr; <strong>Add Disk</strong>.</li>
              <li>Set <strong>Mount Path</strong> to: <code style={{ backgroundColor: '#E0E7FF', padding: '2px 6px', borderRadius: 4, fontWeight: 600 }}>/data</code> (Size: 1 GB is plenty).</li>
              <li>Or under <strong>Environment</strong>, add variable <code style={{ backgroundColor: '#E0E7FF', padding: '2px 6px', borderRadius: 4, fontWeight: 600 }}>DATA_DIR=/data</code>.</li>
            </ol>
            <p style={{ margin: '8px 0 0', fontSize: '0.8rem', color: '#6B7280' }}>
              Once attached, the server automatically saves everything into <code style={{ backgroundColor: '#E5E7EB', padding: '2px 5px', borderRadius: 4 }}>/data/database.sqlite</code> so redeployments never wipe your edits.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function SettingsView() {
  const { taxRate, updateTaxRate, bookingPolicies, updateBookingPolicies } = useHotels();
  const [localTaxRate, setLocalTaxRate] = useState(taxRate);
  
  const [localPolicies, setLocalPolicies] = useState({
    guestCanCancel: bookingPolicies?.guestCanCancel ?? true,
    guestCanReschedule: bookingPolicies?.guestCanReschedule ?? true,
    cancellationNoticeHours: bookingPolicies?.cancellationNoticeHours ?? 24,
    rescheduleNoticeHours: bookingPolicies?.rescheduleNoticeHours ?? 24
  });

  const [policySaved, setPolicySaved] = useState(false);

  useEffect(() => {
    if (bookingPolicies) {
      setLocalPolicies({
        guestCanCancel: bookingPolicies.guestCanCancel ?? true,
        guestCanReschedule: bookingPolicies.guestCanReschedule ?? true,
        cancellationNoticeHours: bookingPolicies.cancellationNoticeHours ?? 24,
        rescheduleNoticeHours: bookingPolicies.rescheduleNoticeHours ?? 24
      });
    }
  }, [bookingPolicies]);

  const handleSave = () => {
    updateTaxRate(localTaxRate);
    alert('General settings saved successfully!');
  };

  const handleSavePolicies = async () => {
    await updateBookingPolicies(localPolicies);
    setPolicySaved(true);
    setTimeout(() => setPolicySaved(false), 3000);
  };

  return (
    <>
      <div style={{ marginBottom: 32 }}>
        <h1 style={{ fontSize: '1.8rem', fontWeight: 600, color: '#111827', marginBottom: 4 }}>System Settings</h1>
        <p style={{ color: '#6B7280', fontSize: '0.95rem' }}>Configure global application preferences, taxes, and guest self-service policies.</p>
      </div>

      <StorageStatusCard />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: 32 }}>
        {/* General Settings */}
        <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', padding: 32 }}>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 600, color: '#111827', marginBottom: 24 }}>General Settings</h3>
          <div style={{ marginBottom: 24 }}>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 8 }}>Company Name</label>
            <input type="text" defaultValue="Sabharwal Hospitality" style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} />
          </div>
          <div style={{ marginBottom: 24 }}>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 8 }}>Default Currency</label>
            <select style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }}>
              <option>INR (₹)</option>
              <option>USD ($)</option>
            </select>
          </div>
          <div style={{ marginBottom: 32 }}>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 8 }}>Tax & Fee Rate (%)</label>
            <input type="number" step="0.1" value={localTaxRate} onChange={e => setLocalTaxRate(parseFloat(e.target.value) || 0)} style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }} />
          </div>
          <button onClick={handleSave} style={{ backgroundColor: '#0A192F', color: 'white', padding: '10px 24px', border: 'none', borderRadius: 8, fontWeight: 500, cursor: 'pointer' }}>Save General Settings</button>
        </div>

        {/* Guest Booking Policies */}
        <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', padding: 32 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
            <div>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 600, color: '#111827', margin: 0 }}>Guest Booking Policies</h3>
              <p style={{ color: '#6B7280', fontSize: '0.85rem', marginTop: 4 }}>Control guest permissions for cancelling & rescheduling stays.</p>
            </div>
            <div style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: '#EFF6FF', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#2563EB' }}>
              <Clock size={20} />
            </div>
          </div>

          {policySaved && (
            <div style={{ padding: '10px 14px', borderRadius: 8, backgroundColor: '#ECFDF5', color: '#065F46', marginBottom: 20, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: 8 }}>
              <CheckCircle size={16} /> Policies updated and saved successfully!
            </div>
          )}

          {/* Cancellation Control */}
          <div style={{ padding: '16px', borderRadius: 12, backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', marginBottom: 20 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <div>
                <span style={{ fontWeight: 600, color: '#111827', fontSize: '0.95rem' }}>Allow Online Cancellations</span>
                <p style={{ margin: 0, fontSize: '0.8rem', color: '#6B7280' }}>Show "Cancel Stay" button to guests in their dashboard</p>
              </div>
              <label style={{ position: 'relative', display: 'inline-block', width: 44, height: 24, cursor: 'pointer' }}>
                <input 
                  type="checkbox" 
                  checked={localPolicies.guestCanCancel}
                  onChange={e => setLocalPolicies(prev => ({ ...prev, guestCanCancel: e.target.checked }))}
                  style={{ opacity: 0, width: 0, height: 0 }}
                />
                <span style={{
                  position: 'absolute', cursor: 'pointer', top: 0, left: 0, right: 0, bottom: 0,
                  backgroundColor: localPolicies.guestCanCancel ? '#10B981' : '#D1D5DB',
                  borderRadius: 24, transition: '.3s'
                }}>
                  <span style={{
                    position: 'absolute', content: '""', height: 18, width: 18, left: 3, bottom: 3,
                    backgroundColor: 'white', borderRadius: '50%', transition: '.3s',
                    transform: localPolicies.guestCanCancel ? 'translateX(20px)' : 'translateX(0)'
                  }} />
                </span>
              </label>
            </div>

            {localPolicies.guestCanCancel && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #E5E7EB' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                  Prior Cancellation Notice Window (Hours before Check-in)
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <input 
                    type="number" 
                    min="0"
                    step="1"
                    value={localPolicies.cancellationNoticeHours}
                    onChange={e => setLocalPolicies(prev => ({ ...prev, cancellationNoticeHours: Math.max(0, parseInt(e.target.value) || 0) }))}
                    style={{ width: '110px', padding: '8px 12px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.95rem' }}
                  />
                  <span style={{ fontSize: '0.85rem', color: '#6B7280' }}>
                    hours before check-in ({Math.floor(localPolicies.cancellationNoticeHours / 24)}d {localPolicies.cancellationNoticeHours % 24}h)
                  </span>
                </div>
                <p style={{ margin: '6px 0 0', fontSize: '0.78rem', color: '#9CA3AF' }}>
                  Guests can only self-cancel if check-in is at least {localPolicies.cancellationNoticeHours} hours away.
                </p>
              </div>
            )}
          </div>

          {/* Reschedule Control */}
          <div style={{ padding: '16px', borderRadius: 12, backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', marginBottom: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <div>
                <span style={{ fontWeight: 600, color: '#111827', fontSize: '0.95rem' }}>Allow Changing Dates</span>
                <p style={{ margin: 0, fontSize: '0.8rem', color: '#6B7280' }}>Show "Change Dates" button to guests in their dashboard</p>
              </div>
              <label style={{ position: 'relative', display: 'inline-block', width: 44, height: 24, cursor: 'pointer' }}>
                <input 
                  type="checkbox" 
                  checked={localPolicies.guestCanReschedule}
                  onChange={e => setLocalPolicies(prev => ({ ...prev, guestCanReschedule: e.target.checked }))}
                  style={{ opacity: 0, width: 0, height: 0 }}
                />
                <span style={{
                  position: 'absolute', cursor: 'pointer', top: 0, left: 0, right: 0, bottom: 0,
                  backgroundColor: localPolicies.guestCanReschedule ? '#10B981' : '#D1D5DB',
                  borderRadius: 24, transition: '.3s'
                }}>
                  <span style={{
                    position: 'absolute', content: '""', height: 18, width: 18, left: 3, bottom: 3,
                    backgroundColor: 'white', borderRadius: '50%', transition: '.3s',
                    transform: localPolicies.guestCanReschedule ? 'translateX(20px)' : 'translateX(0)'
                  }} />
                </span>
              </label>
            </div>

            {localPolicies.guestCanReschedule && (
              <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid #E5E7EB' }}>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>
                  Prior Date Change Notice Window (Hours before Check-in)
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <input 
                    type="number" 
                    min="0"
                    step="1"
                    value={localPolicies.rescheduleNoticeHours}
                    onChange={e => setLocalPolicies(prev => ({ ...prev, rescheduleNoticeHours: Math.max(0, parseInt(e.target.value) || 0) }))}
                    style={{ width: '110px', padding: '8px 12px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.95rem' }}
                  />
                  <span style={{ fontSize: '0.85rem', color: '#6B7280' }}>
                    hours before check-in ({Math.floor(localPolicies.rescheduleNoticeHours / 24)}d {localPolicies.rescheduleNoticeHours % 24}h)
                  </span>
                </div>
                <p style={{ margin: '6px 0 0', fontSize: '0.78rem', color: '#9CA3AF' }}>
                  Guests can only reschedule if check-in is at least {localPolicies.rescheduleNoticeHours} hours away.
                </p>
              </div>
            )}
          </div>

          <button onClick={handleSavePolicies} style={{ backgroundColor: '#2563EB', color: 'white', padding: '10px 24px', border: 'none', borderRadius: 8, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
            Save Booking Policies
          </button>
        </div>

        <PaymentGatewaySettings />

        <EmailNotificationSettings />

        <PasswordResetAlertSettings />

        <WhatsAppNotificationSettings />

        <AdminCredentialsForm />
      </div>
    </>
  );
}

function PaymentGatewaySettings() {
  const { paymentSettings, updatePaymentSettings } = useHotels();
  const [localSettings, setLocalSettings] = useState({
    enableOnlinePayment: paymentSettings?.enableOnlinePayment ?? true,
    enablePayAtDesk: paymentSettings?.enablePayAtDesk ?? true
  });
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (paymentSettings) {
      setLocalSettings({
        enableOnlinePayment: paymentSettings.enableOnlinePayment ?? true,
        enablePayAtDesk: paymentSettings.enablePayAtDesk ?? true
      });
    }
  }, [paymentSettings]);

  const handleSave = async () => {
    if (!localSettings.enableOnlinePayment && !localSettings.enablePayAtDesk) {
      return alert("At least one payment option must remain enabled for guests to complete booking.");
    }
    await updatePaymentSettings(localSettings);
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 600, color: '#111827', margin: 0 }}>Payment Gateway Visibility</h3>
          <p style={{ color: '#6B7280', fontSize: '0.85rem', marginTop: 4 }}>
            Choose which payment options are presented to guests on the checkout page.
          </p>
        </div>
        <div style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: '#FEF3C7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#D97706' }}>
          <CreditCard size={20} />
        </div>
      </div>

      {saved && (
        <div style={{ padding: '10px 14px', borderRadius: 8, backgroundColor: '#ECFDF5', color: '#065F46', marginBottom: 20, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle size={16} /> Payment gateway visibility updated!
        </div>
      )}

      {/* Pay Online Gateway Toggle */}
      <div style={{ padding: '16px', borderRadius: 12, backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontWeight: 600, color: '#111827', fontSize: '0.95rem' }}>Pay Online (Cards, UPI, Netbanking)</span>
              <span style={{ fontSize: '0.72rem', backgroundColor: '#EFF6FF', color: '#1D4ED8', padding: '2px 8px', borderRadius: 12, fontWeight: 600 }}>ICICI / Razorpay</span>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#6B7280' }}>
              Allow guests to pay securely online prior to check-in
            </p>
          </div>
          <label style={{ position: 'relative', display: 'inline-block', width: 44, height: 24, cursor: 'pointer' }}>
            <input 
              type="checkbox" 
              checked={localSettings.enableOnlinePayment}
              onChange={e => setLocalSettings(prev => ({ ...prev, enableOnlinePayment: e.target.checked }))}
              style={{ opacity: 0, width: 0, height: 0 }}
            />
            <span style={{
              position: 'absolute', cursor: 'pointer', top: 0, left: 0, right: 0, bottom: 0,
              backgroundColor: localSettings.enableOnlinePayment ? '#10B981' : '#D1D5DB',
              borderRadius: 24, transition: '.3s'
            }}>
              <span style={{
                position: 'absolute', content: '""', height: 18, width: 18, left: 3, bottom: 3,
                backgroundColor: 'white', borderRadius: '50%', transition: '.3s',
                transform: localSettings.enableOnlinePayment ? 'translateX(20px)' : 'translateX(0)'
              }} />
            </span>
          </label>
        </div>
      </div>

      {/* Pay at Desk Toggle */}
      <div style={{ padding: '16px', borderRadius: 12, backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontWeight: 600, color: '#111827', fontSize: '0.95rem' }}>Pay at Desk</span>
              <span style={{ fontSize: '0.72rem', backgroundColor: '#ECFDF5', color: '#047857', padding: '2px 8px', borderRadius: 12, fontWeight: 600 }}>Front Desk</span>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: '0.8rem', color: '#6B7280' }}>
              Allow guests to reserve without paying upfront and pay upon arrival
            </p>
          </div>
          <label style={{ position: 'relative', display: 'inline-block', width: 44, height: 24, cursor: 'pointer' }}>
            <input 
              type="checkbox" 
              checked={localSettings.enablePayAtDesk}
              onChange={e => setLocalSettings(prev => ({ ...prev, enablePayAtDesk: e.target.checked }))}
              style={{ opacity: 0, width: 0, height: 0 }}
            />
            <span style={{
              position: 'absolute', cursor: 'pointer', top: 0, left: 0, right: 0, bottom: 0,
              backgroundColor: localSettings.enablePayAtDesk ? '#10B981' : '#D1D5DB',
              borderRadius: 24, transition: '.3s'
            }}>
              <span style={{
                position: 'absolute', content: '""', height: 18, width: 18, left: 3, bottom: 3,
                backgroundColor: 'white', borderRadius: '50%', transition: '.3s',
                transform: localSettings.enablePayAtDesk ? 'translateX(20px)' : 'translateX(0)'
              }} />
            </span>
          </label>
        </div>
      </div>

      <button onClick={handleSave} style={{ backgroundColor: '#0A192F', color: 'white', padding: '10px 24px', border: 'none', borderRadius: 8, fontWeight: 600, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 8 }}>
        Save Payment Visibility Settings
      </button>
    </div>
  );
}

function EmailNotificationSettings() {
  const [smtpConfig, setSmtpConfig] = useState({
    smtpUser: '',
    smtpPass: '',
    smtpFromName: 'Hotel Sabharwal Hospitality',
    smtpHost: 'smtp.gmail.com',
    smtpPort: '465',
    bookingNotificationEmail: ''
  });
  const [saved, setSaved] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [testStatus, setTestStatus] = useState({ loading: false, msg: '', type: '' });

  useEffect(() => {
    fetch('/api/settings')
      .then(r => r.json())
      .then(data => {
        if (data) {
          setSmtpConfig(prev => ({
            smtpUser: data.smtpUser || '',
            smtpPass: data.smtpPass || '',
            smtpFromName: data.smtpFromName || 'Hotel Sabharwal Hospitality',
            smtpHost: data.smtpHost || 'smtp.gmail.com',
            smtpPort: data.smtpPort || '465',
            bookingNotificationEmail: data.bookingNotificationEmail || ''
          }));
        }
      })
      .catch(err => console.error("Failed to load email settings:", err));
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await Promise.all([
        fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: 'smtpUser', value: smtpConfig.smtpUser })
        }),
        fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: 'smtpPass', value: smtpConfig.smtpPass })
        }),
        fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: 'smtpFromName', value: smtpConfig.smtpFromName })
        }),
        fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: 'smtpHost', value: smtpConfig.smtpHost })
        }),
        fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: 'smtpPort', value: smtpConfig.smtpPort })
        }),
        fetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ key: 'bookingNotificationEmail', value: (smtpConfig.bookingNotificationEmail || '').trim() })
        })
      ]);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      alert("Failed to save email settings");
    }
  };

  const handleSendTestEmail = async () => {
    if (!testEmail) {
      return alert("Please enter an email address to send the test confirmation to.");
    }
    setTestStatus({ loading: true, msg: 'Sending test email...', type: 'info' });
    try {
      const res = await fetch('/api/email/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ testEmail })
      });
      const data = await res.json();
      if (data.success) {
        setTestStatus({ loading: false, msg: data.message, type: 'success' });
      } else {
        setTestStatus({ loading: false, msg: data.error || 'Failed to send test email.', type: 'error' });
      }
    } catch (err) {
      setTestStatus({ loading: false, msg: 'Error connecting to email service.', type: 'error' });
    }
  };

  return (
    <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 600, color: '#111827', margin: 0 }}>Guest Booking Email Confirmation</h3>
          <p style={{ color: '#6B7280', fontSize: '0.85rem', marginTop: 4 }}>Automatically dispatch booking confirmations to guests upon reservation.</p>
        </div>
        <div style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: '#ECFDF5', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10B981' }}>
          <Mail size={20} />
        </div>
      </div>

      {saved && (
        <div style={{ padding: '10px 14px', borderRadius: 8, backgroundColor: '#ECFDF5', color: '#065F46', marginBottom: 20, fontSize: '0.85rem', display: 'flex', alignItems: 'center', gap: 8 }}>
          <CheckCircle size={16} /> Email settings saved successfully!
        </div>
      )}

      <form onSubmit={handleSave}>
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>
            Sender Display Name
          </label>
          <input 
            type="text" 
            value={smtpConfig.smtpFromName} 
            onChange={e => setSmtpConfig(prev => ({ ...prev, smtpFromName: e.target.value }))}
            placeholder="Hotel Sabharwal Hospitality" 
            style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }}
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>
            Gmail / Sender Email Address
          </label>
          <input 
            type="email" 
            value={smtpConfig.smtpUser} 
            onChange={e => setSmtpConfig(prev => ({ ...prev, smtpUser: e.target.value }))}
            placeholder="yourhotel@gmail.com" 
            style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }}
          />
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>
            Gmail 16-Character App Password
          </label>
          <input 
            type="password" 
            value={smtpConfig.smtpPass} 
            onChange={e => setSmtpConfig(prev => ({ ...prev, smtpPass: e.target.value }))}
            placeholder="xxxx xxxx xxxx xxxx" 
            style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB' }}
          />
          <p style={{ margin: '6px 0 0', fontSize: '0.78rem', color: '#6B7280' }}>
            Tip: Generate via Google Account → Security → 2-Step Verification → App Passwords.
          </p>
        </div>

        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>
            Booking Confirmation Copy Email(s)
          </label>
          <input 
            type="text" 
            value={smtpConfig.bookingNotificationEmail} 
            onChange={e => setSmtpConfig(prev => ({ ...prev, bookingNotificationEmail: e.target.value }))}
            placeholder="reservations@hotelsabharwal.com (comma-separated for multiple)" 
            style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', boxSizing: 'border-box' }}
          />
          <p style={{ margin: '6px 0 0', fontSize: '0.78rem', color: '#6B7280' }}>
            Every new booking confirmation (online or pay at desk) will automatically send a copy to this email (or set <code>BOOKING_NOTIFICATION_EMAIL</code> env var).
          </p>
        </div>

        <button 
          type="submit" 
          style={{ backgroundColor: '#0A192F', color: 'white', padding: '10px 24px', border: 'none', borderRadius: 8, fontWeight: 500, cursor: 'pointer', marginBottom: 24 }}
        >
          Save Email Configuration
        </button>
      </form>

      {/* Test Email Section */}
      <div style={{ paddingTop: 20, borderTop: '1px solid #E5E7EB' }}>
        <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#374151', marginBottom: 6 }}>
          Send Test Email
        </label>
        <div style={{ display: 'flex', gap: 10 }}>
          <input 
            type="email" 
            value={testEmail} 
            onChange={e => setTestEmail(e.target.value)} 
            placeholder="Enter your email to test" 
            style={{ flex: 1, padding: '9px 12px', borderRadius: 8, border: '1px solid #D1D5DB', fontSize: '0.9rem' }}
          />
          <button 
            type="button" 
            onClick={handleSendTestEmail} 
            disabled={testStatus.loading}
            style={{ 
              backgroundColor: '#10B981', 
              color: 'white', 
              padding: '9px 16px', 
              border: 'none', 
              borderRadius: 8, 
              fontWeight: 500, 
              cursor: testStatus.loading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 6
            }}
          >
            <Send size={15} /> {testStatus.loading ? 'Sending...' : 'Test Send'}
          </button>
        </div>
        {testStatus.msg && (
          <div style={{ 
            marginTop: 10, 
            padding: '8px 12px', 
            borderRadius: 6, 
            fontSize: '0.82rem',
            backgroundColor: testStatus.type === 'success' ? '#ECFDF5' : testStatus.type === 'error' ? '#FEE2E2' : '#EFF6FF',
            color: testStatus.type === 'success' ? '#065F46' : testStatus.type === 'error' ? '#991B1B' : '#1E40AF'
          }}>
            {testStatus.msg}
          </div>
        )}
      </div>
    </div>
  );
}

// -------------------------------------------------------------
// Subcomponents & Styles
// -------------------------------------------------------------

const NavItem = ({ icon, label, active, onClick }) => (
  <div onClick={onClick} style={{ 
    display: 'flex', alignItems: 'center', gap: 14, padding: '12px 16px', borderRadius: 8, 
    cursor: 'pointer', transition: 'all 0.2s',
    backgroundColor: active ? 'rgba(255,255,255,0.1)' : 'transparent',
    color: active ? 'white' : '#9CA3AF',
    fontWeight: active ? 500 : 400
  }}>
    {icon}
    <span style={{ fontSize: '0.95rem' }}>{label}</span>
  </div>
);

const MetricCard = ({ icon, bg, title, value }) => (
  <div style={{ flex: 1, backgroundColor: 'white', padding: 24, borderRadius: 16, boxShadow: '0 4px 20px rgba(0,0,0,0.03)' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
      <div style={{ width: 56, height: 56, borderRadius: 12, backgroundColor: bg, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {icon}
      </div>
      <div>
        <div style={{ fontSize: '0.9rem', color: '#6B7280', fontWeight: 500, marginBottom: 4 }}>{title}</div>
        <div style={{ fontSize: '1.8rem', fontWeight: 700, color: '#111827', marginBottom: 4, lineHeight: 1 }}>{value}</div>
      </div>
    </div>
  </div>
);

const DashboardCard = ({ title, action, onAction, children }) => (
  <div style={{ backgroundColor: 'white', borderRadius: 16, padding: '24px', boxShadow: '0 4px 20px rgba(0,0,0,0.03)', display: 'flex', flexDirection: 'column' }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
      <h3 style={{ fontSize: '1.1rem', fontWeight: 600, color: '#111827', margin: 0 }}>{title}</h3>
      {action && (
        <button onClick={onAction} style={{ color: '#3B82F6', fontSize: '0.85rem', fontWeight: 500, display: 'flex', alignItems: 'center', gap: 4, border: 'none', background: 'none', cursor: 'pointer' }}>
          {action} <ArrowRight size={14} />
        </button>
      )}
    </div>
    <div style={{ flex: 1 }}>
      {children}
    </div>
  </div>
);

const thStyle = { padding: '16px 24px', color: '#6B7280', fontWeight: 500, fontSize: '0.85rem', textTransform: 'uppercase', letterSpacing: '0.05em' };
const tdStyle = { padding: '16px 24px', verticalAlign: 'middle' };

function PasswordResetAlertSettings() {
  const [email1, setEmail1] = useState('');
  const [email2, setEmail2] = useState('');
  const [phone1, setPhone1] = useState('');
  const [phone2, setPhone2] = useState('');
  const [interaktApiKey, setInteraktApiKey] = useState('');
  const [interaktTemplate, setInteraktTemplate] = useState('account_otp_code');
  const [status, setStatus] = useState({ type: '', text: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch('/api/settings')
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data.resetAlertEmails)) {
          setEmail1(data.resetAlertEmails[0] || '');
          setEmail2(data.resetAlertEmails[1] || '');
        }
        if (Array.isArray(data.resetAlertPhones)) {
          setPhone1(data.resetAlertPhones[0] || '');
          setPhone2(data.resetAlertPhones[1] || '');
        }
        if (data.interaktApiKey) setInteraktApiKey(data.interaktApiKey);
        if (data.interaktResetTemplate) setInteraktTemplate(data.interaktResetTemplate);
      })
      .catch(() => {});
  }, []);

  const saveSetting = async (key, value) => {
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, value })
    });
  };

  const handleSaveAlerts = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatus({ type: '', text: '' });
    try {
      const emails = [email1.trim(), email2.trim()].filter(Boolean);
      const phones = [phone1.trim(), phone2.trim()].filter(Boolean);
      await Promise.all([
        saveSetting('resetAlertEmails', emails),
        saveSetting('resetAlertPhones', phones),
        saveSetting('interaktApiKey', interaktApiKey.trim()),
        saveSetting('interaktResetTemplate', interaktTemplate.trim() || 'account_otp_code')
      ]);
      setStatus({ type: 'success', text: 'Password reset alert contacts saved successfully!' });
    } catch {
      setStatus({ type: 'error', text: 'Failed to save alert settings.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 600, color: '#111827', margin: 0 }}>Password Reset Security Alerts</h3>
          <p style={{ color: '#6B7280', fontSize: '0.85rem', marginTop: 4 }}>
            Configure up to 2 designated emails and 2 phone numbers to receive OTP codes and alerts whenever a password reset occurs.
          </p>
        </div>
        <div style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: '#FEF3C7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#D97706' }}>
          <ShieldCheck size={20} />
        </div>
      </div>

      {status.text && (
        <div style={{
          padding: '10px 14px',
          borderRadius: 8,
          backgroundColor: status.type === 'success' ? '#ECFDF5' : '#FEE2E2',
          color: status.type === 'success' ? '#065F46' : '#B91C1C',
          marginBottom: 20,
          fontSize: '0.85rem'
        }}>
          {status.text}
        </div>
      )}

      <form onSubmit={handleSaveAlerts}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16, marginBottom: 20 }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 6 }}>Alert Email 1</label>
            <input type="email" value={email1} onChange={e => setEmail1(e.target.value)} placeholder="owner@example.com" style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', boxSizing: 'border-box' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 6 }}>Alert Email 2</label>
            <input type="email" value={email2} onChange={e => setEmail2(e.target.value)} placeholder="security@example.com" style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', boxSizing: 'border-box' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 6 }}>Alert Phone 1 (WhatsApp)</label>
            <input type="tel" value={phone1} onChange={e => setPhone1(e.target.value)} placeholder="+91 9876543210" style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', boxSizing: 'border-box' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 6 }}>Alert Phone 2 (WhatsApp)</label>
            <input type="tel" value={phone2} onChange={e => setPhone2(e.target.value)} placeholder="+91 9876543211" style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', boxSizing: 'border-box' }} />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 16, marginBottom: 24, paddingTop: 16, borderTop: '1px solid #F3F4F6' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 6 }}>Interakt API Key (Optional)</label>
            <input type="password" value={interaktApiKey} onChange={e => setInteraktApiKey(e.target.value)} placeholder="Leave blank if set via env var" style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', boxSizing: 'border-box' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 6 }}>Interakt Template Name</label>
            <input type="text" value={interaktTemplate} onChange={e => setInteraktTemplate(e.target.value)} placeholder="account_otp_code" style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', boxSizing: 'border-box' }} />
          </div>
        </div>

        <button type="submit" disabled={saving} style={{ backgroundColor: '#0A192F', color: 'white', padding: '10px 24px', border: 'none', borderRadius: 8, fontWeight: 600, cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1 }}>
          {saving ? 'Saving...' : 'Save Reset Alert Contacts'}
        </button>
      </form>
    </div>
  );
}

function WhatsAppNotificationSettings() {
  const [interaktApiKey, setInteraktApiKey] = useState('');
  const [bookingTemplate, setBookingTemplate] = useState('hotel_booking_confirmation');
  const [paymentTemplate, setPaymentTemplate] = useState('havoc_payment_link');
  const [languageCode, setLanguageCode] = useState('en');
  const [testPhone, setTestPhone] = useState('');
  const [status, setStatus] = useState({ type: '', text: '' });
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    fetch('/api/settings')
      .then(r => r.json())
      .then(data => {
        if (data.interaktApiKey) setInteraktApiKey(data.interaktApiKey);
        if (data.interaktBookingTemplate) setBookingTemplate(data.interaktBookingTemplate);
        if (data.interaktPaymentTemplate) setPaymentTemplate(data.interaktPaymentTemplate);
        if (data.interaktLanguageCode) setLanguageCode(data.interaktLanguageCode);
      })
      .catch(() => {});
  }, []);

  const saveSetting = async (key, value) => {
    await fetch('/api/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, value })
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatus({ type: '', text: '' });
    try {
      await Promise.all([
        saveSetting('interaktApiKey', interaktApiKey.trim()),
        saveSetting('interaktBookingTemplate', bookingTemplate.trim() || 'hotel_booking_confirmation'),
        saveSetting('interaktPaymentTemplate', paymentTemplate.trim() || 'havoc_payment_link'),
        saveSetting('interaktLanguageCode', languageCode.trim() || 'en')
      ]);
      setStatus({ type: 'success', text: 'WhatsApp (Interakt) settings saved successfully!' });
    } catch {
      setStatus({ type: 'error', text: 'Failed to save WhatsApp settings.' });
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (!testPhone.trim()) {
      setStatus({ type: 'error', text: 'Enter a phone number to send a test booking confirmation.' });
      return;
    }
    setTesting(true);
    setStatus({ type: '', text: '' });
    try {
      const res = await fetch('/api/whatsapp/test-booking', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: testPhone.trim() })
      });
      const data = await res.json();
      if (data.success) {
        setStatus({ type: 'success', text: data.message || 'Test WhatsApp booking confirmation sent!' });
      } else {
        setStatus({ type: 'error', text: data.error || 'Failed to send test WhatsApp message.' });
      }
    } catch {
      setStatus({ type: 'error', text: 'Error sending test WhatsApp message.' });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div style={{ backgroundColor: 'white', borderRadius: 16, border: '1px solid #E5E7EB', padding: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 600, color: '#111827', margin: 0 }}>WhatsApp Notifications (Interakt)</h3>
          <p style={{ color: '#6B7280', fontSize: '0.85rem', marginTop: 4 }}>
            Automatically send booking confirmation messages via Interakt using template <code>hotel_booking_confirmation</code>.
          </p>
        </div>
        <div style={{ width: 40, height: 40, borderRadius: 10, backgroundColor: '#DCFCE7', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#15803D' }}>
          <Send size={20} />
        </div>
      </div>

      {status.text && (
        <div style={{
          padding: '10px 14px',
          borderRadius: 8,
          backgroundColor: status.type === 'success' ? '#ECFDF5' : '#FEE2E2',
          color: status.type === 'success' ? '#065F46' : '#B91C1C',
          marginBottom: 20,
          fontSize: '0.85rem'
        }}>
          {status.text}
        </div>
      )}

      <form onSubmit={handleSave}>
        <div style={{ marginBottom: 16 }}>
          <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 6 }}>Interakt API Key</label>
          <input
            type="password"
            value={interaktApiKey}
            onChange={e => setInteraktApiKey(e.target.value)}
            placeholder="Paste your Interakt Basic Auth API Key (or set INTERAKT_API_KEY env var)"
            style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', boxSizing: 'border-box' }}
          />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, marginBottom: 16 }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 6 }}>Booking Confirmation Template</label>
            <input
              type="text"
              value={bookingTemplate}
              onChange={e => setBookingTemplate(e.target.value)}
              placeholder="hotel_booking_confirmation"
              style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', boxSizing: 'border-box' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 6 }}>Payment Link Template</label>
            <input
              type="text"
              value={paymentTemplate}
              onChange={e => setPaymentTemplate(e.target.value)}
              placeholder="havoc_payment_link"
              style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', boxSizing: 'border-box' }}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#4B5563', marginBottom: 6 }}>Language Code</label>
            <input
              type="text"
              value={languageCode}
              onChange={e => setLanguageCode(e.target.value)}
              placeholder="en"
              style={{ width: '100%', padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', boxSizing: 'border-box' }}
            />
          </div>
        </div>

        <div style={{ backgroundColor: '#F9FAFB', border: '1px solid #E5E7EB', borderRadius: 10, padding: '12px 16px', marginBottom: 20, fontSize: '0.8rem', color: '#4B5563', lineHeight: 1.6 }}>
          <strong>Template body variables sent:</strong><br />
          <code>{'{{1}}'}</code> Guest Name &nbsp;•&nbsp;
          <code>{'{{2}}'}</code> Booking ID (<code>#ORD-0008</code>) &nbsp;•&nbsp;
          <code>{'{{3}}'}</code> Hotel Name &nbsp;•&nbsp;
          <code>{'{{4}}'}</code> Check-in Date &nbsp;•&nbsp;
          <code>{'{{5}}'}</code> Check-out Date &nbsp;•&nbsp;
          <code>{'{{6}}'}</code> Total Amount
        </div>

        <button type="submit" disabled={saving} style={{ backgroundColor: '#15803D', color: 'white', padding: '10px 24px', border: 'none', borderRadius: 8, fontWeight: 600, cursor: saving ? 'not-allowed' : 'pointer', opacity: saving ? 0.7 : 1 }}>
          {saving ? 'Saving...' : 'Save WhatsApp Settings'}
        </button>
      </form>

      <div style={{ marginTop: 24, paddingTop: 20, borderTop: '1px solid #E5E7EB', display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
        <input
          type="tel"
          value={testPhone}
          onChange={e => setTestPhone(e.target.value)}
          placeholder="Test phone e.g. +91 9876543210"
          style={{ flex: 1, minWidth: 220, padding: '10px 14px', borderRadius: 8, border: '1px solid #D1D5DB', boxSizing: 'border-box' }}
        />
        <button
          type="button"
          onClick={handleSendTest}
          disabled={testing}
          style={{ backgroundColor: '#0A192F', color: 'white', padding: '10px 20px', border: 'none', borderRadius: 8, fontWeight: 600, cursor: testing ? 'not-allowed' : 'pointer', opacity: testing ? 0.7 : 1 }}
        >
          {testing ? 'Sending Test...' : 'Send Test Confirmation'}
        </button>
      </div>
    </div>
  );
}
