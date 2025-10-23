import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { BsPencilSquare, BsTrash, BsPlusCircle } from 'react-icons/bs';

const API_BASE_URL = ''; // Use proxy
const ROLES = ['counter', 'lead', 'supervisor']; // Available roles

// Accept onUsersChange prop from SupervisorDashboard
export default function UserManagement({ onUsersChange }) {
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [isAddingUser, setIsAddingUser] = useState(false);
    const [editingUser, setEditingUser] = useState(null); // User object being edited
    const [formData, setFormData] = useState({ user_id: '', name: '', role: 'counter', code: '' });

    // --- Data Fetching ---
    const fetchUsers = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const response = await axios.get(`${API_BASE_URL}/api/users`);
            // NOTE: The parent (SupervisorDashboard) also fetches users, but this component 
            // manages its internal display state.
            setUsers(response.data?.users || []);
            console.log("UserManagement: Fetched users:", response.data?.users);
        } catch (err) {
            console.error("UserManagement: Error fetching users:", err);
            setError(`Failed to load users: ${err.response?.data?.detail || err.message}`);
        }
        setLoading(false);
    }, []); // useCallback ensures this function's reference is stable

    // Fetch users on component mount
    useEffect(() => {
        fetchUsers();
    }, [fetchUsers]); // Run once

    // --- Event Handlers ---
    const handleInputChange = (event) => {
        const { name, value } = event.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const startAdd = () => {
        console.log("UserManagement: Add User button clicked!"); // DEBUG
        setIsAddingUser(true);
        setEditingUser(null);
        setFormData({ user_id: '', name: '', role: 'counter', code: '' });
        setError(null);
    };

    const startEdit = (user) => {
        setEditingUser(user);
        setFormData({
            user_id: user.user_id,
            name: user.name,
            role: user.role,
            code: user.code
        });
        setIsAddingUser(false);
        setError(null);
    };

    const cancelEdit = () => {
        setEditingUser(null);
        setIsAddingUser(false);
        setFormData({ user_id: '', name: '', role: 'counter', code: '' });
        setError(null);
    };

    const handleSaveUser = async (event) => {
        event.preventDefault();
        setError(null);
        const url = editingUser
            ? `${API_BASE_URL}/api/users/${editingUser.user_id}`
            : `${API_BASE_URL}/api/users`;
        const method = editingUser ? 'put' : 'post';

        if (!formData.user_id.trim() || !formData.name.trim() || !formData.code.trim()) {
             setError("User ID, Name, and Code cannot be empty."); return;
        }
        if (!/^\d+$/.test(formData.code.trim())) {
             setError("Login Code must contain only numbers."); return;
        }

        try {
            const response = await axios[method](url, formData);
            alert(response.data.message);
            cancelEdit(); // Close form
            await fetchUsers(); // Refresh the user list
            
            // --- FIX: Notify parent component (SupervisorDashboard) to refresh data ---
            if (onUsersChange) {
                console.log("UserManagement: Successfully saved user, notifying parent to re-sync all data.");
                onUsersChange(); 
            }
            // --- END FIX ---

        } catch (err) {
            console.error(`Error ${editingUser ? 'updating' : 'adding'} user:`, err);
            setError(`Failed: ${err.response?.data?.detail || err.message}`);
        }
    };

     const handleDeleteUser = async (userToDelete) => {
        if (!userToDelete || !window.confirm(`Delete user '${userToDelete.name}' (${userToDelete.user_id})?`)) return;
        setError(null);
        try {
            const response = await axios.delete(`${API_BASE_URL}/api/users/${userToDelete.user_id}`);
            alert(response.data.message);
            await fetchUsers(); // Refresh the user list
            
            // --- FIX: Notify parent component (SupervisorDashboard) to refresh data ---
            if (onUsersChange) {
                console.log("UserManagement: Successfully deleted user, notifying parent to re-sync all data.");
                onUsersChange(); 
            }
            // --- END FIX ---
            
        } catch (err) {
             console.error("Error deleting user:", err);
             const detail = err.response?.data?.detail || "Unknown error";
             setError(`Delete Failed: ${detail}`);
             alert(`Delete Failed: ${detail}`);
        }
    };

    // --- Render Logic ---
    return (
        <div> {/* Main wrapper for this component */}
            <div className="flex justify-end items-center mb-4">
                {!editingUser && !isAddingUser && (
                    <button
                        onClick={startAdd}
                        className="px-3 py-1 bg-green-600 text-white text-sm font-semibold rounded shadow hover:bg-green-700 active:bg-green-800 flex items-center gap-1"
                    >
                        <BsPlusCircle /> Add User
                    </button>
                )}
            </div>

            {/* Add/Edit Form */}
            {(isAddingUser || editingUser) && (
                <form onSubmit={handleSaveUser} className="mb-6 p-4 border rounded bg-gray-50">
                    <h3 className="text-lg font-semibold mb-3">{editingUser ? `Edit User: ${editingUser.name}` : 'Add New User'}</h3>
                    {error && <p className="text-red-500 text-sm mb-3">{error}</p>}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                        {/* User ID - disabled only when editing */}
                        <div>
                            <label className="block text-sm font-medium text-gray-600 mb-1" htmlFor="user_id_form">User ID</label>
                            <input type="text" name="user_id" id="user_id_form" value={formData.user_id} onChange={handleInputChange} required className="w-full p-2 border border-gray-300 rounded disabled:bg-gray-100" disabled={!!editingUser} />
                            {editingUser && <p className="text-xs text-gray-500 mt-1">User ID cannot be changed.</p>}
                        </div>
                        {/* Other fields - NOT disabled */}
                        <div>
                            <label className="block text-sm font-medium text-gray-600 mb-1" htmlFor="name_form">Name</label>
                            <input type="text" name="name" id="name_form" value={formData.name} onChange={handleInputChange} required className="w-full p-2 border border-gray-300 rounded" />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-600 mb-1" htmlFor="role_form">Role</label>
                            <select name="role" id="role_form" value={formData.role} onChange={handleInputChange} required className="w-full p-2 border border-gray-300 rounded bg-white">
                                {ROLES.map(role => <option key={role} value={role}>{role}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-600 mb-1" htmlFor="code_form">Login Code (Numeric)</label>
                            <input type="text" name="code" id="code_form" value={formData.code} onChange={handleInputChange} required pattern="\d*" inputMode="numeric" className="w-full p-2 border border-gray-300 rounded" />
                        </div>
                    </div>
                    <div className="flex justify-end gap-3">
                        <button type="button" onClick={cancelEdit} className="px-4 py-1 bg-gray-300 text-gray-700 text-sm font-semibold rounded hover:bg-gray-400">Cancel</button>
                        <button type="submit" className="px-4 py-1 bg-blue-600 text-white text-sm font-semibold rounded shadow hover:bg-blue-700">Save User</button>
                    </div>
                </form>
            )}

            {/* User Table */}
            {loading ? (
                <p>Loading users...</p>
            ) : error && !users.length ? ( // Only show table error if users didn't load
                <p className="text-red-500 text-sm mt-3">{error}</p>
            ) : (
                <UserTable users={users} onEdit={startEdit} onDelete={handleDeleteUser} />
            )}
        </div>
    );
}

// --- UserTable Component (Moved from SupervisorDashboard) ---
function UserTable({ users, onEdit, onDelete }) {
    if (!users || users.length === 0) {
        return <p className="text-gray-500 text-center py-4">No users found.</p>;
    }
    return (
        <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                    <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">User ID</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Role</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Login Code</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                    </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                    {users.map((user) => (
                        <tr key={user.user_id} className="hover:bg-gray-50">
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{user.user_id}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{user.name}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{user.role}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700 font-mono">{user.code}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2">
                                <button onClick={() => onEdit(user)} className="text-indigo-600 hover:text-indigo-900" title="Edit"><BsPencilSquare /></button>
                                <button onClick={() => onDelete(user)} className="text-red-600 hover:text-red-900" title="Delete"><BsTrash /></button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}