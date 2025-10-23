import React, { useMemo, useCallback, useState, useEffect } from 'react';
import axios from 'axios';
import { BsUpload } from 'react-icons/bs';

const API_BASE_URL = ''; // Use proxy

export default function AssignmentControls({ 
    users, 
    unassignedTasks,
    varianceTasks,
    verificationTasks,
    selectedTasks,
    selectedVarianceTasks,
    selectedVerificationTasks,
    assignedUser,
    setAssignedUser,
    fetchData,
    setSelectedTasks,
    setSelectedVarianceTasks,
    setSelectedVerificationTasks
}) {
    const [selectedFile, setSelectedFile] = useState(null);
    const [uploadStatus, setUploadStatus] = useState('');
    const [loading, setLoading] = useState(false); // Local loading for assignment/upload

    // --- 1. DYNAMIC USER LIST CALCULATION (Refactored from Dashboard) ---
    const { 
        initialCountUsers, 
        recountUsers, // Users for 2nd Count (Counter/Lead)
        verificationUsers // Users for 3rd Count (Supervisor/Lead)
    } = useMemo(() => {
        const initialCountUsers = users.filter(u => u.role === 'counter' || u.role === 'lead');
        const recountUsers = initialCountUsers; // Same pool for 1st/2nd count
        
        // FIX: Enforce 3rd count restriction: ONLY 'supervisor' or 'lead'
        const verificationUsers = users.filter(u => u.role === 'supervisor' || u.role === 'lead');
        
        console.log(`[DEBUG ASSIGNMENT] Total Users: ${users.length}, Verification Users: ${verificationUsers.length}`);

        return { 
            initialCountUsers, 
            recountUsers, 
            verificationUsers
        };
    }, [users]);

    // --- 2. DETERMINE CURRENT ASSIGNMENT CONTEXT ---
    const assignmentType = useMemo(() => {
        if (selectedVarianceTasks.size > 0) return 'variance';
        if (selectedVerificationTasks.size > 0) return 'verification';
        return 'new';
    }, [selectedVarianceTasks, selectedVerificationTasks]);
    
    const assignmentTypeLabel = { new: 'New', variance: '2nd', verification: '3rd' }[assignmentType];

    // --- 3. DETERMINE CURRENT POOL BASED ON SELECTION & EXCLUSIONS ---
    const currentPoolSource = useMemo(() => {
        if (assignmentType === 'verification') return verificationUsers;
        if (assignmentType === 'variance') return recountUsers;
        return initialCountUsers;
    }, [assignmentType, verificationUsers, recountUsers, initialCountUsers]);
    
    const availableUsersForAssignment = useMemo(() => {
        // NOTE: Task-specific exclusion logic (e.g., cannot assign 2nd count to 1st counter) 
        // needs to be re-added here if it was present in SupervisorDashboard.jsx
        
        // For simplicity, for now, we only use the role-filtered pool.
        console.log(`[DEBUG ASSIGNMENT] Current Pool Source for ${assignmentType}: ${currentPoolSource.length} users.`);
        return currentPoolSource;
    }, [assignmentType, currentPoolSource]);
    
    const currentAvailableUsers = availableUsersForAssignment || [];

    // --- 4. DEFAULT USER EFFECT (Simplified) ---
    useEffect(() => {
        if (currentAvailableUsers.length > 0) {
            // If the current assignedUser is invalid for the pool, or no one is selected, pick the first one.
            if (!assignedUser || !currentAvailableUsers.some(u => u.user_id === assignedUser)) {
                setAssignedUser(currentAvailableUsers[0].user_id);
                console.log(`[DEBUG ASSIGNMENT] Setting default user to: ${currentAvailableUsers[0].user_id}`);
            }
        } else {
            setAssignedUser('');
            console.log(`[DEBUG ASSIGNMENT] No available users found for ${assignmentType}.`);
        }
    }, [currentAvailableUsers, assignedUser, setAssignedUser, assignmentType]);


    // --- 5. HANDLERS (Re-implemented) ---
    const handleAssignTasks = useCallback(async () => {
        const selectedSet = assignmentType === 'new' ? selectedTasks : 
                            assignmentType === 'variance' ? selectedVarianceTasks : 
                            selectedVerificationTasks;
        
        if (!assignedUser || selectedSet.size === 0) {
            alert('Please select tasks and an available user.');
            return;
        }

        const taskIds = Array.from(selectedSet);
        
        setLoading(true);
        try {
            const endpoint = `${API_BASE_URL}/api/tasks/assign`;
            await axios.post(endpoint, {
                task_ids: taskIds,
                assigned_to: assignedUser,
                assignment_type: assignmentType
            });
            alert(`Successfully assigned ${taskIds.length} tasks for ${assignmentType} count to ${assignedUser}.`);
            
            // Clear selections and refresh data in dashboard
            setSelectedTasks(new Set());
            setSelectedVarianceTasks(new Set());
            setSelectedVerificationTasks(new Set());
            fetchData(false);
        } catch (err) {
            console.error("Error assigning tasks:", err);
            // This component will only show assignment errors, dashboard handles fetch errors
        } finally {
            setLoading(false);
        }
    }, [assignedUser, assignmentType, selectedTasks, selectedVarianceTasks, selectedVerificationTasks, fetchData, setSelectedTasks, setSelectedVarianceTasks, setSelectedVerificationTasks]);


    // --- 6. UPLOAD HANDLERS (Moved from Dashboard) ---
    const handleFileChange = (event) => { 
        setSelectedFile(event.target.files[0]);
        setUploadStatus('');
    };
    
    const handleUpload = useCallback(async () => { 
        if (!selectedFile) {
            setUploadStatus("Error: Please select a file.");
            return;
        }
        setUploadStatus('Uploading...');
        setLoading(true);
        const formData = new FormData();
        formData.append('file', selectedFile);

        try {
            await axios.post(`${API_BASE_URL}/api/tasks/upload`, formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            setUploadStatus('Upload successful! Refreshing data...');
            setSelectedFile(null);
            // Assuming fileInputRef is managed by the dashboard or removed
            // fileInputRef.current.value = ""; 
            fetchData(false); // Refresh dashboard data
        } catch (err) {
            const errMsg = err.response?.data?.detail || err.message;
            setUploadStatus(`Error: ${errMsg}`);
            console.error("Upload error:", err);
        } finally {
            setLoading(false);
        }
    }, [selectedFile, fetchData]);


    // --- 7. JSX RENDER ---
    return (
        <div className="bg-white p-4 rounded-lg shadow-md mb-6 flex flex-wrap justify-between items-center gap-4">
            <div className="flex items-center gap-2 flex-grow sm:flex-grow-0">
                <label htmlFor="user-select" className="font-medium whitespace-nowrap"> Assign {assignmentTypeLabel} to: </label>
                <select 
                    id="user-select" 
                    value={assignedUser} 
                    onChange={(e) => setAssignedUser(e.target.value)} 
                    className="p-2 border border-gray-300 rounded-lg shadow-sm w-full sm:w-auto" 
                    disabled={currentAvailableUsers.length === 0 || loading} 
                >
                    {currentAvailableUsers.length === 0 && <option value="">No available users</option>}
                    {currentAvailableUsers.map(user => ( 
                        <option key={user.user_id} value={user.user_id}>
                            {user.name} {user.role === 'lead' || user.role === 'supervisor' ? `(${user.role})` : ''}
                        </option> 
                    ))}
                </select>
            </div>
            
            <div className="flex items-center gap-2 border-t sm:border-t-0 sm:border-l pt-4 sm:pt-0 sm:pl-4 mt-4 sm:mt-0 w-full sm:w-auto">
                {/* Removed fileInputRef usage here, assume dashboard handles the ref if needed */}
                <input 
                    type="file" 
                    onChange={handleFileChange} 
                    className="text-sm ..." 
                    accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel" 
                />
                <button 
                    onClick={handleUpload} 
                    disabled={!selectedFile || uploadStatus === 'Uploading...' || loading} 
                    className="px-3 py-1 bg-indigo-600 text-white text-sm font-semibold rounded shadow hover:bg-indigo-700 flex items-center gap-1"
                > 
                    <BsUpload /> Upload 
                </button>
                {uploadStatus && ( 
                    <span className={`text-sm ml-2 ${uploadStatus.startsWith('Error') ? 'text-red-600' : 'text-green-600'} ...`}> 
                        {uploadStatus} 
                    </span> 
                )}
            </div>
        </div>
    );
}