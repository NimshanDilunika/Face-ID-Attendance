import { useCallback, useEffect, useState } from 'react';
import api from '../services/api';

const FILTERS = ['PENDING', 'APPROVED', 'REJECTED', 'ALL'];

export default function DeptHeadApprovals() {
    const [approvals, setApprovals] = useState([]);
    const [statusFilter, setStatusFilter] = useState('PENDING');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [rejectingId, setRejectingId] = useState(null);
    const [rejectReason, setRejectReason] = useState('');
    const [submittingId, setSubmittingId] = useState(null);

    const loadApprovals = useCallback(async (filter = statusFilter) => {
        setLoading(true);
        try {
            const res = await api.get('/approvals', { params: { status: filter } });
            setApprovals(res.data);
            setError('');
        } catch (e) {
            setError(e.response?.data?.detail || 'Failed to load approvals');
        } finally {
            setLoading(false);
        }
    }, [statusFilter]);

    useEffect(() => {
        let active = true;
        api.get('/approvals', { params: { status: statusFilter } })
            .then((res) => {
                if (active) {
                    setApprovals(res.data);
                    setError('');
                }
            })
            .catch((e) => {
                if (active) setError(e.response?.data?.detail || 'Failed to load approvals');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [statusFilter]);

    const handleDecision = async (id, decision, reasonText = '') => {
        setSubmittingId(id);
        const form = new FormData();
        form.append('decision', decision);
        if (decision === 'REJECTED') {
            form.append('rejection_reason', reasonText.trim() || 'Unapproved remote location');
        }

        try {
            await api.patch(`/approvals/${id}/decision`, form);
            setRejectingId(null);
            setRejectReason('');
            await loadApprovals(statusFilter);
        } catch (e) {
            setError(e.response?.data?.detail || 'Decision update failed');
        } finally {
            setSubmittingId(null);
        }
    };

    return (
        <div className="max-w-5xl mx-auto bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200 mb-20 md:mb-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg sm:text-xl font-bold text-slate-800">
                    Remote Punch Approvals ({approvals.length})
                </h2>
                <button
                    type="button"
                    onClick={() => loadApprovals(statusFilter)}
                    className="px-3 py-1.5 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg border border-slate-300"
                >
                    Refresh
                </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
                {FILTERS.map((f) => (
                    <button
                        key={f}
                        type="button"
                        onClick={() => setStatusFilter(f)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                            statusFilter === f
                                ? 'bg-blue-900 text-white'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                    >
                        {f}
                    </button>
                ))}
            </div>

            {error && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                    {error}
                </div>
            )}

            {loading ? (
                <div className="text-center py-8 text-slate-500 text-sm">Loading requests...</div>
            ) : approvals.length === 0 ? (
                <p className="text-slate-500 text-sm">No {statusFilter.toLowerCase()} remote punches found.</p>
            ) : (
                <>
                    <div className="md:hidden space-y-3">
                        {approvals.map((a) => (
                            <div key={a.approval_id} className="p-4 border border-slate-200 rounded-xl bg-slate-50 space-y-2">
                                <div className="flex justify-between items-start gap-2">
                                    <div>
                                        <div className="font-bold text-slate-800">{a.employee_name}</div>
                                        <div className="text-xs text-slate-500">
                                            {a.employee_code} • {a.created_at ? new Date(a.created_at).toLocaleString() : ''}
                                        </div>
                                    </div>
                                    <span className="text-[11px] font-bold px-2 py-1 rounded bg-amber-100 text-amber-800 shrink-0">
                                        {a.punch_type}
                                    </span>
                                </div>
                                <p className="text-xs text-slate-600">
                                    {a.captured_address || `${a.captured_lat.toFixed(4)}, ${a.captured_lon.toFixed(4)}`}
                                </p>
                                <a
                                    href={`https://maps.google.com/?q=${a.captured_lat},${a.captured_lon}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-block text-xs text-blue-700 font-semibold underline"
                                >
                                    View on Map ({a.captured_lat.toFixed(4)}, {a.captured_lon.toFixed(4)})
                                </a>

                                {a.status === 'PENDING' ? (
                                    rejectingId === a.approval_id ? (
                                        <div className="space-y-2 pt-1">
                                            <input
                                                type="text"
                                                placeholder="Rejection reason (optional)"
                                                value={rejectReason}
                                                onChange={(e) => setRejectReason(e.target.value)}
                                                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                                            />
                                            <div className="grid grid-cols-2 gap-2">
                                                <button
                                                    disabled={submittingId === a.approval_id}
                                                    onClick={() => handleDecision(a.approval_id, 'REJECTED', rejectReason)}
                                                    className="py-2 bg-rose-600 text-white text-xs font-bold rounded-lg disabled:opacity-50"
                                                >
                                                    Confirm Reject
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setRejectingId(null);
                                                        setRejectReason('');
                                                    }}
                                                    className="py-2 bg-slate-200 text-slate-700 text-xs font-bold rounded-lg"
                                                >
                                                    Cancel
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-2 gap-2 pt-1">
                                            <button
                                                disabled={submittingId === a.approval_id}
                                                onClick={() => handleDecision(a.approval_id, 'APPROVED')}
                                                className="py-2 bg-emerald-600 text-white text-xs font-bold rounded-lg disabled:opacity-50"
                                            >
                                                Approve
                                            </button>
                                            <button
                                                disabled={submittingId === a.approval_id}
                                                onClick={() => setRejectingId(a.approval_id)}
                                                className="py-2 bg-rose-600 text-white text-xs font-bold rounded-lg disabled:opacity-50"
                                            >
                                                Reject
                                            </button>
                                        </div>
                                    )
                                ) : (
                                    <div className="text-xs font-bold text-slate-700">
                                        Status: {a.status} {a.rejection_reason ? `(${a.rejection_reason})` : ''}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>

                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
                                    <th className="p-3">Employee</th>
                                    <th className="p-3">Punch</th>
                                    <th className="p-3">Captured Address</th>
                                    <th className="p-3">GPS / Map</th>
                                    <th className="p-3">Status / Decision</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-sm">
                                {approvals.map((a) => (
                                    <tr key={a.approval_id}>
                                        <td className="p-3 font-medium text-slate-800">
                                            <div>{a.employee_name} <span className="text-slate-400">({a.employee_code})</span></div>
                                            <div className="text-xs text-slate-400">
                                                {a.created_at ? new Date(a.created_at).toLocaleString() : ''}
                                            </div>
                                        </td>
                                        <td className="p-3 font-semibold">{a.punch_type}</td>
                                        <td className="p-3 text-slate-600 max-w-xs truncate" title={a.captured_address || ''}>
                                            {a.captured_address || 'Resolving...'}
                                        </td>
                                        <td className="p-3 text-xs">
                                            <a
                                                href={`https://maps.google.com/?q=${a.captured_lat},${a.captured_lon}`}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="text-blue-700 hover:underline font-medium"
                                            >
                                                {a.captured_lat.toFixed(4)}, {a.captured_lon.toFixed(4)}
                                            </a>
                                        </td>
                                        <td className="p-3">
                                            {a.status === 'PENDING' ? (
                                                rejectingId === a.approval_id ? (
                                                    <div className="flex items-center gap-1.5">
                                                        <input
                                                            type="text"
                                                            placeholder="Reason..."
                                                            value={rejectReason}
                                                            onChange={(e) => setRejectReason(e.target.value)}
                                                            className="px-2 py-1 text-xs border border-slate-300 rounded-md w-36"
                                                        />
                                                        <button
                                                            disabled={submittingId === a.approval_id}
                                                            onClick={() => handleDecision(a.approval_id, 'REJECTED', rejectReason)}
                                                            className="px-2.5 py-1 bg-rose-600 text-white text-xs font-semibold rounded-md"
                                                        >
                                                            Confirm
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setRejectingId(null);
                                                                setRejectReason('');
                                                            }}
                                                            className="px-2 py-1 bg-slate-200 text-slate-700 text-xs font-semibold rounded-md"
                                                        >
                                                            Cancel
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div className="flex gap-2">
                                                        <button
                                                            disabled={submittingId === a.approval_id}
                                                            onClick={() => handleDecision(a.approval_id, 'APPROVED')}
                                                            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-md"
                                                        >
                                                            Approve
                                                        </button>
                                                        <button
                                                            disabled={submittingId === a.approval_id}
                                                            onClick={() => setRejectingId(a.approval_id)}
                                                            className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold rounded-md"
                                                        >
                                                            Reject
                                                        </button>
                                                    </div>
                                                )
                                            ) : (
                                                <span
                                                    className={`inline-block px-2 py-0.5 rounded-full text-xs font-bold ${
                                                        a.status === 'APPROVED'
                                                            ? 'bg-emerald-100 text-emerald-800'
                                                            : 'bg-rose-100 text-rose-800'
                                                    }`}
                                                >
                                                    {a.status}
                                                    {a.rejection_reason ? `: ${a.rejection_reason}` : ''}
                                                </span>
                                            )}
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
