import React, { useState, useEffect, useCallback } from 'react';
import { Routes, Route, Link, Navigate, useNavigate } from 'react-router-dom';
import axios from 'axios';
// FIX: Restoring imports with the correct path and explicitly adding the .jsx extension
// to ensure the compiler can resolve the files within the 'components' folder.
import CountScreen from './components/CountScreen.jsx'; 
import SupervisorDashboard from './components/SupervisorDashboard.jsx'; 
import LoginScreen from './components/LoginScreen.jsx'; 
// FIX: Keeping the external icon import commented out to prevent compilation errors 
// from external libraries in this environment.
// import { BsBoxSeam, BsSpeedometer, BsDoorOpenFill } from 'react-icons/bs'; 

const API_BASE_URL = ''; // Use proxy

function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [validUsers, setValidUsers] = useState({});
  const [loadingUsers, setLoadingUsers] = useState(true);
  const navigate = useNavigate();

  // Function to fetch the authoritative list of users for validation
  const fetchValidUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
        const response = await axios.get(`${API_BASE_URL}/api/users`);
        // Assuming the response is { users: [...] }
        const usersArray = Array.isArray(response.data) ? response.data : (response.data?.users || []);
        
        // Convert array to the map structure needed for easy lookup
        const userMap = usersArray.reduce((acc, user) => {
            acc[user.user_id] = user;
            return acc;
        }, {});
        
        setValidUsers(userMap);
        console.log("App.jsx: Successfully loaded users for validation.");

    } catch (error) {
        console.error("App.jsx: Failed to fetch users for validation:", error);
        setValidUsers({}); 
    }
    setLoadingUsers(false);
  }, []); 

  // Fetch users on initial load and when explicitly refreshed (e.g., after user CRUD)
  useEffect(() => {
    fetchValidUsers();
  }, [fetchValidUsers]);


  // Login Handler
  const handleLogin = (userId) => {
    if (validUsers[userId]) {
      setCurrentUser(userId);
      setIsAuthenticated(true);
      
      // Redirect based on role after login
      const role = validUsers[userId].role;
      if (role === 'supervisor' || role === 'lead') {
        navigate('/supervisor');
      } else {
        // Counter redirects to the default path
        navigate('/');
      }
    } else {
      console.error("Login attempted with invalid user ID:", userId);
    }
  };

  // Logout Handler
  const handleLogout = () => {
    setCurrentUser(null);
    setIsAuthenticated(false);
    navigate('/login');
    // Re-fetch users list on logout to ensure data is fresh for the next login
    fetchValidUsers(); 
  };

  // Show a loading screen while user data is fetched
  if (loadingUsers) {
      return (
        <div className="p-6 text-center text-xl font-semibold text-gray-700 min-h-screen bg-gray-50 flex items-center justify-center">
            Loading Application Data...
        </div>
      );
  }
  
  // Conditional Rendering if NOT Authenticated
  if (!isAuthenticated) {
    return (
      <Routes>
        <Route path="/login" element={<LoginScreen onLogin={handleLogin} />} /> 
        {/* Redirect any other path to login if not authenticated */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  // --- Render Main App if Authenticated ---
  const userInfo = validUsers[currentUser]; 
  
  // Safety check: Should not happen if login logic is correct
  if (!userInfo) {
       handleLogout();
       return null;
  }

  const isSupervisorOrLead = userInfo.role === 'supervisor' || userInfo.role === 'lead';

  return (
    <div className="min-h-screen bg-gray-100 flex flex-col"> {/* Added flex flex-col for layout */}
      
      {/* --- Route Definitions (Protected) --- */}
      {/* Made this the main content area, it will grow to fill space */}
      <div className="p-0 sm:p-4 flex-grow"> 
        <Routes>
            
            {/* 1. Supervisor/Lead Dashboard Route */}
            <Route 
                path="/supervisor" 
                element={isSupervisorOrLead 
                    ? <SupervisorDashboard 
                        currentUser={currentUser} 
                        onUsersRefreshed={fetchValidUsers}
                      />
                    : <Navigate to="/" replace />
                }
            />

            {/* 2. Counter/Lead Default View Route (The FIX for blank screen) */}
            <Route 
                path="/" 
                element={
                    (userInfo.role === 'counter') 
                        ? <CountScreen currentUser={currentUser} /> 
                        : (userInfo.role === 'lead' || userInfo.role === 'supervisor') 
                            ? <Navigate to="/supervisor" replace />
                            : <CountScreen currentUser={currentUser} /> 
                } 
            />
            
            {/* Fallback for any other path while logged in */}
            <Route path="*" element={<Navigate to="/" replace />} />

        </Routes>
      </div>

      {/* Navigation Bar (Moved to the bottom) */}
      {/* This nav will now appear at the bottom of the content */}
      <nav className="bg-gray-800 text-white p-4 shadow-lg flex justify-between items-center mt-auto"> {/* Added mt-auto */}
        <div className="text-xl font-bold flex items-center gap-3">
            Inventory Count App - Draft Version by M. Bigdely - 10/2025
        </div>
        <div className="flex items-center gap-4">
            <span className="text-sm text-gray-300">Logged in as: {userInfo.name} ({userInfo.role})</span>

            {/* Conditional Navigation Links */}
            {isSupervisorOrLead && (
                <Link to="/supervisor" className="p-2 text-sm font-medium rounded-lg hover:bg-gray-700 flex items-center gap-1 transition-colors">
                     Supervisor Dashboard
                </Link>
            )}
            
            <button 
                onClick={handleLogout} 
                className="px-3 py-2 bg-red-600 text-white text-sm font-semibold rounded-lg shadow-md hover:bg-red-700 flex items-center gap-1 transition-colors"
            >
                Logout
            </button>
        </div>
      </nav>

    </div>
  );
}

export default App;