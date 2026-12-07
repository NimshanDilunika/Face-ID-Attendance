import math

def calculate_haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)

    a = (math.sin(delta_phi / 2.0) ** 2 +
         math.cos(phi1) * math.cos(phi2) * math.sin(delta_lambda / 2.0) ** 2)
    a = min(1.0, max(0.0, a))
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return R * c

def evaluate_geofence(
    user_lat: float, user_lon: float,
    office_lat: float, office_lon: float, office_radius: int,
    home_lat: float, home_lon: float, home_radius: int
) -> tuple[str, str]:
    dist_office = calculate_haversine_distance(user_lat, user_lon, office_lat, office_lon)
    if dist_office <= office_radius:
        return "OFFICE", "AUTO_APPROVED"

    dist_home = calculate_haversine_distance(user_lat, user_lon, home_lat, home_lon)
    if dist_home <= home_radius:
        return "HOME", "AUTO_APPROVED"

    return "REMOTE", "PENDING"