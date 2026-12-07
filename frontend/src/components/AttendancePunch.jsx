import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../services/api';
import CameraCapture from './CameraCapture';
import { classifyZone, getReliablePosition } from '../utils/geolocation';
import { useAuth } from '../context/useAuth';

export default function AttendancePunch({ onNavigate }) {
    const cameraRef = useRef(null);
    const { user } = useAuth();

    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState(null);
    const [todayInfo, setTodayInfo] = useState(null);
    const [gpsState, setGpsState] = useState({ loading: true, coords: null, error: '' });

    const loadToday = useCallback(async () => {
        try {
            const res = await api.get('/attendance/today');
            setTodayInfo(res.data);
        } catch {
            // Non-blocking; punch endpoint still enforces constraints
        }
    }, []);

    const refreshGps = useCallback(async () => {
        setGpsState((prev) => ({ ...prev, loading: true, error: '' }));
        try {
            const coords = await getReliablePosition();
            setGpsState({ loading: false, coords, error: '' });
            return coords;
        } catch (err) {
            setGpsState({ loading: false, coords: null, error: err.message });
            return null;
        }
    }, []);

    useEffect(() => {
        let active = true;
        api.get('/attendance/today')
            .then((res) => {
                if (active) setTodayInfo(res.data);
            })
            .catch(() => {});
        getReliablePosition()
            .then((coords) => {
                if (active) setGpsState({ loading: false, coords, error: '' });
            })
            .catch((err) => {
                if (active) setGpsState({ loading: false, coords: null, error: err.message });
            });
        return () => {
            active = false;
        };
    }, []);

    const triggerPunch = async (punchType) => {
        setLoading(true);
        setStatus({ type: 'info', text: 'Acquiring GPS location...' });

        let coords;
        try {
            coords = await getReliablePosition();
            setGpsState({ loading: false, coords, error: '' });
        } catch (err) {
            setStatus({ type: 'error', text: err.message });
            setGpsState({ loading: false, coords: null, error: err.message });
            setLoading(false);
            return;
        }

        setStatus({ type: 'info', text: 'Verifying facial biometrics...' });

        let blob;
        try {
            blob = await cameraRef.current.captureBlob();
        } catch (err) {
            setStatus({ type: 'error', text: err.message || 'Camera capture failed.' });
            setLoading(false);
            return;
        }

        try {
            const form = new FormData();
            form.append('punch_type', punchType);
            form.append('latitude', coords.latitude);
            form.append('longitude', coords.longitude);
            form.append('face_image', blob, 'punch.jpg');

            const res = await api.post('/attendance/punch', form);
            setStatus({
                type: 'success',
                text: `${punchType === 'CHECK_IN' ? 'Checked In' : 'Checked Out'}: ${res.data.location_type} (${res.data.approval_status}) • Match: ${(res.data.confidence * 100).toFixed(1)}%`,
            });
            cameraRef.current?.clearFallback();
            await loadToday();
        } catch (err) {
            setStatus({
                type: 'error',
                text: err.response?.data?.detail || 'Attendance verification failed.',
            });
        } finally {
            setLoading(false);
        }
    };

    const todayLog = todayInfo?.today_log;
    const checkedIn = Boolean(todayLog?.check_in_time);
    const checkedOut = Boolean(todayLog?.check_out_time);
    const missingSetup =
        todayInfo && (!todayInfo.has_biometrics || !todayInfo.has_home_location || !todayInfo.has_office_location);

    const zonePreview =
        gpsState.coords && todayInfo
            ? classifyZone(gpsState.coords.latitude, gpsState.coords.longitude, todayInfo.office, todayInfo.home)
            : null;

    return (
        <div className="max-w-lg mx-auto bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200 mb-20 md:mb-0 space-y-4">
            <div className="flex items-center justify-between gap-2">
                <div>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-800">Biometric Punch Terminal</h2>
                    <p className="text-xs text-slate-500">Face verification + GPS geofence</p>
                </div>
                {todayInfo && (
                    <span
                        className={`text-xs font-bold px-2.5 py-1 rounded-full whitespace-nowrap shrink-0 ${
                            checkedOut
                                ? 'bg-slate-100 text-slate-700'
                                : checkedIn
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-amber-100 text-amber-800'
                        }`}
                    >
                        {checkedOut ? 'Completed Today' : checkedIn ? 'Checked In' : 'Not Checked In'}
                    </span>
                )}
            </div>

            {missingSetup && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs space-y-1.5">
                    <div className="font-bold">Setup incomplete for {user?.full_name}:</div>
                    <ul className="list-disc list-inside space-y-0.5">
                        {!todayInfo.has_biometrics && <li>Face biometrics not enrolled yet.</li>}
                        {!todayInfo.has_home_location && <li>Home geofence coordinates not configured.</li>}
                        {!todayInfo.has_office_location && <li>Office location not assigned.</li>}
                    </ul>
                    {(user?.role === 'ADMIN' || user?.role === 'HR_MANAGER') && onNavigate && (
                        <button
                            type="button"
                            onClick={() => onNavigate('register')}
                            className="mt-1 inline-block px-3 py-1 bg-amber-700 text-white rounded-lg font-semibold"
                        >
                            Complete Setup in Enroll / Directory
                        </button>
                    )}
                </div>
            )}

            {todayLog && (
                <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                    <div>
                        <div className="text-slate-500 font-medium">Check In</div>
                        <div className="font-bold text-slate-800">
                            {todayLog.check_in_time ? new Date(todayLog.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}
                        </div>
                        <div className="text-[11px] text-slate-500">{todayLog.check_in_type} • {todayLog.check_in_status}</div>
                    </div>
                    <div>
                        <div className="text-slate-500 font-medium">Check Out</div>
                        <div className="font-bold text-slate-800">
                            {todayLog.check_out_time ? new Date(todayLog.check_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Pending'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                            {todayLog.check_out_type ? `${todayLog.check_out_type} • ${todayLog.check_out_status}` : 'Tap Check Out at end of shift'}
                        </div>
                    </div>
                </div>
            )}

            <CameraCapture ref={cameraRef} />

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                    {gpsState.loading ? (
                        <span className="text-slate-600 font-medium">Detecting GPS location...</span>
                    ) : gpsState.error ? (
                        <span className="text-rose-700 font-medium">{gpsState.error}</span>
                    ) : (
                        <div className="space-y-0.5">
                            <div className="font-bold text-slate-800 flex items-center gap-1.5 flex-wrap">
                                <span>
                                    Zone:{' '}
                                    <span
                                        className={
                                            zonePreview?.zone === 'OFFICE'
                                                ? 'text-emerald-700'
                                                : zonePreview?.zone === 'HOME'
                                                    ? 'text-blue-700'
                                                    : 'text-amber-700'
                                        }
                                    >
                                        {zonePreview?.label || 'GPS Ready'}
                                    </span>
                                </span>
                                {gpsState.coords?.accuracy > 0 && (
                                    <span className="text-[11px] font-normal text-slate-500">
                                        (±{gpsState.coords.accuracy}m)
                                    </span>
                                )}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                                {gpsState.coords.latitude.toFixed(5)}, {gpsState.coords.longitude.toFixed(5)}
                                {gpsState.coords.accuracy > 150 && ' • Low Wi-Fi accuracy on laptop'}
                            </div>
                        </div>
                    )}
                </div>
                <button
                    type="button"
                    onClick={refreshGps}
                    disabled={gpsState.loading}
                    className="px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg font-semibold text-slate-700 shrink-0 disabled:opacity-50"
                >
                    Refresh GPS
                </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
                <button
                    disabled={loading || checkedIn}
                    onClick={() => triggerPunch('CHECK_IN')}
                    className="py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xl shadow transition"
                >
                    {checkedIn ? 'Checked In' : 'Check In'}
                </button>
                <button
                    disabled={loading || !checkedIn || checkedOut}
                    onClick={() => triggerPunch('CHECK_OUT')}
                    className="py-3.5 px-4 bg-rose-600 hover:bg-rose-700 active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold rounded-xl shadow transition"
                >
                    {checkedOut ? 'Checked Out' : 'Check Out'}
                </button>
            </div>

            {status && (
                <div
                    className={`p-3 rounded-xl text-sm font-medium text-center ${
                        status.type === 'error'
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : status.type === 'success'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : 'bg-blue-50 text-blue-700 border border-blue-200'
                    }`}
                >
                    {status.text}
                </div>
            )}
        </div>
    );
}
