import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import axios from 'axios';
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { BsUpload, BsPencilSquare, BsTrash, BsPlusCircle, BsArrowClockwise, BsChevronDown, BsChevronUp, BsDownload } from 'react-icons/bs';
import { CSVLink } from "react-csv";
import TaskExportButton from './TaskExportButton';
import AssignedTasksView from './AssignedTasksView';
import UserManagement from './UserManagement'; // Ensure UserManagement is imported

// --- CONFIGURATION ---
const API_BASE_URL = ''; // Use proxy
const PIE_COLORS = ['#FF8042', '#FFBB28', '#0088FE', '#00C49F', '#AF19FF'];
const ROLES = ['counter', 'lead', 'supervisor']; // Available roles

// --- Helper: Collapsible Section Component ---
function CollapsibleSection({ title, titleColor = 'text-gray-800', borderColor = 'border-gray-500', children, defaultOpen = false }) {
    const [isOpen, setIsOpen] = useState(defaultOpen);
    return ( <div className={`bg-white rounded-lg shadow-md mb-6 border-l-4 ${borderColor}`}> <button onClick={() => setIsOpen(!isOpen)} className={`w-full flex justify-between items-center p-4 focus:outline-none ${titleColor} text-left`} aria-expanded={isOpen} > <h2 className={`text-xl md:text-2xl font-bold`}>{title}</h2> {isOpen ? <BsChevronUp /> : <BsChevronDown />} </button> {isOpen && ( <div className="p-4 md:p-6 pt-0"> {children} </div> )} </div> );
}

// --- Helper: Format DateTime ---
const formatDateTime = (isoString) => { if (!isoString) return '-'; try { return new Date(isoString).toLocaleString(); } catch (e) { return 'Invalid Date'; } };

// --- Helper: Standard CSV Headers ---
const ALL_CSV_HEADERS = [
    { label: "Task ID", key: "id" }, { label: "Location No", key: "location_no" }, { label: "Part No", key: "part_no" },
    { label: "Part Description", key: "part_description" }, { label: "Count Report No", key: "count_report_no" },
    { label: "On Hand Qty", key: "on_hand_qty" }, { label: "Final Count", key: "final_count" }, { label: "Variance", key: "variance" },
    { label: "Status", key: "status" }, { label: "Assigned To ID", key: "assigned_to" }, { label: "Assigned To Name", key: "assigned_to_name" },
    { label: "Reason Code", key: "final_reason_code" },
    { label: "1st Count", key: "first_count" }, { label: "1st Count By ID", key: "first_count_by" }, { label: "1st Count By Name", key: "first_count_by_name" },
    { label: "1st Count Time", key: "first_count_time_formatted" }, { label: "1st Loc Skip", key: "first_loc_scan_skipped_formatted" }, { label: "1st Notes", key: "first_count_notes" },
    { label: "2nd Count", key: "second_count" }, { label: "2nd Count By ID", key: "second_count_by" }, { label: "2nd Count By Name", key: "second_count_by_name" },
    { label: "2nd Count Time", key: "second_count_time_formatted" }, { label: "2nd Loc Skip", key: "second_loc_scan_skipped_formatted" },
    { label: "3rd Count", key: "verification_count" }, { label: "3rd Count By ID", key: "verification_count_by" }, { label: "3rd Count By Name", key: "verification_count_by_name" },
    { label: "3rd Count Time", key: "verification_count_time_formatted" }, { label: "3rd Loc Skip", key: "verification_loc_scan_skipped_formatted" },
];


// --- Main SupervisorDashboard Component ---
export default function SupervisorDashboard({ currentUser, onUsersRefreshed }) {
    // --- STATE VARIABLES ---
    const [analytics, setAnalytics] = useState(null);
    const [unassignedTasks, setUnassignedTasks] = useState([]);
    const [varianceTasks, setVarianceTasks] = useState([]);
    const [verificationTasks, setVerificationTasks] = useState([]);
    const [approvalTasks, setApprovalTasks] = useState([]);
    const [completedTasks, setCompletedTasks] = useState([]);
    const [assignedTasks, setAssignedTasks] = useState([]); 
    const [users, setUsers] = useState([]); // Master user list

    const [selectedTasks, setSelectedTasks] = useState(new Set());
    const [selectedVarianceTasks, setSelectedVarianceTasks] = useState(new Set());
    const [selectedVerificationTasks, setSelectedVerificationTasks] = useState(new Set());

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [assignedUser, setAssignedUser] = useState(''); 

    const [selectedFile, setSelectedFile] = useState(null);
    const [uploadStatus, setUploadStatus] = useState('');
    const fileInputRef = useRef(null);

    // User Management State (kept here for simplicity as originally structured)
    const [userManagementError, setUserManagementError] = useState('');
    const [isAddingUser, setIsAddingUser] = useState(false);
    const [editingUser, setEditingUser] = useState(null);
    const [formData, setFormData] = useState({ user_id: '', name: '', role: 'counter', code: '' });

    // State for CSV Export
    const [csvExportData, setCsvExportData] = useState({ data: [], headers: [], filename: '' });
    const [isPreparingExport, setIsPreparingExport] = useState(false);
    const csvLinkRef = useRef(null);


    // --- DATA FETCHING (Stabilized with useCallback and Object Wrapper Fix) ---
    const fetchData = useCallback(async (showLoading = true) => {
         if (showLoading) setLoading(true);
         setError(null); setUserManagementError('');
         console.log("--- Starting Dashboard fetchData ---");
         let fetchError = null;

         // FIX A: Use an object wrapper to maintain scope alignment
         let syncData = { userList: [] }; 

        const processResult = (result, name, setter, defaultValue = [], isObject = false) => {
            if (result.status === 'rejected') {
                const errorMsg = `${name}: ${result.reason?.response?.data?.detail || result.reason?.message || 'Unknown error'}`;
                console.error("Fetch error:", errorMsg);
                fetchError = (fetchError ? fetchError + '; ' : '') + errorMsg;
                if (setter) setter(isObject ? null : defaultValue);
            } 
            else if (result.value && setter) {
                if (isObject) { setter(result.value.data || null); }
                else if (name === 'Users') {//name === 'users'
                    // FIX: Assume API returns an array of users directly under result.value.data, 
                    // or fall back to an empty array if data is missing or not an array.
                    const fetchedUsers = Array.isArray(result.value.data) ? result.value.data : (result.value.data?.users || []);
                    
                    syncData.userList = fetchedUsers; // FIX B: Update the property of the object wrapper

                    console.log(`[DEBUG FETCH] Extracted Users Count for state update: ${fetchedUsers.length}`);
                    
                    setter(fetchedUsers); // Updates the ASYNC 'users' state
                }
                else { setter(result.value.data?.tasks || []); }
            }
        };

         
         try {
             const results = await Promise.allSettled([
                 axios.get(`${API_BASE_URL}/api/dashboard/analytics`),
                 axios.get(`${API_BASE_URL}/api/tasks/unassigned`),
                 axios.get(`${API_BASE_URL}/api/tasks/variance`),
                 axios.get(`${API_BASE_URL}/api/tasks/verification`),
                 axios.get(`${API_BASE_URL}/api/tasks/approval`),
                 axios.get(`${API_BASE_URL}/api/tasks/completed`),
                 axios.get(`${API_BASE_URL}/api/users`), 
                 axios.get(`${API_BASE_URL}/api/tasks/assigned/all`),
             ]);
             console.log("Dashboard API Fetch Results:", results);

             // Process all results (sets the 'users' state and syncData.userList)
             processResult(results[0], 'Analytics', setAnalytics, null, true);
             processResult(results[1], 'Unassigned', setUnassignedTasks);
             processResult(results[2], 'Variance', setVarianceTasks);
             processResult(results[3], 'Verification', setVerificationTasks);
             processResult(results[4], 'Approval', setApprovalTasks);
             processResult(results[5], 'Completed', setCompletedTasks);
             processResult(results[6], 'Users', setUsers); 
             processResult(results[7], 'Assigned', setAssignedTasks);
                    
            // FIX C: Default assignment logic uses the property of the object wrapper (runs synchronously after processing)
            if (syncData.userList.length > 0 && !assignedUser) { //
                const defaultUser = syncData.userList.find(u => u.role === 'counter' || u.role === 'lead');
                if (defaultUser) setAssignedUser(defaultUser.user_id);
            }


             if (fetchError) setError(`Failed to load some dashboard data: ${fetchError}. Check API/Proxy.`);


         } catch (err) { 
             console.error("Critical error fetching supervisor data:", err);
             setError(`Critical error loading dashboard: ${err.message}.`);
         }
         if (showLoading) setLoading(false);
         console.log("--- Finished Dashboard fetchData ---");
    }, [assignedUser, setUsers, setAssignedUser, setError, setLoading, setAnalytics, setUnassignedTasks, setVarianceTasks, setVerificationTasks, setApprovalTasks, setCompletedTasks, setAssignedTasks]); 
    
    // --- EFFECT ---
    useEffect(() => { fetchData(); }, [fetchData]); 

    // --- User Management Change Handler (Calls App.jsx refresh) ---
    const handleUserChangeAndRefresh = useCallback(async () => {
        await fetchData(false); 
        if (onUsersRefreshed) {
            console.log("Dashboard: User change detected, notifying App.jsx to re-sync users for validation.");
            onUsersRefreshed();
        }
    }, [fetchData, onUsersRefreshed]);


    // --- DYNAMIC USER LIST CALCULATION (useMemo: Reads ASYNC users state) ---
    const { 
        initialCountUsers, 
        recountUsers, 
        verificationUsers 
    } = useMemo(() => {
        if (!Array.isArray(users)) { 
            console.log("[DEBUG USER POOL] ERROR: Users array is null or not an array.");
            return { initialCountUsers: [], recountUsers: [], verificationUsers: [] };
        }
        
        // 1. Pool for 1st/2nd Count: Counters and Leads
        const initialCountUsers = users.filter(u => u.role === 'counter' || u.role === 'lead'); 
        const recountUsers = initialCountUsers; 
        
        // 2. Pool for 3rd Count (Verification): ONLY Supervisors and Leads
        const verificationUsers = users.filter(u => u.role === 'supervisor' || u.role === 'lead');
        
        console.log(`[DEBUG USER POOL] Total Users fetched: ${users.length}`);
        console.log(`[DEBUG USER POOL] 1st/2nd Count Pool (Counter/Lead): ${initialCountUsers.length}`);
        console.log(`[DEBUG USER POOL] 3rd Count Pool (Supervisor/Lead): ${verificationUsers.length}`);

        return { initialCountUsers, recountUsers, verificationUsers };
    }, [users]);

    // --- Determine Current Available Pool (Exclusion Logic) ---
    const availableUsersForAssignment = useMemo(() => {
        let excludedUserIds = new Set();
        let userPool = initialCountUsers; 

        let assignmentContext = 'new'; 

        if (selectedVarianceTasks.size > 0) {
            assignmentContext = '2nd (Recount)';
            userPool = recountUsers;
            varianceTasks.forEach(task => { 
                if (selectedVarianceTasks.has(task.id) && task.first_count_by) {
                    excludedUserIds.add(task.first_count_by);
                }
            });
        } else if (selectedVerificationTasks.size > 0) {
            assignmentContext = '3rd (Verification)';
            userPool = verificationUsers;
            verificationTasks.forEach(task => {
                if (selectedVerificationTasks.has(task.id)) {
                    if (task.first_count_by) excludedUserIds.add(task.first_count_by);
                    if (task.second_count_by) excludedUserIds.add(task.second_count_by);
                }
            });
        }
        
        const available = userPool.filter(user => !excludedUserIds.has(user.user_id));
        
        console.log(`[DEBUG ASSIGNMENT] Current Context: ${assignmentContext}`);
        console.log(`[DEBUG ASSIGNMENT] Base Pool Size: ${userPool.length}`);
        console.log(`[DEBUG ASSIGNMENT] Excluded IDs: ${Array.from(excludedUserIds)}`);
        console.log(`[DEBUG ASSIGNMENT] FINAL Available Users: ${available.length}`);


        return available;
        
    }, [selectedVarianceTasks, selectedVerificationTasks, varianceTasks, verificationTasks, initialCountUsers, recountUsers, verificationUsers]);

    //const currentAvailableUsers = availableUsersForAssignment || [];

    // --- Effect to update assignedUser (Default Assignment) ---
     useEffect(() => {
        // If no tasks are selected, the default pool is the initialCountUsers
        let poolToCheck = initialCountUsers;
        if (selectedVarianceTasks.size > 0) poolToCheck = availableUsersForAssignment;
        else if (selectedVerificationTasks.size > 0) poolToCheck = availableUsersForAssignment;
        
        const safePool = Array.isArray(poolToCheck) ? poolToCheck : [];

        if (safePool.length > 0) { 
            // Only set if the current assignedUser is invalid or null/empty
            if (!assignedUser || !safePool.some(u => u.user_id === assignedUser)) {
                setAssignedUser(safePool[0].user_id);
            }
        }
        else if (assignedUser !== '') { 
            setAssignedUser(''); // Clear selection if no user is available
        }
     }, [availableUsersForAssignment, initialCountUsers, assignedUser, setAssignedUser, selectedVarianceTasks, selectedVerificationTasks]);


    // --- EVENT HANDLERS ---
    const handleSelectTask = (id, type) => {
        const stateMap = { 'new': { setter: setSelectedTasks }, 'variance': { setter: setSelectedVarianceTasks }, 'verification': { setter: setSelectedVerificationTasks } };
        const current = stateMap[type]; if (!current) return;
        Object.keys(stateMap).forEach(key => { if (key !== type) stateMap[key].setter(new Set()); });
        current.setter(prev => { const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id); return next; });
    };
    const handleAssignTasks = async (type) => { 
        const selectedSet = type === 'new' ? selectedTasks : 
                            type === 'variance' ? selectedVarianceTasks : 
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
                assign_to_user: assignedUser, // <-- FIXED: Use the key expected by the backend
                assignment_type: type
            });
            alert(`Successfully assigned ${taskIds.length} tasks for ${type} count to ${assignedUser}.`);
            
            // Clear selections and refresh data
            setSelectedTasks(new Set());
            setSelectedVarianceTasks(new Set());
            setSelectedVerificationTasks(new Set());
            fetchData(false);
        } catch (err) {
            console.error("Error assigning tasks:", err);
            let errMsg = err.response?.data?.detail;
            if (typeof errMsg === 'object' && errMsg !== null) {
                // If 'detail' is an object (e.g., validation errors), stringify it for readability
                errMsg = JSON.stringify(errMsg); 
            } else {
                // Fallback to the general error message
                errMsg = errMsg || err.message;
            }
            setError(`Failed to assign tasks: ${errMsg}`);
        } finally {
            setLoading(false);
        }
    };
    const handleApproveTask = async (taskId) => { 
        if (!window.confirm(`Are you sure you want to APPROVE task ${taskId}?`)) return;
        setLoading(true);
        try {
            await axios.post(`${API_BASE_URL}/api/tasks/approve/${taskId}`);
            alert(`Task ${taskId} approved.`);
            fetchData(false);
        } catch (err) {
            console.error("Error approving task:", err);
            setError(`Failed to approve task: ${err.response?.data?.detail || err.message}`);
            setLoading(false);
        }
    };
    const handleFileChange = (event) => { 
        setSelectedFile(event.target.files[0]);
        setUploadStatus('');
    };
    const handleUpload = async () => { 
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
            setUploadStatus('Upload successful!');
            setSelectedFile(null);
            if (fileInputRef.current) fileInputRef.current.value = ""; 
            fetchData(false); 
        } catch (err) {
            const errMsg = err.response?.data?.detail || err.message;
            setUploadStatus(`Error: ${errMsg}`);
            console.error("Upload error:", err);
        } finally {
            setLoading(false);
        }
    };
    const handlePrepareExport = (dataType) => { 
        if (isPreparingExport) return;
        setIsPreparingExport(true);
        setCsvExportData({ data: [], headers: [], filename: '' }); 

        const rawTasks = dataType === 'completed' ? completedTasks : [];
        if (rawTasks.length === 0) {
            alert("No completed tasks to export.");
            setIsPreparingExport(false);
            return;
        }

        const taskData = rawTasks.map(task => {
            const variance = (task.final_count ?? task.on_hand_qty ?? 0) - (task.on_hand_qty ?? 0);
            return {
                ...task,
                assigned_to_name: users.find(u => u.user_id === task.assigned_to)?.name || task.assigned_to,
                first_count_by_name: users.find(u => u.user_id === task.first_count_by)?.name || task.first_count_by,
                second_count_by_name: users.find(u => u.user_id === task.second_count_by)?.name || task.second_count_by,
                verification_count_by_name: users.find(u => u.user_id === task.verification_count_by)?.name || task.verification_count_by,
                variance: variance
            };
        });

        setCsvExportData({
            data: taskData,
            headers: ALL_CSV_HEADERS,
            filename: `${dataType}_tasks_${new Date().toISOString().slice(0, 10)}.csv`
        });

        setTimeout(() => {
            csvLinkRef.current.link.click();
            setIsPreparingExport(false);
        }, 100);
    };

    // User Management Handlers (retains original structure)
    const handleInputChange = (event) => { const { name, value } = event.target; setFormData(prev => ({ ...prev, [name]: value })); };
    const startEdit = (user) => { setEditingUser(user); setFormData({ user_id: user.user_id, name: user.name, role: user.role, code: user.code }); setIsAddingUser(false); setUserManagementError(''); };
    const cancelEdit = () => { setEditingUser(null); setIsAddingUser(false); setFormData({ user_id: '', name: '', role: 'counter', code: '' }); setUserManagementError(''); };
    const handleSaveUser = async (event) => {
        event.preventDefault(); setUserManagementError('');
        const url = editingUser ? `${API_BASE_URL}/api/users/${editingUser.user_id}` : `${API_BASE_URL}/api/users`;
        const method = editingUser ? 'put' : 'post';
        if (!formData.user_id.trim() || !formData.name.trim() || !formData.code.trim()) { setUserManagementError("ID, Name, Code required."); return; }
        if (!/^\d+$/.test(formData.code.trim())) { setUserManagementError("Code must be numeric."); return; }
        try { const response = await axios[method](url, formData); alert(response.data.message); cancelEdit(); fetchData(false); }
        catch (err) { console.error(`Save user error:`, err); setUserManagementError(`Failed: ${err.response?.data?.detail || err.message}`); }
    };
     const handleDeleteUser = async (userToDelete) => {
        if (!userToDelete || !window.confirm(`Delete user '${userToDelete.name}' (${userToDelete.user_id})?`)) return;
        setUserManagementError('');
        try { const response = await axios.delete(`${API_BASE_URL}/api/users/${userToDelete.user_id}`); alert(response.data.message); fetchData(false); }
        catch (err) { console.error("Delete error:", err); const detail = err.response?.data?.detail || "Unknown error"; setUserManagementError(`Delete Failed: ${detail}`); alert(`Delete Failed: ${detail}`); }
    };


    // --- CONDITIONAL RENDERING ---
    if (loading) return <div className="p-6 text-center text-lg">Loading Dashboard...</div>;
    if (error && (!users.length && !analytics)) return <div className="p-6 text-center text-lg text-red-500">{error}</div>;

    let assignmentType = 'new';
    if (selectedVarianceTasks.size > 0) assignmentType = 'variance';
    else if (selectedVerificationTasks.size > 0) assignmentType = 'verification';
    const assignmentTypeLabel = { new: 'New', variance: '2nd', verification: '3rd' }[assignmentType];
    const currentAvailableUsers = assignmentType === 'new' ? initialCountUsers : availableUsersForAssignment; // Use initialCountUsers for 'new'

    return (
        <div className="p-6 bg-gray-100 min-h-screen font-sans">
            {/* --- HEADER + REFRESH --- */}
            <div className="flex justify-between items-center mb-6">
                <h1 className="text-3xl font-bold text-gray-800">Supervisor Dashboard</h1>
                <button onClick={() => fetchData(false)} className="px-3 py-1 bg-blue-500 text-white text-sm font-semibold rounded shadow hover:bg-blue-600 flex items-center gap-1" title="Refresh Data"> <BsArrowClockwise /> Refresh </button>
            </div>
             {error && <div className="p-3 mb-4 text-center text-sm text-yellow-700 bg-yellow-100 rounded border border-yellow-300">{error}</div>}


            {/* Analytics */}
            <CollapsibleSection title="Analytics Overview" borderColor="border-indigo-500" defaultOpen={true}>
                {analytics ? (
                     <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        <div className="bg-white p-6 rounded-lg shadow-md"> <h3 className="font-bold text-lg mb-4 text-gray-700">Live Queues</h3> <div className="space-y-3"> {(analytics.live_status || []).map(q => ( <div key={q.name}> <p className="font-medium text-sm">{q.name}</p> <p className="font-bold text-3xl text-blue-600">{q.progress}</p> </div> ))} </div> </div>
                        <div className="bg-white p-6 rounded-lg shadow-md"> <h3 className="font-bold text-lg mb-4 text-gray-700">Top Variance Reasons</h3> <ResponsiveContainer width="100%" height={200}> <PieChart> <Pie data={analytics.variance_reasons || []} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} fill="#8884d8" label> {(analytics.variance_reasons || []).map((entry, index) => <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />)} </Pie><Tooltip /> </PieChart> </ResponsiveContainer> </div>
                        <div className="bg-white p-6 rounded-lg shadow-md"> <h3 className="font-bold text-lg mb-4 text-gray-700">Count Accuracy</h3> <ResponsiveContainer width="100%" height={200}> <BarChart data={analytics.count_accuracy || []} layout="vertical" margin={{ left: 30 }}> <XAxis type="number" /><YAxis dataKey="name" type="category" width={100} /> <Tooltip /><Bar dataKey="value" fill="#8884d8" /> </BarChart> </ResponsiveContainer> </div>
                     </div>
                ) : <p>Analytics data unavailable.</p>}
            </CollapsibleSection>

            {/* Controls Row (Assignment and Upload) */}
            <div className="bg-white p-4 rounded-lg shadow-md mb-6 flex flex-wrap justify-between items-center gap-4">
                <div className="flex items-center gap-2 flex-grow sm:flex-grow-0">
                    <label htmlFor="user-select" className="font-medium whitespace-nowrap"> Assign {assignmentTypeLabel} to: </label>
                    <select id="user-select" value={assignedUser} onChange={(e) => setAssignedUser(e.target.value)} className="p-2 border border-gray-300 rounded-lg shadow-sm w-full sm:w-auto" disabled={currentAvailableUsers.length === 0 || loading} >
                        {currentAvailableUsers.length === 0 && <option value="">No available users</option>}
                        {currentAvailableUsers.map(user => ( <option key={user.user_id} value={user.user_id}>{user.name} {user.role === 'lead' || user.role === 'supervisor' ? `(${user.role})` : ''}</option> ))}
                    </select>
                </div>
                <div className="flex items-center gap-2 border-t sm:border-t-0 sm:border-l pt-4 sm:pt-0 sm:pl-4 mt-4 sm:mt-0 w-full sm:w-auto">
                    <input type="file" ref={fileInputRef} onChange={handleFileChange} className="text-sm text-gray-500 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 max-w-[200px] xs:max-w-xs" accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel" />
                    <button onClick={handleUpload} disabled={!selectedFile || uploadStatus === 'Uploading...' || loading} className="px-3 py-1 bg-indigo-600 text-white text-sm font-semibold rounded shadow-md hover:bg-indigo-700 disabled:bg-gray-400 flex items-center gap-1 whitespace-nowrap"> <BsUpload /> Upload </button>
                    {uploadStatus && ( <span className={`text-sm ml-2 ${uploadStatus.startsWith('Error') ? 'text-red-600' : 'text-green-600'} whitespace-nowrap`}> {uploadStatus} </span> )}
                </div>
            </div>

            {/* New Tasks Queue */}
            <CollapsibleSection title="New Count Tasks" borderColor="border-blue-500" defaultOpen={true}>
                <div className="flex justify-between items-center mb-4">
                    <TaskExportButton tasks={unassignedTasks} users={users} columns={['location_no', 'part_no', 'part_description', 'on_hand_qty', 'count_report_no']} filename="new_count_tasks.csv" />
                    <button onClick={() => handleAssignTasks('new')} className="px-4 py-2 bg-green-600 text-white font-semibold rounded-lg shadow-md hover:bg-green-700 disabled:bg-gray-400" disabled={selectedTasks.size === 0 || !assignedUser || assignmentType !== 'new'}> Assign New ({selectedTasks.size}) </button>
                </div>
                <TaskTable tasks={unassignedTasks} selectedTasks={selectedTasks} onSelect={(id) => handleSelectTask(id, 'new')} showColumns={['Select', 'Location', 'PartNo', 'OnHand']} />
            </CollapsibleSection>

             {/* Assigned Tasks View */}
            <CollapsibleSection title="Currently Assigned Tasks" borderColor="border-cyan-500">
                <AssignedTasksView users={users} assignedTasks={assignedTasks} />
            </CollapsibleSection>

            {/* 2nd Count Queue */}
            <CollapsibleSection title="2nd Count Queue" titleColor="text-orange-600" borderColor="border-orange-500">
                <div className="flex justify-between items-center mb-4">
                    <TaskExportButton tasks={varianceTasks} users={users} columns={['location_no', 'part_no', 'on_hand_qty', 'count_report_no', 'first_count', 'first_count_by_name', 'first_count_time_formatted']} filename="second_count_queue.csv" />
                    <button onClick={() => handleAssignTasks('variance')} className="px-4 py-2 bg-orange-500 text-white font-semibold rounded-lg shadow-md hover:bg-orange-600 disabled:bg-gray-400" disabled={selectedVarianceTasks.size === 0 || !assignedUser || currentAvailableUsers.length === 0 || assignmentType !== 'variance'}> Assign 2nd ({selectedVarianceTasks.size}) </button>
                </div>
                <TaskTable tasks={varianceTasks} selectedTasks={selectedVarianceTasks} onSelect={(id) => handleSelectTask(id, 'variance')} showColumns={['Select', 'Location', 'PartNo', 'StatusRecount', '1stCount', 'OnHand']} />
            </CollapsibleSection>

            {/* Verification Queue */}
            <CollapsibleSection title="3rd Count (Verification) Queue" titleColor="text-purple-600" borderColor="border-purple-500">
                <div className="flex justify-between items-center mb-4">
                    <TaskExportButton tasks={verificationTasks} users={users} columns={['location_no', 'part_no', 'on_hand_qty', 'count_report_no', 'first_count', 'first_count_by_name', 'second_count', 'second_count_by_name']} filename="verification_queue.csv" />
                    <button onClick={() => handleAssignTasks('verification')} className="px-4 py-2 bg-purple-600 text-white font-semibold rounded-lg shadow-md hover:bg-purple-700 disabled:bg-gray-400" disabled={selectedVerificationTasks.size === 0 || !assignedUser || currentAvailableUsers.length === 0 || assignmentType !== 'verification'}> Assign 3rd ({selectedVerificationTasks.size}) </button>
                </div>
                <VerificationTable tasks={verificationTasks} selectedTasks={selectedVerificationTasks} onSelect={(id) => handleSelectTask(id, 'verification')} />
            </CollapsibleSection>

            {/* Approval Queue */}
            <CollapsibleSection title="Approval Queue" titleColor="text-red-600" borderColor="border-red-500">
                <div className="flex justify-end items-center mb-4"> <TaskExportButton tasks={approvalTasks} users={users} columns={['location_no', 'part_no', 'on_hand_qty', 'count_report_no', 'first_count', 'first_count_by_name', 'second_count', 'second_count_by_name', 'verification_count', 'verification_count_by_name', 'final_count', 'variance']} filename="approval_queue.csv" /> </div>
                <ApprovalTable tasks={approvalTasks} onApprove={handleApproveTask} />
            </CollapsibleSection>

            {/* User Management */}
            <CollapsibleSection title="User Management" titleColor="text-gray-700" borderColor="border-gray-700">
                <div className="flex justify-end items-center mb-4"> {!editingUser && !isAddingUser && ( <button onClick={() => { setIsAddingUser(true); setEditingUser(null); setFormData({ user_id: '', name: '', role: 'counter', code: '' }); setUserManagementError(''); }} className="px-3 py-1 bg-green-600 text-white text-sm font-semibold rounded shadow hover:bg-green-700 flex items-center gap-1"> <BsPlusCircle /> Add User </button> )} </div>
                {(isAddingUser || editingUser) && (
                    <form onSubmit={handleSaveUser} className="mb-6 p-4 border rounded bg-gray-50">
                        <h3 className="text-lg font-semibold mb-3">{editingUser ? `Edit User: ${editingUser.name}` : 'Add New User'}</h3>
                        {userManagementError && <p className="text-red-500 text-sm mb-3">{userManagementError}</p>}
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                             <div> <label className="block text-sm font-medium text-gray-600 mb-1" htmlFor="user_id_form">User ID</label> <input type="text" name="user_id" id="user_id_form" value={formData.user_id} onChange={handleInputChange} required className="w-full p-2 border border-gray-300 rounded" disabled={!!editingUser} /> {editingUser && <p className="text-xs text-gray-500 mt-1">User ID cannot be changed.</p>} </div>
                            <div> <label className="block text-sm font-medium text-gray-600 mb-1" htmlFor="name_form">Name</label> <input type="text" name="name" id="name_form" value={formData.name} onChange={handleInputChange} required className="w-full p-2 border border-gray-300 rounded" /> </div>
                            <div> <label className="block text-sm font-medium text-gray-600 mb-1" htmlFor="role_form">Role</label> <select name="role" id="role_form" value={formData.role} onChange={handleInputChange} required className="w-full p-2 border border-gray-300 rounded bg-white"> {ROLES.map(role => <option key={role} value={role}>{role}</option>)} </select> </div>
                            <div> <label className="block text-sm font-medium text-gray-600 mb-1" htmlFor="code_form">Login Code (Numeric)</label> <input type="text" name="code" id="code_form" value={formData.code} onChange={handleInputChange} required pattern="\d*" inputMode="numeric" className="w-full p-2 border border-gray-300 rounded" /> </div>
                        </div>
                        <div className="flex justify-end gap-3"> <button type="button" onClick={cancelEdit} className="px-4 py-2 bg-gray-300 text-gray-700 text-sm font-semibold rounded hover:bg-gray-400">Cancel</button> <button type="submit" className="px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded shadow hover:bg-blue-700">Save User</button> </div>
                    </form>
                )}
                <UserTable users={users} onEdit={startEdit} onDelete={handleDeleteUser} />
                {userManagementError && !isAddingUser && !editingUser && <p className="text-red-500 text-sm mt-3">{userManagementError}</p>}
            </CollapsibleSection>

            {/* Completed Tasks */}
            <CollapsibleSection title="Completed Tasks (Last 20)" titleColor="text-gray-600" borderColor="border-gray-500">
                <div className="flex justify-end items-center mb-4 gap-2">
                    {/* Hidden Link for export */}
                    <CSVLink data={csvExportData.data} headers={csvExportData.headers} filename={csvExportData.filename} className="hidden" ref={csvLinkRef} target="_blank" asyncOnClick={true}/>
                    <button onClick={() => handlePrepareExport('completed')} className="px-3 py-1 bg-teal-600 text-white text-xs font-semibold rounded shadow hover:bg-teal-700 disabled:bg-gray-400" disabled={!completedTasks || completedTasks.length === 0 || isPreparingExport}> {isPreparingExport ? 'Preparing...' : 'Export Completed (CSV)'} </button>
                    <button onClick={() => fetchData(false)} className="px-3 py-1 bg-gray-200 text-gray-700 text-xs font-semibold rounded hover:bg-gray-300">Refresh</button>
                </div>
                <CompletedTaskTable tasks={completedTasks.slice(0, 20)} />
            </CollapsibleSection>
        </div>
    );
}


// --- Helper Table Components ---

function TaskTable({ tasks, selectedTasks, onSelect, showColumns = [] }) {
    if (!tasks || tasks.length === 0) { return <p className="text-gray-500 text-center py-4">No tasks in this queue.</p>; }
    const columns = {
        Select: { header: 'Select', cell: (task) => ( <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" checked={selectedTasks.has(task.id)} onChange={() => onSelect(task.id)} /> ) },
        Location: { header: 'Location', cell: (task) => task.location_no },
        PartNo: { header: 'Part No.', cell: (task) => task.part_no },
        StatusRecount: { header: 'Status', cell: (task) => (<span className="font-semibold text-orange-600">Needs 2nd Count</span>) },
        OnHand: { header: 'On Hand', cell: (task) => task.on_hand_qty ?? '-' },
        '1stCount': { header: '1st Count', cell: (task) => (<span className="text-red-600 font-bold">{task.first_count ?? '-'}</span>) },
    };
    const activeColumns = showColumns.filter(colName => columns[colName]);
    return (
        <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                    <tr>{activeColumns.map(colName => ( <th key={colName} className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">{columns[colName].header}</th> ))}</tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                    {tasks.map((task) => ( <tr key={task.id} className="hover:bg-gray-50"> {activeColumns.map(colName => ( <td key={colName} className={`px-6 py-4 whitespace-nowrap text-sm ${colName === 'Location' ? 'font-medium text-gray-900' : 'text-gray-700'}`}> {columns[colName].cell(task)} </td> ))} </tr> ))}
                </tbody>
            </table>
        </div>
    );
}

function VerificationTable({ tasks, selectedTasks, onSelect }) {
     if (!tasks || tasks.length === 0) { return <p className="text-gray-500 text-center py-4">No tasks needing verification.</p>; }
    return (
        <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-purple-50">
                    <tr> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Select</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Location</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Part No.</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">1st Count</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">2nd Count</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">On Hand</th> </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                    {tasks.map((task) => ( <tr key={task.id} className="hover:bg-purple-50"> <td className="px-6 py-4"> <input type="checkbox" className="h-4 w-4 rounded border-gray-300 text-purple-600 focus:ring-purple-500" checked={selectedTasks.has(task.id)} onChange={() => onSelect(task.id)} /> </td> <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{task.location_no}</td> <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{task.part_no}</td> <td className="px-6 py-4 whitespace-nowrap text-sm font-semibold text-purple-600">Needs 3rd Count</td> <td className="px-6 py-4 whitespace-nowrap text-sm text-red-600 font-bold">{task.first_count ?? '-'}</td> <td className="px-6 py-4 whitespace-nowrap text-sm text-orange-600 font-bold">{task.second_count ?? '-'}</td> <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{task.on_hand_qty ?? '-'}</td> </tr> ))}
                </tbody>
            </table>
        </div>
    );
}

function ApprovalTable({ tasks, onApprove }) {
     if (!tasks || tasks.length === 0) { return <p className="text-gray-500 text-center py-4">No tasks awaiting approval.</p>; }
    return (
        <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-red-50">
                    <tr> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Location</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Part No.</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">On Hand</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">1st Count</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">2nd Count</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">3rd Count</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Final Count</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Action</th> </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                    {tasks.map((task) => ( <tr key={task.id} className="hover:bg-red-50"> <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{task.location_no}</td> <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{task.part_no}</td> <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{task.on_hand_qty ?? '-'}</td> <td className="px-6 py-4 whitespace-nowrap text-sm text-red-600 font-bold">{task.first_count ?? '-'}</td> <td className="px-6 py-4 whitespace-nowrap text-sm text-orange-600 font-bold">{task.second_count ?? '-'}</td> <td className="px-6 py-4 whitespace-nowrap text-sm text-purple-600 font-bold">{task.verification_count ?? '-'}</td> <td className="px-6 py-4 whitespace-nowrap text-sm text-green-700 font-bold">{task.final_count ?? '-'}</td> <td className="px-6 py-4 whitespace-nowrap text-sm"> <button onClick={() => onApprove(task.id)} className="px-3 py-1 bg-green-600 text-white text-xs font-semibold rounded shadow hover:bg-green-700 active:bg-green-800" > Approve </button> </td> </tr> ))}
                </tbody>
            </table>
        </div>
    );
}

function UserTable({ users, onEdit, onDelete }) {
    if (!users || users.length === 0) { return <p className="text-gray-500 text-center py-4">No users found.</p>; }
    return (
        <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                    <tr> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">User ID</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Name</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Role</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Login Code</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th> </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                    {users.map((user) => ( <tr key={user.user_id} className="hover:bg-gray-50"> <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{user.user_id}</td> <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{user.name}</td> <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{user.role}</td> <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700 font-mono">{user.code}</td> <td className="px-6 py-4 whitespace-nowrap text-sm font-medium space-x-2"> <button onClick={() => onEdit(user)} className="text-indigo-600 hover:text-indigo-900" title="Edit"><BsPencilSquare /></button> <button onClick={() => onDelete(user)} className="text-red-600 hover:text-red-900" title="Delete"><BsTrash /></button> </td> </tr> ))}
                </tbody>
            </table>
        </div>
    );
}

function CompletedTaskTable({ tasks }) {
     if (!tasks || tasks.length === 0) { return <p className="text-gray-500 text-center py-4">No completed tasks found.</p>; }
    return (
        <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                    <tr> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Location</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Part No.</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Final Count</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">On Hand</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Variance</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Status</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">1st Cnt By/Time</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">2nd Cnt By/Time</th> <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">3rd Cnt By/Time</th> </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                    {tasks.map((task) => { const variance = (task.final_count ?? task.on_hand_qty ?? 0) - (task.on_hand_qty ?? 0); return ( <tr key={task.id} className="hover:bg-gray-50"> <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{task.location_no}</td> <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-700">{task.part_no}</td> <td className="px-6 py-4 whitespace-nowrap text-sm font-bold">{task.final_count ?? '-'}</td> <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{task.on_hand_qty ?? '-'}</td> <td className={`px-6 py-4 whitespace-nowrap text-sm font-bold ${variance === 0 ? 'text-green-600' : 'text-red-600'}`}>{variance}</td> <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{task.status ?? '-'}</td> <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-500"> {task.first_count_by_name ?? '-'}<br/>{formatDateTime(task.first_count_time)}</td> <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-500"> {task.second_count_by_name ?? '-'}<br/>{formatDateTime(task.second_count_time)}</td> <td className="px-6 py-4 whitespace-nowrap text-xs text-gray-500"> {task.verification_count_by_name ?? '-'}<br/>{formatDateTime(task.verification_count_time)}</td> </tr> ); })}
                </tbody>
            </table>
        </div>
    );
}