import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { BsCameraFill, BsCheckCircleFill, BsSlashCircleFill, BsLightbulbFill, BsLightbulbOffFill, BsArrowClockwise } from 'react-icons/bs'; // Ensure BsArrowClockwise is imported
import BarcodeScannerComponent from 'react-qr-barcode-scanner';

const API_BASE_URL = ''; // Use proxy

const reasonCodes = [
    "Masterpack/Overpack/UPC - MP/OP/UPC", "No Barcode","Found in Wrong Spot",
    "Damaged", "Shrink", "Other"
];
const beepAudio = typeof Audio !== "undefined" ? new Audio('/beep.mp3') : null;

// Accept currentUser as a prop
export default function CountScreen({ currentUser }) {
    // --- State Variables ---
    const [count, setCount] = useState('');
    const [notes, setNotes] = useState('');
    const [reason, setReason] = useState('');
    const [tasks, setTasks] = useState([]);
    const [currentTaskIndex, setCurrentTaskIndex] = useState(0);
    const [loading, setLoading] = useState(true); // Only for initial load/user change
    const [error, setError] = useState(null);
    const [isRefreshing, setIsRefreshing] = useState(false); // State for refresh visual cue
    const [scanningFor, setScanningFor] = useState(null);
    const [locationScanned, setLocationScanned] = useState(false);
    const [partScanned, setPartScanned] = useState(false);
    const [scanError, setScanError] = useState(null);
    const [scannerInfo, setScannerInfo] = useState(null); // For non-error messages in scanner
    const [locScanSkipped, setLocScanSkipped] = useState(false);
    const [torchOn, setTorchOn] = useState(false);
    const [wrongPartScanned, setWrongPartScanned] = useState(null); // Store the wrong part value
    const [isOverridden, setIsOverridden] = useState(false); // Track if override is active
    const beepPlayedRef = useRef(false);

    // --- Derived State ---
    const isZeroCount = count === '0';

    // --- State Reset Function ---
    // Called only on user change/mount
    const resetStateForNewTask = () => {
        console.log("Resetting state for new task/user.");
        setCount(''); setNotes(''); setReason('');
        setLocationScanned(false); setPartScanned(false);
        setScanError(null); setScannerInfo(null); setLocScanSkipped(false);
        setTorchOn(false); beepPlayedRef.current = false;
        setWrongPartScanned(null); setIsOverridden(false); // Reset override state
        setCurrentTaskIndex(0); // Reset index
        setError(null); // Clear errors
    };


    // --- Data Fetching Function ---
    // (No changes to this function)
    const fetchData = async (showLoading = true) => {
        if (!currentUser) {
            setTasks([]); setError("No user selected."); setLoading(false); setIsRefreshing(false); return;
        }
        if (showLoading) setLoading(true); else setIsRefreshing(true);
        setError(null);

        try {
            console.log(`Fetching tasks for ${currentUser}... (ShowLoading: ${showLoading})`);
            const response = await axios.get(`${API_BASE_URL}/api/tasks/${currentUser}`);
            const newTasks = response.data.tasks || [];

            if (newTasks.length > 0) {
                setTasks(newTasks);
                if (!showLoading && tasks.length > 0 && currentTaskIndex < tasks.length) {
                    const currentTaskId = tasks[currentTaskIndex].id;
                    const newIndex = newTasks.findIndex(t => t.id === currentTaskId);
                    if (newIndex !== -1) {
                        setCurrentTaskIndex(newIndex);
                        console.log(`Refresh: Task ${currentTaskId} found at new index ${newIndex}.`);
                    } else {
                        console.log(`Refresh: Current task ${currentTaskId} not found in new list, resetting index to 0.`);
                        setCurrentTaskIndex(0);
                    }
                } else {
                     setCurrentTaskIndex(0);
                }
                 console.log("Tasks updated:", newTasks);
            } else {
                setTasks([]);
                setError("No tasks assigned to this user.");
                setCurrentTaskIndex(0);
            }
        } catch (err) {
            console.error("Error fetching tasks:", err);
            setError("Failed to connect to server. Check API/Proxy.");
        } finally {
            if (showLoading) setLoading(false);
            setIsRefreshing(false);
        }
    };

    // --- Initial Fetch and User Change ---
    useEffect(() => {
        console.log("currentUser changed or component mounted:", currentUser);
        resetStateForNewTask(); // Reset everything when user changes or on first load
        fetchData(true); // Fetch data with loading indicator
    }, [currentUser]); // Re-run ONLY when currentUser changes


    // --- Refresh Handler ---
    const handleRefresh = () => {
        console.log("Refresh button clicked.");
        fetchData(false); // Fetch data without full loading spinner/reset
    };


    // --- Event Handlers (Keypad, Submit, Scan, Skip, Torch) ---
    const handleKeypadClick = (value) => {
        if (value === 'del') {
            setCount(prevCount => prevCount.slice(0, -1));
        } else {
            setCount(prevCount => (prevCount === '0' ? value : prevCount + value));
        }
        if (count === '0' && value !== '0' && value !== 'del') {
             setPartScanned(false);
             setIsOverridden(false); // Reset override if count changes from 0
             setWrongPartScanned(null);
        }
         setScanError(null);
    };

    const handleSubmit = async () => {
        const currentTask = tasks[currentTaskIndex];
        if (!currentTask) { alert("Error: No current task data."); return; }
        const countQty = parseInt(count);
        if (isNaN(countQty)) { alert("Please enter a valid count."); return; }

        const canSubmit = partScanned || isZeroCount;
        if (!locationScanned) { setScanError("Please scan or skip location scan first."); return; }
        if (!canSubmit) { setScanError("Please scan the part barcode, or enter 0 if none found."); return; }

        // --- ADDED: Override validation ---
        if (isOverridden && (!reason || !notes)) {
            const errorMsg = "Override is active. Please select a Reason and add Notes to submit.";
            alert(errorMsg);
            setScanError(errorMsg); // Show error on main screen
            return; // Stop submission
        }
        // --- End of Override validation ---

        const submissionData = {
            id: currentTask.id,
            count_qty: countQty,
            reason: reason || null,
            notes: notes || null,
            loc_scan_skipped: locScanSkipped,
            // --- ADDED: Send override data to backend ---
            part_scanned_override: isOverridden ? wrongPartScanned : null,
            part_expected: isOverridden ? currentTask.part_no : null
        };

        try {
            await axios.post(`${API_BASE_URL}/api/submit_count/${currentUser}`, submissionData);
            if (currentTaskIndex < tasks.length - 1) {
                setCurrentTaskIndex(currentTaskIndex + 1);
                // Reset fields for next task
                setCount(''); setNotes(''); setReason('');
                setLocationScanned(false); setPartScanned(false);
                setScanError(null); setScannerInfo(null); setLocScanSkipped(false);
                setTorchOn(false); beepPlayedRef.current = false;
                setWrongPartScanned(null); setIsOverridden(false); // Reset override
            } else {
                // All tasks done
                setError("All tasks complete for this user! Refreshing...");
                setTasks([]);
                // Reset all state for new batch
                resetStateForNewTask();
                setTimeout(() => fetchData(false), 1500); // Refresh after a short delay
            }
        } catch (err) {
            console.error("Error submitting count:", err);
            const detail = err.response?.data?.detail;
            alert(`Failed to submit count. ${detail ? detail : 'Check server connection.'}`);
        }
    };

    const handleScanResult = (error, result) => {
        if (error || !result || beepPlayedRef.current) return;
        const scannedValue = result.text;
        if (!tasks || tasks.length === 0 || currentTaskIndex >= tasks.length) { return; }
        const currentTask = tasks[currentTaskIndex];
        let isValidScan = false;
        setScannerInfo(null); // Clear info on each new scan attempt

        if (scanningFor === 'location') {
            setIsOverridden(false); setWrongPartScanned(null); // Reset part override if re-scanning location
            if (scannedValue === currentTask.location_no) {
                setLocationScanned(true); setScanError(null); setLocScanSkipped(false); isValidScan = true;
            }
            else { setScanError(`Wrong Location: Scanned [${scannedValue}], expected [${currentTask.location_no}]`); }
        } else if (scanningFor === 'part') {
             if (scannedValue === currentTask.part_no) {
                setPartScanned(true); setScanError(null);
                setIsOverridden(false); setWrongPartScanned(null); // Valid scan, clear override state
                isValidScan = true;
             }
             else {
                // --- MODIFIED: Handle wrong part scan ---
                setScanError(`Wrong Part: Scanned [${scannedValue}], expected [${currentTask.part_no}]`);
                setWrongPartScanned(scannedValue); // Store the wrong value
                setIsOverridden(false); // Not overridden *yet*
             }
        }

        if (isValidScan) {
            if (beepAudio) { beepAudio.play().then(() => { beepPlayedRef.current = true; setTimeout(() => { beepPlayedRef.current = false; }, 500); }).catch(e => console.error("Beep Error:", e)); }
            else { setTimeout(() => { beepPlayedRef.current = false; }, 500); }
            setTorchOn(false); setScanningFor(null);
        }
    };

    // --- ADDED: Handler for override button ---
    const handleOverridePartScan = () => {
        if (!wrongPartScanned) return;
        console.log("Part scan overridden with:", wrongPartScanned);
        setIsOverridden(true);
        setPartScanned(true); // Set to true to satisfy submission logic
        setScanError(null); // Clear the "wrong part" error
        setScannerInfo(`OVERRIDE ACTIVE: Using ${wrongPartScanned}. Reason & Notes now required.`);
        
        // Close scanner after a delay so user can read the info message
        setTimeout(() => {
            setScanningFor(null);
            setScannerInfo(null);
            setTorchOn(false);
            beepPlayedRef.current = false;
        }, 2500);
    };

    const handleSkipLocationScan = () => {
        console.log("Location scan skipped.");
        setLocScanSkipped(true); setLocationScanned(true);
        setScanError(null); setScannerInfo(null); setTorchOn(false); beepPlayedRef.current = false;
        setScanningFor(null);
    };

    const toggleTorch = () => { setTorchOn(prev => !prev); };

    // --- Conditional Rendering ---
    if (!currentUser) return <div className="p-4 text-center">Please select a user.</div>;
    if (loading) return <div className="p-4 text-center">Loading tasks for {currentUser}...</div>;
    if (tasks.length === 0 && !isRefreshing) return <div className="p-4 text-center text-red-500">{error || ('No tasks assigned to ' + currentUser + '.')}</div>;


    // --- Full-screen scanner ---
    if (scanningFor) {
        beepPlayedRef.current = false; // Reset beep ref when opening scanner
        return (
            <div className="w-full h-screen relative bg-black">
                <BarcodeScannerComponent
                    onUpdate={handleScanResult} width="100%" height="100%"
                    facingMode="environment" torch={torchOn} delay={300}
                    onError={(err) => {
                         console.error("Camera Error:", err);
                         if (err?.name === 'NotAllowedError') { setScanError("Camera permission denied."); }
                         else { setScanError("Camera Error: "+ (err?.message || 'Unknown error')); }
                         setScanningFor(null); setTorchOn(false);
                     }}
                />
                <button onClick={toggleTorch} className="absolute top-4 right-4 z-10 p-3 bg-gray-700 bg-opacity-50 text-white rounded-full shadow-lg hover:bg-opacity-70 focus:outline-none focus:ring-2 focus:ring-white" title={torchOn ? "Turn Off" : "Turn On"}>
                    {torchOn ? <BsLightbulbOffFill size={24}/> : <BsLightbulbFill size={24}/>}
                </button>
                <button onClick={() => { setScanningFor(null); setScanError(null); setScannerInfo(null); setTorchOn(false); beepPlayedRef.current = false; }} className="absolute top-4 left-4 z-10 p-3 bg-red-600 text-white rounded-full shadow-lg hover:bg-red-500 focus:outline-none focus:ring-2 focus:ring-red-700"> Cancel </button>

                {/* --- MOVED & NEW FEEDBACK AREA --- */}
                <div className="absolute top-20 left-4 right-4 z-10 text-center">
                    {scanError && ( <div className="p-3 bg-red-700 bg-opacity-80 text-white rounded-lg font-bold shadow-lg"> {scanError} </div> )}
                    {scannerInfo && ( <div className="p-3 bg-blue-600 bg-opacity-80 text-white rounded-lg font-bold shadow-lg"> {scannerInfo} </div> )}
                </div>

                {/* --- Location Skip Button --- */}
                {scanningFor === 'location' && ( <button onClick={handleSkipLocationScan} className="absolute bottom-20 left-1/2 transform -translate-x-1/2 z-10 px-6 py-3 bg-yellow-500 text-black rounded-lg shadow-lg font-semibold hover:bg-yellow-400 focus:outline-none focus:ring-2 focus:ring-yellow-600"> Skip Location Scan </button> )}

                {/* --- NEW Override Button --- */}
                {scanningFor === 'part' && wrongPartScanned && !isOverridden && (
                    <button
                        onClick={handleOverridePartScan}
                        className="absolute bottom-20 left-1/2 transform -translate-x-1/2 z-10 px-6 py-3 bg-orange-500 text-white rounded-lg shadow-lg font-semibold hover:bg-orange-600 focus:outline-none focus:ring-2 focus:ring-orange-700"
                    >
                        Override & Use: {wrongPartScanned}
                    </button>
                )}
                
                {/* --- OLD ERROR DIV REMOVED --- */}
            </div>
        );
    }

    // --- Task Data Check ---
    const task = tasks[currentTaskIndex];
     if (!task && tasks.length > 0) {
         console.error("Task index invalid. Index:", currentTaskIndex, "Tasks:", tasks.length);
         return <div className="p-4 text-center text-orange-500">Task data mismatch. Try refreshing.</div>;
     }
     if (!task && tasks.length === 0 && !isRefreshing) {
          return <div className="p-4 text-center text-red-500">{error || ('No tasks assigned to ' + currentUser + '.')}</div>;
     }
      if (isRefreshing && !task) {
          return <div className="p-4 text-center">Refreshing tasks...</div>;
     }

    // Enable submit if count is present, location scanned, AND (part scanned OR count is 0)
    // isOverridden sets partScanned = true, so this logic holds
    const isSubmitEnabled = count !== '' && locationScanned && (partScanned || isZeroCount);

    // --- MODIFIED: Dynamic text and icon for Part Scan button ---
    const partButtonText = isOverridden ? `Part (Overridden)` : (partScanned ? 'Part Scan OK' : (isZeroCount ? 'Part Scan N/A (Qty 0)' : 'Scan Part'));
    const partButtonIcon = isOverridden ? <BsSlashCircleFill /> : (partScanned ? <BsCheckCircleFill /> : <BsCameraFill />);


    // --- JSX (The UI) ---
    return (
        <div className={`p-4 bg-gray-100 font-sans max-w-md mx-auto ${isRefreshing ? 'opacity-75' : ''} transition-opacity duration-300`}>
             {/* Header with Refresh */}
             <div className="bg-white p-4 rounded-lg shadow-md mb-4">
                 <div className="flex justify-between items-start mb-2">
                     <p className="text-sm font-medium text-gray-500">Task {tasks.length > 0 ? currentTaskIndex + 1 : 0} of {tasks.length} for {currentUser}</p>
                     <button
                        onClick={handleRefresh}
                        className={`p-1 text-blue-500 hover:text-blue-700 ${isRefreshing ? 'animate-spin' : ''}`}
                        title="Refresh Tasks"
                        disabled={isRefreshing}
                     >
                        <BsArrowClockwise size={18}/>
                     </button>
                 </div>
                 {task ? (
                     <>
                        <h2 className="text-2xl font-bold text-gray-700">{task.location_no}</h2>
                        <p className="text-lg text-blue-600">{task.part_no}</p>
                        <p className="text-md text-gray-500">{task.part_description}</p>
                     </>
                 ) : (
                     <p className="text-center text-gray-500">No current task loaded.</p>
                 )}
            </div>

            {/* Render scan buttons only if task is loaded */}
            {task && (
                 <div className="grid grid-cols-2 gap-2 mb-4">
                     {/* Location Scan Button */}
                     <button
                         onClick={() => { setScanningFor('location'); setTorchOn(false); beepPlayedRef.current = false; setScanError(null); setScannerInfo(null); }}
                         disabled={locationScanned && !locScanSkipped} // Disable if scanned (green), unless it was skipped (yellow)
                         className={`flex items-center justify-center gap-2 p-3 text-white rounded-lg shadow transition-colors duration-150 ${
                             locScanSkipped ? 'bg-yellow-600 hover:bg-yellow-500' : locationScanned ? 'bg-green-500' : 'bg-blue-500 hover:bg-blue-600 active:bg-blue-700'
                         }`} >
                         {locScanSkipped ? <BsSlashCircleFill /> : locationScanned ? <BsCheckCircleFill /> : <BsCameraFill />}
                         <span className="font-medium">Scan Location {locScanSkipped ? '(Skipped)' : ''}</span>
                     </button>
                     {/* Part Scan Button (MODIFIED) */}
                      <button
                         onClick={() => { setScanningFor('part'); setTorchOn(false); beepPlayedRef.current = false; setScanError(null); setScannerInfo(null); }}
                         // Allow re-scan if overridden (isOverridden=true), disable if correctly scanned (partScanned=true AND isOverridden=false)
                         disabled={!locationScanned || (partScanned && !isOverridden) || isZeroCount}
                          className={`flex items-center justify-center gap-2 p-3 text-white rounded-lg shadow transition-colors duration-150 ${
                             isOverridden ? 'bg-orange-500 hover:bg-orange-600' : partScanned ? 'bg-green-500' : isZeroCount ? 'bg-gray-400 cursor-not-allowed' : !locationScanned ? 'bg-gray-400 cursor-not-allowed' : 'bg-blue-500 hover:bg-blue-600 active:bg-blue-700 disabled:bg-gray-400'
                         }`} >
                         {partButtonIcon}
                         <span className="font-medium">{partButtonText}</span>
                     </button>
                 </div>
            )}

            {/* Scan Error Display (for main screen errors, e.g., validation) */}
            {scanError && !scanningFor && ( <div className="p-3 bg-red-100 text-red-700 rounded-lg text-center font-medium mb-4"> {scanError} </div> )}

            {/* Render Keypad/Submit/etc only if task is loaded */}
            {task && (
                 <>
                    {/* Keypad */}
                    <div className="w-full bg-white text-right p-4 rounded-lg shadow-inner mb-4">
                        <span className="text-4xl font-mono text-black font-bold">{count || '0'}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 mb-4">
                        {['1','2','3','4','5','6','7','8','9','0'].map(num => ( <button key={num} onClick={() => handleKeypadClick(num)} className="text-3xl bg-white p-3 rounded-lg shadow-md hover:bg-gray-50 active:bg-gray-200 transition-colors duration-150">{num}</button> ))}
                        <button onClick={() => handleKeypadClick('del')} className="col-span-1 text-3xl bg-red-100 text-red-600 p-3 rounded-lg shadow-md hover:bg-red-200 active:bg-red-300 transition-colors duration-150">DEL</button>
                    </div>

                    {/* Submit Button */}
                    <button
                         onClick={handleSubmit}
                         className="w-full mb-3 text-3xl font-bold text-white bg-green-500 p-2 rounded-lg shadow-lg hover:bg-green-600 active:bg-green-700 disabled:bg-gray-400 transition-colors duration-150"
                         disabled={!isSubmitEnabled || isRefreshing} // Also disable submit while refreshing
                    >
                        SUBMIT
                    </button>

                    {/* Reason Dropdown (Highlight if override active and empty) */}
                    <div className="mb-4">
                        <label htmlFor="reason" className="block text-sm font-medium text-gray-700 mb-1">Reason (required if overridden by user)</label>
                        <select
                            id="reason"
                            value={reason}
                            onChange={(e) => setReason(e.target.value)}
                            className={`w-full p-3 bg-white border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${isOverridden && !reason ? 'border-red-500 ring-2 ring-red-300' : ''}`} // Highlight if override active and empty
                        >
                            <option value="">Select a reason...</option>
                            {reasonCodes.map((code) => <option key={code} value={code}>{code}</option>)}
                        </select>
                        {isOverridden && !reason && <p className="text-xs text-red-600 mt-1">Reason is required for override.</p>}
                    </div>
                    {/* Notes Section (Highlight if override active and empty) */}
                    <div className="mb-4">
                         <label htmlFor="notes" className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                        <textarea
                            id="notes"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            rows="3"
                            maxLength="80"
                            className={`w-full p-3 bg-white border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${isOverridden && !notes ? 'border-red-500 ring-2 ring-red-300' : ''}`} // Highlight if override active and empty
                            placeholder="Found under pallet... (Required for override)"
                        ></textarea>
                         <div className="flex justify-between">
                            {isOverridden && !notes && <p className="text-xs text-red-600 mt-1">Notes are required for override.</p>}
                            <p className="text-xs text-right text-gray-500 ml-auto">{notes.length}/80</p>
                         </div>
                    </div>
                </>
            )}
       </div>
    );
}