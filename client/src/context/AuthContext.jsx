import { createContext, useContext, useState, useEffect, useMemo } from 'react';
import axios from 'axios';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(() => localStorage.getItem('token'));
    const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('token')));

    const localApiBase = 'http://localhost:5000/api';
    const apiBase = import.meta.env.DEV
        ? localApiBase
        : (import.meta.env.VITE_API_URL || localApiBase);

    const api = useMemo(() => {
        const instance = axios.create({ baseURL: apiBase });
        instance.interceptors.request.use((config) => {
            if (token) {
                config.headers.Authorization = `Bearer ${token}`;
            } else {
                delete config.headers.Authorization;
            }
            return config;
        });
        return instance;
    }, [apiBase, token]);

    useEffect(() => {
        if (!token) {
            localStorage.removeItem('token');
            return undefined;
        }

        localStorage.setItem('token', token);
        let cancelled = false;
        const fetchUser = async () => {
            try {
                const res = await api.get('/auth/me');
                if (!cancelled) setUser(res.data);
            } catch {
                if (!cancelled) setToken(null);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        fetchUser();

        return () => {
            cancelled = true;
        };
    }, [token, api]);

    const login = async (email, password) => {
        const res = await api.post('/auth/login', { email, password });
        setToken(res.data.token);
        setUser(res.data.user);
        return res.data;
    };

    const register = async (name, email, password) => {
        const res = await api.post('/auth/register', { name, email, password });
        setToken(res.data.token);
        setUser(res.data.user);
        return res.data;
    };

    const logout = () => {
        localStorage.removeItem('token');
        setToken(null);
        setUser(null);
        setLoading(false);
    };

    return (
        <AuthContext.Provider value={{ user, token, loading, login, register, logout, api }}>
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
