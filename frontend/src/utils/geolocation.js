export function haversineMeters(lat1, lon1, lat2, lon2) {
    const R = 6371000;
    const toRad = (deg) => (deg * Math.PI) / 180;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
    return R * c;
}

export function classifyZone(lat, lon, office, home) {
    if (office && typeof office.lat === 'number' && typeof office.lon === 'number') {
        const distOffice = haversineMeters(lat, lon, office.lat, office.lon);
        if (distOffice <= office.radius) {
            return { zone: 'OFFICE', distanceMeters: Math.round(distOffice), label: `Office (${office.name})` };
        }
    }
    if (home && typeof home.lat === 'number' && typeof home.lon === 'number') {
        const distHome = haversineMeters(lat, lon, home.lat, home.lon);
        if (distHome <= home.radius) {
            return { zone: 'HOME', distanceMeters: Math.round(distHome), label: 'Home Geofence' };
        }
    }
    const officeDist = office ? Math.round(haversineMeters(lat, lon, office.lat, office.lon)) : null;
    return { zone: 'REMOTE', distanceMeters: officeDist, label: 'Remote (Approval Required)' };
}

function requestPosition(options) {
    return new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, options);
    });
}

export async function getReliablePosition() {
    if (!window.isSecureContext && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
        throw new Error('Location requires HTTPS. Open this app over HTTPS.');
    }
    if (!navigator.geolocation) {
        throw new Error('Geolocation is not supported on this browser.');
    }

    try {
        const pos = await requestPosition({
            enableHighAccuracy: true,
            timeout: 8000,
            maximumAge: 10000,
        });
        return {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: Math.round(pos.coords.accuracy || 0),
            mode: 'high-accuracy',
        };
    } catch (err) {
        if (err?.code === 1) {
            throw new Error('Location permission denied. Enable location access in browser settings.', { cause: err });
        }
        try {
            const fallbackPos = await requestPosition({
                enableHighAccuracy: false,
                timeout: 12000,
                maximumAge: 30000,
            });
            return {
                latitude: fallbackPos.coords.latitude,
                longitude: fallbackPos.coords.longitude,
                accuracy: Math.round(fallbackPos.coords.accuracy || 0),
                mode: 'network-fallback',
            };
        } catch (fallbackErr) {
            if (fallbackErr?.code === 1) {
                throw new Error('Location permission denied. Enable location access in browser settings.', { cause: fallbackErr });
            }
            if (fallbackErr?.code === 3) {
                throw new Error('Location lookup timed out. Move near a window or check device GPS/Wi-Fi.', { cause: fallbackErr });
            }
            throw new Error('Unable to determine location. Ensure device Location Services are turned on.', { cause: fallbackErr });
        }
    }
}
