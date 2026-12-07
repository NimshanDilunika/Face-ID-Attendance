import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../services/api';
import CameraCapture from './CameraCapture';
import { getReliablePosition } from '../utils/geolocation';

export default function EmployeeRegistration() {
    const enrollCamRef = useRef(null);
    const reEnrollCamRef = useRef(null);

    const [subTab, setSubTab] = useState('directory');
    const [formData, setFormData] = useState({
        username: '',
        password: '',
        employee_code: '',
        full_name: '',
        email: '',
        role: 'EMPLOYEE',
        department_id: '',
        office_location_id: '',
        home_lat: '',
        home_lon: '',
        home_radius: 50,
        address_text: '',
    });
    const [meta, setMeta] = useState({ departments: [], offices: [] });
    const [employees, setEmployees] = useState([]);
    const [search, setSearch] = useState('');
    const [msg, setMsg] = useState(null);
    const [loading, setLoading] = useState(false);

    // Modals for existing employees
    const [bioTarget, setBioTarget] = useState(null);
    const [bioLoading, setBioLoading] = useState(false);
    const [editTarget, setEditTarget] = useState(null);
    const [editLoading, setEditLoading] = useState(false);

    const loadDirectory = useCallback(async () => {
        try {
            const [metaRes, empRes] = await Promise.all([
                api.get('/org/metadata'),
                api.get('/employees'),
            ]);
            setMeta(metaRes.data);
            setEmployees(empRes.data);
            setFormData((f) => ({
                ...f,
                department_id: f.department_id || metaRes.data.departments[0]?.id || '',
                office_location_id: f.office_location_id || metaRes.data.offices[0]?.id || '',
            }));
        } catch (err) {
            setMsg({ type: 'error', text: err.response?.data?.detail || 'Failed to load employee data.' });
        }
    }, []);

    useEffect(() => {
        let active = true;
        Promise.all([api.get('/org/metadata'), api.get('/employees')])
            .then(([metaRes, empRes]) => {
                if (!active) return;
                setMeta(metaRes.data);
                setEmployees(empRes.data);
                setFormData((f) => ({
                    ...f,
                    department_id: f.department_id || metaRes.data.departments[0]?.id || '',
                    office_location_id: f.office_location_id || metaRes.data.offices[0]?.id || '',
                }));
            })
            .catch((err) => {
                if (active) {
                    setMsg({ type: 'error', text: err.response?.data?.detail || 'Failed to load employee data.' });
                }
            });
        return () => {
            active = false;
        };
    }, []);

    const captureGPSForNew = async () => {
        try {
            const pos = await getReliablePosition();
            setFormData((f) => ({
                ...f,
                home_lat: pos.latitude.toFixed(7),
                home_lon: pos.longitude.toFixed(7),
            }));
            setMsg(null);
        } catch (err) {
            setMsg({ type: 'error', text: err.message });
        }
    };

    const captureGPSForEdit = async () => {
        try {
            const pos = await getReliablePosition();
            setEditTarget((prev) => ({
                ...prev,
                home_lat: pos.latitude.toFixed(7),
                home_lon: pos.longitude.toFixed(7),
            }));
        } catch (err) {
            setMsg({ type: 'error', text: err.message });
        }
    };

    const handleRegister = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMsg(null);

        if (!formData.department_id || !formData.office_location_id) {
            setMsg({ type: 'error', text: 'Department and Office Location are required.' });
            setLoading(false);
            return;
        }

        let blob;
        try {
            blob = await enrollCamRef.current.captureBlob();
        } catch (err) {
            setMsg({ type: 'error', text: err.message || 'Camera capture failed.' });
            setLoading(false);
            return;
        }

        try {
            const body = new FormData();
            Object.keys(formData).forEach((k) => body.append(k, formData[k]));
            body.append('face_image', blob, 'enroll.jpg');

            await api.post('/employees/new', body);
            setMsg({ type: 'success', text: 'Employee enrolled successfully!' });
            enrollCamRef.current?.clearFallback();
            setFormData((f) => ({
                ...f,
                username: '',
                password: '',
                employee_code: '',
                full_name: '',
                email: '',
                home_lat: '',
                home_lon: '',
                home_radius: 50,
                address_text: '',
            }));
            await loadDirectory();
            setSubTab('directory');
        } catch (err) {
            setMsg({ type: 'error', text: err.response?.data?.detail || 'Registration failed' });
        } finally {
            setLoading(false);
        }
    };

    const handleReEnrollBio = async () => {
        if (!bioTarget) return;
        setBioLoading(true);
        setMsg(null);
        try {
            const blob = await reEnrollCamRef.current.captureBlob();
            const body = new FormData();
            body.append('face_image', blob, 'face.jpg');
            await api.post(`/employees/${bioTarget.id}/biometrics`, body);
            setMsg({ type: 'success', text: `Face biometrics updated for ${bioTarget.full_name}.` });
            setBioTarget(null);
            await loadDirectory();
        } catch (err) {
            setMsg({ type: 'error', text: err.response?.data?.detail || err.message || 'Biometric update failed.' });
        } finally {
            setBioLoading(false);
        }
    };

    const handleSaveEdit = async (e) => {
        e.preventDefault();
        if (!editTarget) return;
        setEditLoading(true);
        setMsg(null);

        const body = new FormData();
        body.append('full_name', editTarget.full_name);
        body.append('role', editTarget.role);
        body.append('department_id', editTarget.department_id || '');
        body.append('office_location_id', editTarget.office_location_id || '');
        body.append('is_active', String(editTarget.is_active));
        if (editTarget.home_lat !== '' && editTarget.home_lat !== null && editTarget.home_lon !== '' && editTarget.home_lon !== null) {
            body.append('home_lat', editTarget.home_lat);
            body.append('home_lon', editTarget.home_lon);
        }
        if (editTarget.home_radius) {
            body.append('home_radius', editTarget.home_radius);
        }
        if (editTarget.address_text !== undefined) {
            body.append('address_text', editTarget.address_text || '');
        }
        if (editTarget.new_password) {
            body.append('new_password', editTarget.new_password);
        }

        try {
            await api.patch(`/employees/${editTarget.id}`, body);
            setMsg({ type: 'success', text: `Updated ${editTarget.full_name}.` });
            setEditTarget(null);
            await loadDirectory();
        } catch (err) {
            setMsg({ type: 'error', text: err.response?.data?.detail || 'Update failed.' });
        } finally {
            setEditLoading(false);
        }
    };

    const filteredEmployees = employees.filter((e) => {
        const q = search.trim().toLowerCase();
        if (!q) return true;
        return (
            e.full_name.toLowerCase().includes(q) ||
            e.username.toLowerCase().includes(q) ||
            e.employee_code.toLowerCase().includes(q) ||
            e.email.toLowerCase().includes(q)
        );
    });

    const inputClass =
        'w-full px-3 py-2 rounded-lg border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600 bg-white';

    return (
        <div className="max-w-5xl mx-auto bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200 mb-20 md:mb-0 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg sm:text-xl font-bold text-slate-800">Employee & Biometric Management</h2>
                <div className="flex gap-1.5 bg-slate-100 p-1 rounded-xl">
                    <button
                        type="button"
                        onClick={() => setSubTab('directory')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                            subTab === 'directory' ? 'bg-blue-900 text-white shadow-sm' : 'text-slate-600'
                        }`}
                    >
                        Directory ({employees.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setSubTab('enroll')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                            subTab === 'enroll' ? 'bg-blue-900 text-white shadow-sm' : 'text-slate-600'
                        }`}
                    >
                        + Enroll New
                    </button>
                </div>
            </div>

            {msg && (
                <div
                    className={`p-3 rounded-xl text-xs font-bold text-center ${
                        msg.type === 'error'
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                >
                    {msg.text}
                </div>
            )}

            {subTab === 'enroll' ? (
                <form onSubmit={handleRegister} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                        placeholder="Username"
                        required
                        value={formData.username}
                        onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                        className={inputClass}
                    />
                    <input
                        placeholder="Company Email"
                        type="email"
                        required
                        value={formData.email}
                        onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                        className={inputClass}
                    />
                    <input
                        placeholder="Password (min 6 chars)"
                        type="password"
                        minLength={6}
                        required
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        className={inputClass}
                    />
                    <input
                        placeholder="Full Name"
                        required
                        value={formData.full_name}
                        onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                        className={inputClass}
                    />
                    <input
                        placeholder="Employee Code (EMP-102)"
                        required
                        value={formData.employee_code}
                        onChange={(e) => setFormData({ ...formData, employee_code: e.target.value })}
                        className={inputClass}
                    />

                    <select
                        value={formData.role}
                        onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                        className={inputClass}
                    >
                        <option value="EMPLOYEE">Employee</option>
                        <option value="DEPT_HEAD">Department Head</option>
                        <option value="HR_MANAGER">HR Manager</option>
                        <option value="ADMIN">System Admin</option>
                    </select>

                    <select
                        value={formData.department_id}
                        onChange={(e) => setFormData({ ...formData, department_id: e.target.value })}
                        className={inputClass}
                    >
                        {meta.departments.map((d) => (
                            <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                    </select>

                    <select
                        value={formData.office_location_id}
                        onChange={(e) => setFormData({ ...formData, office_location_id: e.target.value })}
                        className={inputClass}
                    >
                        {meta.offices.map((o) => (
                            <option key={o.id} value={o.id}>{o.name}</option>
                        ))}
                    </select>

                    <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input
                            placeholder="Home Latitude"
                            type="number"
                            step="any"
                            required
                            value={formData.home_lat}
                            onChange={(e) => setFormData({ ...formData, home_lat: e.target.value })}
                            className={inputClass}
                        />
                        <input
                            placeholder="Home Longitude"
                            type="number"
                            step="any"
                            required
                            value={formData.home_lon}
                            onChange={(e) => setFormData({ ...formData, home_lon: e.target.value })}
                            className={inputClass}
                        />
                        <input
                            placeholder="Home Radius (m)"
                            type="number"
                            min={10}
                            required
                            value={formData.home_radius}
                            onChange={(e) => setFormData({ ...formData, home_radius: e.target.value })}
                            className={inputClass}
                        />
                        <button
                            type="button"
                            onClick={captureGPSForNew}
                            className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg whitespace-nowrap"
                        >
                            Use Current GPS
                        </button>
                    </div>

                    <div className="sm:col-span-2">
                        <input
                            placeholder="Home Address Label (optional)"
                            value={formData.address_text}
                            onChange={(e) => setFormData({ ...formData, address_text: e.target.value })}
                            className={inputClass}
                        />
                    </div>

                    <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                            Facial Enrollment Viewport
                        </label>
                        <CameraCapture ref={enrollCamRef} aspectClass="aspect-[4/3] sm:aspect-video" />
                    </div>

                    <div className="sm:col-span-2 mt-2">
                        <button
                            disabled={loading}
                            className="w-full bg-blue-900 hover:bg-blue-800 text-white py-3 rounded-xl font-bold text-sm shadow transition disabled:opacity-50"
                        >
                            {loading ? 'Extracting Face Embedding...' : 'Enroll Employee'}
                        </button>
                    </div>
                </form>
            ) : (
                <div className="space-y-4">
                    <input
                        type="search"
                        placeholder="Search by name, username, code, or email..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className={inputClass}
                    />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {filteredEmployees.map((emp) => (
                            <div
                                key={emp.id}
                                className="p-4 rounded-xl border border-slate-200 bg-slate-50 flex flex-col justify-between gap-3"
                            >
                                <div className="space-y-1">
                                    <div className="flex items-start justify-between gap-2">
                                        <div>
                                            <div className="font-bold text-slate-800">{emp.full_name}</div>
                                            <div className="text-xs text-slate-500">
                                                @{emp.username} • {emp.employee_code} • {emp.role}
                                            </div>
                                        </div>
                                        <span
                                            className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                                emp.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                                            }`}
                                        >
                                            {emp.is_active ? 'Active' : 'Disabled'}
                                        </span>
                                    </div>
                                    <div className="text-xs text-slate-600">
                                        Dept: <strong>{emp.department_name}</strong> • Office: <strong>{emp.office_name}</strong>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                        <span
                                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                                emp.has_biometrics ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                                            }`}
                                        >
                                            {emp.has_biometrics ? 'Face Enrolled' : 'Face Missing'}
                                        </span>
                                        <span
                                            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                                                emp.has_home_location ? 'bg-blue-100 text-blue-800' : 'bg-amber-100 text-amber-800'
                                            }`}
                                        >
                                            {emp.has_home_location ? `Home Geofence (${emp.home_radius}m)` : 'Home GPS Missing'}
                                        </span>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setBioTarget(emp)}
                                        className="py-2 px-3 bg-blue-900 hover:bg-blue-800 text-white text-xs font-bold rounded-lg"
                                    >
                                        {emp.has_biometrics ? 'Update Face' : 'Enroll Face'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setEditTarget({
                                                ...emp,
                                                home_lat: emp.home_lat ?? '',
                                                home_lon: emp.home_lon ?? '',
                                                home_radius: emp.home_radius ?? 50,
                                                address_text: emp.address_text ?? '',
                                                new_password: '',
                                            })
                                        }
                                        className="py-2 px-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-bold rounded-lg"
                                    >
                                        Edit Details
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {bioTarget && (
                <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
                    <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-center">
                            <h3 className="font-bold text-slate-800">
                                {bioTarget.has_biometrics ? 'Update Face' : 'Enroll Face'}: {bioTarget.full_name}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setBioTarget(null)}
                                className="text-slate-400 hover:text-slate-700 font-bold text-lg"
                            >
                                ×
                            </button>
                        </div>
                        <CameraCapture ref={reEnrollCamRef} aspectClass="aspect-[4/3]" />
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => setBioTarget(null)}
                                className="py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={bioLoading}
                                onClick={handleReEnrollBio}
                                className="py-2.5 bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs rounded-xl disabled:opacity-50"
                            >
                                {bioLoading ? 'Saving Face...' : 'Capture & Save Face'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {editTarget && (
                <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
                    <form
                        onSubmit={handleSaveEdit}
                        className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3 shadow-xl max-h-[90vh] overflow-y-auto"
                    >
                        <div className="flex justify-between items-center">
                            <h3 className="font-bold text-slate-800">Edit {editTarget.full_name}</h3>
                            <button
                                type="button"
                                onClick={() => setEditTarget(null)}
                                className="text-slate-400 hover:text-slate-700 font-bold text-lg"
                            >
                                ×
                            </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                                placeholder="Full Name"
                                required
                                value={editTarget.full_name}
                                onChange={(e) => setEditTarget({ ...editTarget, full_name: e.target.value })}
                                className={inputClass}
                            />
                            <select
                                value={editTarget.role}
                                onChange={(e) => setEditTarget({ ...editTarget, role: e.target.value })}
                                className={inputClass}
                            >
                                <option value="EMPLOYEE">Employee</option>
                                <option value="DEPT_HEAD">Department Head</option>
                                <option value="HR_MANAGER">HR Manager</option>
                                <option value="ADMIN">System Admin</option>
                            </select>
                            <select
                                value={editTarget.department_id || ''}
                                onChange={(e) => setEditTarget({ ...editTarget, department_id: e.target.value })}
                                className={inputClass}
                            >
                                {meta.departments.map((d) => (
                                    <option key={d.id} value={d.id}>{d.name}</option>
                                ))}
                            </select>
                            <select
                                value={editTarget.office_location_id || ''}
                                onChange={(e) => setEditTarget({ ...editTarget, office_location_id: e.target.value })}
                                className={inputClass}
                            >
                                {meta.offices.map((o) => (
                                    <option key={o.id} value={o.id}>{o.name}</option>
                                ))}
                            </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                            <input
                                placeholder="Home Lat"
                                type="number"
                                step="any"
                                value={editTarget.home_lat}
                                onChange={(e) => setEditTarget({ ...editTarget, home_lat: e.target.value })}
                                className={inputClass}
                            />
                            <input
                                placeholder="Home Lon"
                                type="number"
                                step="any"
                                value={editTarget.home_lon}
                                onChange={(e) => setEditTarget({ ...editTarget, home_lon: e.target.value })}
                                className={inputClass}
                            />
                            <input
                                placeholder="Radius (m)"
                                type="number"
                                min={10}
                                value={editTarget.home_radius}
                                onChange={(e) => setEditTarget({ ...editTarget, home_radius: e.target.value })}
                                className={inputClass}
                            />
                            <button
                                type="button"
                                onClick={captureGPSForEdit}
                                className="px-3 py-2 bg-blue-600 text-white text-xs font-bold rounded-lg"
                            >
                                Use GPS
                            </button>
                        </div>

                        <input
                            placeholder="Home Address Label"
                            value={editTarget.address_text}
                            onChange={(e) => setEditTarget({ ...editTarget, address_text: e.target.value })}
                            className={inputClass}
                        />

                        <input
                            placeholder="Reset Password (leave blank to keep current)"
                            type="password"
                            minLength={6}
                            value={editTarget.new_password}
                            onChange={(e) => setEditTarget({ ...editTarget, new_password: e.target.value })}
                            className={inputClass}
                        />

                        <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                            <input
                                type="checkbox"
                                checked={editTarget.is_active}
                                onChange={(e) => setEditTarget({ ...editTarget, is_active: e.target.checked })}
                            />
                            Account Active
                        </label>

                        <div className="grid grid-cols-2 gap-2 pt-2">
                            <button
                                type="button"
                                onClick={() => setEditTarget(null)}
                                className="py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl"
                            >
                                Cancel
                            </button>
                            <button
                                disabled={editLoading}
                                className="py-2.5 bg-blue-900 hover:bg-blue-800 text-white font-bold text-xs rounded-xl disabled:opacity-50"
                            >
                                {editLoading ? 'Saving...' : 'Save Changes'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
