import { useState } from 'react';
import api from '../services/api';
import { useAuth } from '../context/useAuth';

export default function Navbar({ activeTab, setActiveTab }) {
    const { user, logout } = useAuth();
    const role = user?.role;
    const [showAccount, setShowAccount] = useState(false);
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [pwMsg, setPwMsg] = useState(null);
    const [savingPw, setSavingPw] = useState(false);

    const navItems = [
        { id: 'punch', label: 'Punch', show: true },
        { id: 'history', label: 'History', show: true },
        { id: 'approvals', label: 'Approvals', show: role === 'DEPT_HEAD' || role === 'ADMIN' },
        { id: 'register', label: 'Employees', show: role === 'HR_MANAGER' || role === 'ADMIN' },
        { id: 'admin', label: 'Settings', show: role === 'ADMIN' },
    ].filter((item) => item.show);

    const handleChangePassword = async (e) => {
        e.preventDefault();
        setSavingPw(true);
        setPwMsg(null);
        const form = new FormData();
        form.append('current_password', currentPassword);
        form.append('new_password', newPassword);
        try {
            await api.post('/auth/change-password', form);
            setPwMsg({ type: 'success', text: 'Password updated successfully.' });
            setCurrentPassword('');
            setNewPassword('');
        } catch (err) {
            setPwMsg({ type: 'error', text: err.response?.data?.detail || 'Password update failed.' });
        } finally {
            setSavingPw(false);
        }
    };

    return (
        <>
            <header className="bg-blue-950 text-white px-4 py-3 flex justify-between items-center shadow sticky top-0 z-40">
                <div className="flex items-center gap-2 min-w-0">
                    <span className="font-bold text-base sm:text-lg truncate">Face-ID Attendance</span>
                    <button
                        type="button"
                        onClick={() => {
                            setPwMsg(null);
                            setShowAccount(true);
                        }}
                        className="text-xs bg-blue-800 hover:bg-blue-700 px-2.5 py-0.5 rounded-full font-medium shrink-0 transition"
                        title="Account & Password"
                    >
                        {user?.username} ({role})
                    </button>
                </div>

                <nav className="hidden md:flex items-center gap-2">
                    {navItems.map((item) => (
                        <button
                            key={item.id}
                            onClick={() => setActiveTab(item.id)}
                            className={`px-3 py-1.5 rounded-lg text-sm font-medium transition ${
                                activeTab === item.id
                                    ? 'bg-blue-600 text-white'
                                    : 'text-blue-200 hover:bg-blue-900'
                            }`}
                        >
                            {item.label}
                        </button>
                    ))}
                    <button
                        onClick={logout}
                        className="ml-2 bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 rounded-lg text-sm font-medium"
                    >
                        Logout
                    </button>
                </nav>

                <button
                    onClick={logout}
                    className="md:hidden bg-rose-600 text-white px-2.5 py-1 rounded-md text-xs font-semibold shrink-0"
                >
                    Logout
                </button>
            </header>

            <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 flex justify-around py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] z-40 shadow-lg">
                {navItems.map((item) => (
                    <button
                        key={item.id}
                        onClick={() => setActiveTab(item.id)}
                        className={`px-2.5 py-1.5 text-xs font-bold rounded-lg ${
                            activeTab === item.id ? 'text-blue-700 bg-blue-50' : 'text-slate-500'
                        }`}
                    >
                        {item.label}
                    </button>
                ))}
            </nav>

            {showAccount && (
                <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
                    <div className="bg-white text-slate-900 rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-xl">
                        <div className="flex justify-between items-center">
                            <div>
                                <h3 className="font-bold text-slate-800">{user?.full_name}</h3>
                                <p className="text-xs text-slate-500">{user?.email} • {user?.role}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowAccount(false)}
                                className="text-slate-400 hover:text-slate-700 font-bold text-lg"
                            >
                                ×
                            </button>
                        </div>

                        <form onSubmit={handleChangePassword} className="space-y-3 border-t border-slate-200 pt-3">
                            <div className="text-xs font-bold text-slate-700">Change Password</div>
                            <input
                                type="password"
                                placeholder="Current Password"
                                required
                                value={currentPassword}
                                onChange={(e) => setCurrentPassword(e.target.value)}
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                            />
                            <input
                                type="password"
                                placeholder="New Password (min 6 chars)"
                                minLength={6}
                                required
                                value={newPassword}
                                onChange={(e) => setNewPassword(e.target.value)}
                                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
                            />
                            {pwMsg && (
                                <div
                                    className={`p-2 rounded-lg text-xs font-semibold ${
                                        pwMsg.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700'
                                    }`}
                                >
                                    {pwMsg.text}
                                </div>
                            )}
                            <button
                                disabled={savingPw}
                                className="w-full py-2.5 bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs rounded-xl disabled:opacity-50"
                            >
                                {savingPw ? 'Updating...' : 'Update Password'}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
}
