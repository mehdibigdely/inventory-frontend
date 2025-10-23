import React, { useState, useEffect } from 'react';
// Removed: import axios from 'axios';
// Removed: const API_BASE_URL = ''; 

// Helper to format date/time
const formatDateTime = (isoString) => {
    if (!isoString) return '-';
    try { return new Date(isoString).toLocaleString(); } catch (e) { return 'Invalid Date'; }
};

// FIX: Ensure assignedTasks is correctly destructured from props
export default function AssignedTasksView({ users = [], assignedTasks = [] }) {
    
    // --- State/Error Management ---
    // Since the parent (SupervisorDashboard) fetches and manages assignedTasks state, 
    // we set loading and error to constant values or rely on the parent's handling.
    const loading = false; 
    const error = null;    


    // Function to get user name
    const getUserName = (userId) => {
        if (!userId) return '-';
        const user = users.find(u => u.user_id === userId);
        return user ? user.name : userId;
    };


    if (loading) return <p className="text-center py-4">Loading assigned tasks...</p>;
    if (error) return <p className="text-center py-4 text-red-500">{error}</p>;
    
    // This line now correctly accesses the assignedTasks prop
    if (assignedTasks.length === 0) return <p className="text-center py-4 text-gray-500">No tasks currently assigned.</p>; 

    return (
        <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                    <tr>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Assigned To</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Location</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Part No.</th>
                        <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th>
                         <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">1st Count By</th>
                    </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                    {assignedTasks.map((task) => (
                        <tr key={task.id} className="hover:bg-gray-50">
                            {/* Use assigned_to_name if available from backend, otherwise map */}
                            <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{task.assigned_to_name || getUserName(task.assigned_to)}</td> 
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{task.location_no}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{task.part_no}</td>
                            <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{task.status ?? '-'}</td>
                            {/* Use first_count_by_name if available from backend, otherwise map */}
                            <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-500">{task.first_count_by_name || getUserName(task.first_count_by)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}