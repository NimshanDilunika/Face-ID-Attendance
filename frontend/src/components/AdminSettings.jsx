import { useEffect, useState } from 'react';
import api from '../services/api';
import { getReliablePosition } from '../utils/geolocation';

export default function AdminSettings() {
    const [meta, setMeta] = useState({ departments: [], offices: [] });
    const [name, setName] = useState('');
    const [lat, setLat] = useState('');
    const [lon, setLon] = useState('');
    const [radius, setRadius] = useState(50);

    const [deptName, setDeptName] = useState('');
    const [deptCode, setDeptCode] = useState('');

    const [editingOffice, setEditingOffice] = useState(null);
    const [msg, setMsg] = useState(null);
    const [loading, setLoading] = useState(false);

    const loadMeta = async () => {
        try {
            const res = await api.get('/org/metadata');
            setMeta(res.data);
        } catch (err) {
            setMsg({ type: 'error', text: err.response?.data?.detail || 'Failed to load organization metadata.' });
        }
    };

    useEffect(() => {
        let active = true;
        api.get('/org/metadata')
            .then((res) => {
                if (active) setMeta(res.data);
            })
            .catch((err) => {
                if (active) setMsg({ type: 'error', text: err.response?.data?.detail || 'Failed to load organization metadata.' });
            });
        return () => { active = false; };
    }, []);

    const fillCurrentGps = async () => {
        try {
            const pos = await getReliablePosition();
            setLat(pos.latitude.toFixed(7));
            setLon(pos.longitude.toFixed(7));
            setMsg(null);
        } catch (err) {
            setMsg({ type: 'error', text: err.message });
        }
    };

    const addOffice = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMsg(null);
        const form = new FormData();
        form.append('name', name);
        form.append('latitude', lat);
        form.append('longitude', lon);
        form.append('radius_meters', radius);
        try {
            await api.post('/org/offices', form);
            setName('');
            setLat('');
            setLon('');
            setRadius(50);
            setMsg({ type: 'success', text: 'Office geofence added successfully.' });
            await loadMeta();
        } catch (err) {
            setMsg({ type: 'error', text: err.response?.data?.detail || 'Failed to add office geofence.' });
        } finally {
            setLoading(false);
        }
    };

    const saveOfficeEdit = async (e) => {
        e.preventDefault();
        if (!editingOffice) return;
        setLoading(true);
        const form = new FormData();
        form.append('name', editingOffice.name);
        form.append('latitude', editingOffice.lat);
        form.append('longitude', editingOffice.lon);
        form.append('radius_meters', editingOffice.radius);
        try {
            await api.put(`/org/offices/${editingOffice.id}`, form);
            setEditingOffice(null);
            setMsg({ type: 'success', text: 'Office updated successfully.' });
            await loadMeta();
        } catch (err) {
            setMsg({ type: 'error', text: err.response?.data?.detail || 'Failed to update office.' });
        } finally {
            setLoading(false);
        }
    };

    const deleteOffice = async (id) => {
        setMsg(null);
        try {
            await api.delete(`/org/offices/${id}`);
            setMsg({ type: 'success', text: 'Office removed.' });
            await loadMeta();
        } catch (err) {
            setMsg({ type: 'error', text: err.response?.data?.detail || 'Cannot delete office.' });
        }
    };

    const addDepartment = async (e) => {
        e.preventDefault();
        setLoading(true);
        setMsg(null);
        const form = new FormData();
        form.append('name', deptName);
        form.append('code', deptCode);
        try {
            await api.post('/org/departments', form);
            setDeptName('');
            setDeptCode('');
            setMsg({ type: 'success', text: 'Department added successfully.' });
            await loadMeta();
        } catch (err) {
            setMsg({ type: 'error', text: err.response?.data?.detail || 'Failed to add department.' });
        } finally {
            setLoading(false);
        }
    };

    const deleteDepartment = async (id) => {
        setMsg(null);
        try {
            await api.delete(`/org/departments/${id}`);
            setMsg({ type: 'success', text: 'Department removed.' });
            await loadMeta();
        } catch (err) {
            setMsg({ type: 'error', text: err.response?.data?.detail || 'Cannot delete department.' });
        }
    };

    return (
        <div className="max-w-4xl mx-auto bg-white p-4 sm:p-6 rounded-2xl shadow-sm border border-slate-200 mb-20 md:mb-0 space-y-6">
            <h2 className="text-lg sm:text-xl font-bold text-slate-800">Organization & Geofence Settings</h2>

            {msg && (
                <div
                    className={`p-2.5 rounded-lg text-xs font-bold text-center ${
                        msg.type === 'error'
                            ? 'bg-red-50 text-red-700 border border-red-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                >
                    {msg.text}
                </div>
            )}

            <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-700">Add Office Geofence</h3>
                <form onSubmit={addOffice} className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                    <input
                        placeholder="Office Name"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="px-3 py-2 border border-slate-300 rounded-lg text-sm sm:col-span-2"
                    />
                    <input
                        placeholder="Latitude"
                        type="number"
                        step="any"
                        required
                        value={lat}
                        onChange={(e) => setLat(e.target.value)}
                        className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                    <input
                        placeholder="Longitude"
                        type="number"
                        step="any"
                        required
                        value={lon}
                        onChange={(e) => setLon(e.target.value)}
                        className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                    <input
                        placeholder="Radius (m)"
                        type="number"
                        min="10"
                        required
                        value={radius}
                        onChange={(e) => setRadius(e.target.value)}
                        className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                    <div className="flex gap-1.5">
                        <button
                            type="button"
                            onClick={fillCurrentGps}
                            className="px-2.5 py-2 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 font-bold text-xs rounded-lg"
                            title="Use Current GPS"
                        >
                            GPS
                        </button>
                        <button
                            disabled={loading}
                            className="flex-1 bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white font-bold text-xs py-2 px-3 rounded-lg"
                        >
                            Add
                        </button>
                    </div>
                </form>
            </div>

            <div className="space-y-3">
                <h3 className="text-sm font-bold text-slate-700">Add Department</h3>
                <form onSubmit={addDepartment} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                    <input
                        placeholder="Department Name"
                        required
                        value={deptName}
                        onChange={(e) => setDeptName(e.target.value)}
                        className="px-3 py-2 border border-slate-300 rounded-lg text-sm sm:col-span-2"
                    />
                    <input
                        placeholder="Code (e.g. HR)"
                        required
                        value={deptCode}
                        onChange={(e) => setDeptCode(e.target.value)}
                        className="px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                    <button
                        disabled={loading}
                        className="bg-blue-900 hover:bg-blue-800 disabled:opacity-50 text-white font-bold text-xs py-2 px-4 rounded-lg"
                    >
                        Add Department
                    </button>
                </form>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                    <h3 className="font-bold text-sm text-slate-700">Active Office Geofences</h3>
                    <ul className="space-y-2 text-xs text-slate-600">
                        {meta.offices.map((o) => (
                            <li key={o.id} className="p-2.5 bg-white rounded-lg border border-slate-200">
                                {editingOffice?.id === o.id ? (
                                    <form onSubmit={saveOfficeEdit} className="space-y-2">
                                        <input
                                            value={editingOffice.name}
                                            onChange={(e) => setEditingOffice({ ...editingOffice, name: e.target.value })}
                                            className="w-full px-2 py-1 border rounded text-xs"
                                            required
                                        />
                                        <div className="grid grid-cols-3 gap-1">
                                            <input
                                                type="number"
                                                step="any"
                                                value={editingOffice.lat}
                                                onChange={(e) => setEditingOffice({ ...editingOffice, lat: e.target.value })}
                                                className="px-2 py-1 border rounded text-xs"
                                                required
                                            />
                                            <input
                                                type="number"
                                                step="any"
                                                value={editingOffice.lon}
                                                onChange={(e) => setEditingOffice({ ...editingOffice, lon: e.target.value })}
                                                className="px-2 py-1 border rounded text-xs"
                                                required
                                            />
                                            <input
                                                type="number"
                                                min="10"
                                                value={editingOffice.radius}
                                                onChange={(e) => setEditingOffice({ ...editingOffice, radius: e.target.value })}
                                                className="px-2 py-1 border rounded text-xs"
                                                required
                                            />
                                        </div>
                                        <div className="flex gap-1.5">
                                            <button className="px-2.5 py-1 bg-emerald-600 text-white rounded font-semibold">Save</button>
                                            <button
                                                type="button"
                                                onClick={() => setEditingOffice(null)}
                                                className="px-2.5 py-1 bg-slate-200 text-slate-700 rounded font-semibold"
                                            >
                                                Cancel
                                            </button>
                                        </div>
                                    </form>
                                ) : (
                                    <div className="flex items-center justify-between gap-2">
                                        <div>
                                            <div className="font-bold text-slate-800">{o.name}</div>
                                            <div>{o.lat}, {o.lon} ({o.radius}m)</div>
                                        </div>
                                        <div className="flex gap-1.5 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => setEditingOffice({ ...o })}
                                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 rounded font-semibold text-slate-700"
                                            >
                                                Edit
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => deleteOffice(o.id)}
                                                className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded font-semibold"
                                            >
                                                Delete
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="p-4 bg-slate-50 rounded-xl border border-slate-200 space-y-2.5">
                    <h3 className="font-bold text-sm text-slate-700">Departments</h3>
                    <ul className="space-y-2 text-xs text-slate-600">
                        {meta.departments.map((d) => (
                            <li
                                key={d.id}
                                className="p-2.5 bg-white rounded-lg border border-slate-200 flex items-center justify-between gap-2"
                            >
                                <span>
                                    <strong className="text-slate-800">{d.name}</strong> ({d.code})
                                </span>
                                <button
                                    type="button"
                                    onClick={() => deleteDepartment(d.id)}
                                    className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded font-semibold"
                                >
                                    Delete
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </div>
    );
}
