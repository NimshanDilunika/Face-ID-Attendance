import axios from 'axios';

const API_HOST =
    import.meta.env.VITE_API_URL ||
    (import.meta.env.DEV ? `http://${window.location.hostname}:8000/api/v1` : '/api/v1');

const api = axios.create({
    baseURL: API_HOST,
    timeout: 45000,
});

api.interceptors.request.use((config) => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
});

api.interceptors.response.use(
    (response) => response,
    (error) => {
        const requestUrl = error.config?.url || '';
        const isLoginRequest = requestUrl.includes('/auth/login');
        const isPunchFaceMismatch =
            requestUrl.includes('/attendance/punch') &&
            error.response?.data?.detail?.includes('Face mismatch');
        if (error.response?.status === 401 && !isLoginRequest && !isPunchFaceMismatch) {
            window.dispatchEvent(new Event('auth:unauthorized'));
        }
        return Promise.reject(error);
    }
);

export default api;
