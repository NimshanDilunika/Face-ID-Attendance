import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';

function StatusBadge({ value }) {
    if (!value) return <span className="text-slate-400">-</span>;
    const styles = {
        AUTO_APPROVED: 'bg-emerald-100 text-emerald-800',
        APPROVED: 'bg-emerald-100 text-emerald-800',
        PENDING: 'bg-amber-100 text-amber-800',
        REJECTED: 'bg-rose-100 text-rose-800',
    };
    return (
        <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${styles[value] || 'bg-slate-100 text-slate-700'}`}>
            {value.replace('_', ' ')}
        </span>
    );
}

export default function MyAttendanceHistory() {
    const [logs, setLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const loadHistory = useCallback(async () => {
        setLoading(true);
        try {
            const res = await api.get('/attendance/my-history');
            setLogs(res.data);
            setError('');
        } catch (err) {
            setError(err.response?.data?.detail || 'Failed to load attendance history.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        api.get('/attendance/my-history')
            .then((res) => {
                if (active) {
                    setLogs(res.data);
                    setError('');
                }
            })
            .catch((err) => {
                if (active) setError(err.response?.data?.detail || 'Failed to load attendance history.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const exportCsv = () => {
        const headers = ['Date', 'Check In', 'In Zone', 'In Status', 'Check Out', 'Out Zone', 'Out Status'];
        const escape = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
        const rows = logs.map((l) => [
            l.date,
            l.check_in_time ? new Date(l.check_in_time).toLocaleString() : '',
            l.check_in_type || '',
            l.check_in_status || '',
            l.check_out_time ? new Date(l.check_out_time).toLocaleString() : '',
            l.check_out_type || '',
            l.check_out_status || '',
        ]);
        const csv = [headers, ...rows].map((r) => r.map(escape).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'my-attendance-history.csv';
        a.click();
        URL.revokeObjectURL(url);
    };

    const totalDays = logs.length;
    const pendingCount = logs.filter(
        (l) => l.check_in_status === 'PENDING' || l.check_out_status === 'PENDING'
    ).length;
    const remoteCount = logs.filter(
        (l) => l.check_in_type === 'REMOTE' || l.check_out_type === 'REMOTE'
    ).length;

    if (loading) return <div className="text-center py-8 text-slate-500">Loading history...</div>;

    return (
        <div className="max-w-5xl mx-auto bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200 mb-20 md:mb-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg sm:text-xl font-bold text-slate-800">My Attendance History</h2>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={loadHistory}
                        className="px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-300"
                    >
                        Refresh
                    </button>
                    {logs.length > 0 && (
                        <button
                            type="button"
                            onClick={exportCsv}
                            className="px-3 py-1.5 text-xs font-semibold bg-blue-900 hover:bg-blue-800 text-white rounded-lg"
                        >
                            Export CSV
                        </button>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-3 gap-2 sm:gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                    <div className="text-lg sm:text-2xl font-bold text-slate-800">{totalDays}</div>
                    <div className="text-[11px] sm:text-xs text-slate-500">Days Logged</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                    <div className="text-lg sm:text-2xl font-bold text-blue-700">{remoteCount}</div>
                    <div className="text-[11px] sm:text-xs text-slate-500">Remote Days</div>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-center">
                    <div className="text-lg sm:text-2xl font-bold text-amber-700">{pendingCount}</div>
                    <div className="text-[11px] sm:text-xs text-slate-500">Pending Review</div>
                </div>
            </div>

            {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                    {error}
                </div>
            )}

            {logs.length === 0 ? (
                <p className="text-slate-500 text-sm">No attendance logs recorded yet.</p>
            ) : (
                <>
                    <div className="md:hidden space-y-3">
                        {logs.map((l) => (
                            <div key={l.id} className="p-4 border border-slate-200 rounded-xl bg-slate-50 space-y-2">
                                <div className="font-bold text-slate-800">{l.date}</div>
                                <div className="text-xs text-slate-600 flex justify-between items-center py-1 border-b border-slate-200">
                                    <span>
                                        In: {l.check_in_time ? new Date(l.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'} ({l.check_in_type})
                                    </span>
                                    <StatusBadge value={l.check_in_status} />
                                </div>
                                {l.check_in_rejection_reason && (
                                    <div className="text-[11px] text-rose-700">Reason: {l.check_in_rejection_reason}</div>
                                )}
                                <div className="text-xs text-slate-600 flex justify-between items-center pt-1">
                                    <span>
                                        Out: {l.check_out_time ? new Date(l.check_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'} ({l.check_out_type || '-'})
                                    </span>
                                    <StatusBadge value={l.check_out_status} />
                                </div>
                                {l.check_out_rejection_reason && (
                                    <div className="text-[11px] text-rose-700">Reason: {l.check_out_rejection_reason}</div>
                                )}
                                {(l.check_in_address || l.check_out_address) && (
                                    <div className="text-[11px] text-slate-500 truncate">
                                        {l.check_in_address || l.check_out_address}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>

                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left border-collapse text-sm">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                                    <th className="p-3">Date</th>
                                    <th className="p-3">Check In</th>
                                    <th className="p-3">In Status</th>
                                    <th className="p-3">Check Out</th>
                                    <th className="p-3">Out Status</th>
                                    <th className="p-3">Notes / Location</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {logs.map((l) => (
                                    <tr key={l.id}>
                                        <td className="p-3 font-medium text-slate-800 whitespace-nowrap">{l.date}</td>
                                        <td className="p-3 text-slate-600 whitespace-nowrap">
                                            {l.check_in_time ? new Date(l.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'} ({l.check_in_type})
                                        </td>
                                        <td className="p-3"><StatusBadge value={l.check_in_status} /></td>
                                        <td className="p-3 text-slate-600 whitespace-nowrap">
                                            {l.check_out_time ? new Date(l.check_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'} ({l.check_out_type || '-'})
                                        </td>
                                        <td className="p-3"><StatusBadge value={l.check_out_status} /></td>
                                        <td className="p-3 text-xs text-slate-500 max-w-xs truncate">
                                            {l.check_in_rejection_reason || l.check_out_rejection_reason || l.check_in_address || l.check_out_address || '-'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}
        </div>
    );
}
