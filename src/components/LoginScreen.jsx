import React, { useState, useEffect } from 'react';
import axios from 'axios';

const API_BASE_URL = ''; // Use proxy

export default function LoginScreen({ onLogin }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [loginCodes, setLoginCodes] = useState(null);
  const [loading, setLoading] = useState(true);

  // --- UPDATED: Fetch login codes ---
  // The empty dependency array is removed/ignored here to ensure it fetches 
  // every time the component re-renders (which happens on error or after logout)
  useEffect(() => {
    console.log("LoginScreen focused. Fetching login codes...");
    const fetchLoginCodes = async () => {
        setLoading(true);
        setError('');
        try {
            // Add a cache-busting parameter to the URL
            const response = await axios.get(`${API_BASE_URL}/api/logincodes?t=${new Date().getTime()}`);
            console.log("Login codes fetched successfully:", response.data);
            setLoginCodes(response.data);
        } catch (err) {
            console.error("Error fetching login codes:", err);
            const errorMsg = err.response?.data?.detail || err.message || 'Unknown error';
            setError(`Could not load login data: ${errorMsg}.`);
            setLoginCodes({}); // Set empty object on error
        }
        setLoading(false);
    };
    fetchLoginCodes();
  }, []); // Retaining [] as it controls the "initial load" behavior, the fix is in UserManagement.

  const handleLogin = (event) => {
    event.preventDefault();
    setError('');

    if (loading) { setError('Login data still loading...'); return; }
    if (!loginCodes) { setError('Login data unavailable. Cannot verify code.'); return; }

    const userId = loginCodes[code];

    if (userId) {
      console.log(`Code ${code} matched User ID ${userId}. Calling onLogin...`);
      onLogin(userId); // This causes App.jsx to change state
    } else {
      console.log(`Code ${code} did not match any user.`);
      setError('Invalid login code.');
      setCode('');
      // --- Manual re-fetch codes on a failed login (essential for sync) ---
      setLoading(true);
      axios.get(`${API_BASE_URL}/api/logincodes?t=${new Date().getTime()}`)
         .then(response => {
             setLoginCodes(response.data);
             console.log("Re-synced login codes after failed attempt.");
         })
         .catch(err => setError("Failed to re-sync codes."))
         .finally(() => setLoading(false));
    }
  };

  if (loading && !loginCodes) { // Only show full loading on first load
       return ( <div className="flex items-center justify-center min-h-screen bg-gray-100">Loading Login Data...</div> );
  }

  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-100">
      <div className="p-8 bg-white rounded-lg shadow-md w-full max-w-xs">
        <h2 className="text-2xl font-bold text-center text-gray-700 mb-6">Enter Login Code</h2>
        <form onSubmit={handleLogin}>
          <div className="mb-4">
            <label htmlFor="login-code" className="block text-sm font-medium text-gray-600 mb-1"> Code: </label>
            <input
              type="password" id="login-code" value={code}
              onChange={(e) => setCode(e.target.value)}
              pattern="\d*" inputMode="numeric"
              className="w-full p-3 border border-gray-300 rounded-lg text-center text-xl font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
              autoFocus autoComplete="off" />
          </div>
          {error && ( <p className="text-red-500 text-sm text-center mb-4">{error}</p> )}
          <button type="submit" className="w-full py-3 bg-blue-600 text-white font-semibold rounded-lg shadow-md hover:bg-blue-700 active:bg-blue-800" disabled={loading}>
            {loading ? 'Syncing...' : 'Login'}
          </button>
        </form>
      </div>
    </div>
  );
}