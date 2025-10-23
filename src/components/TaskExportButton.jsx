import React, { useState, useEffect, useRef } from 'react';
import { CSVLink } from 'react-csv';
import { BsDownload } from 'react-icons/bs';

// Helper to format date/time nicely
const formatDateTime = (isoString) => {
    if (!isoString) return '-';
    try { return new Date(isoString).toLocaleString(); } catch (e) { return 'Invalid Date'; }
};

// Define standard headers/keys - component will select based on props
const ALL_HEADERS = [
    { label: "Task ID", key: "id" },
    { label: "Location No", key: "location_no" },
    { label: "Part No", key: "part_no" },
    { label: "Part Description", key: "part_description" },
    { label: "Count Report No", key: "count_report_no" },
    { label: "On Hand Qty", key: "on_hand_qty" },
    { label: "Final Count", key: "final_count" },
    { label: "Variance", key: "variance" }, // Calculated
    { label: "Status", key: "status" },
    { label: "Assigned To ID", key: "assigned_to" },
    { label: "Assigned To Name", key: "assigned_to_name" }, // Added
    { label: "Reason Code", key: "final_reason_code" },
    { label: "1st Count", key: "first_count" },
    { label: "1st Count By ID", key: "first_count_by" },
    { label: "1st Count By Name", key: "first_count_by_name" }, // Added
    { label: "1st Count Time", key: "first_count_time_formatted" },
    { label: "1st Loc Skip", key: "first_loc_scan_skipped_formatted" },
    { label: "1st Notes", key: "first_count_notes" },
    { label: "2nd Count", key: "second_count" },
    { label: "2nd Count By ID", key: "second_count_by" },
    { label: "2nd Count By Name", key: "second_count_by_name" }, // Added
    { label: "2nd Count Time", key: "second_count_time_formatted" },
    { label: "2nd Loc Skip", key: "second_loc_scan_skipped_formatted" },
    { label: "3rd Count", key: "verification_count" },
    { label: "3rd Count By ID", key: "verification_count_by" },
    { label: "3rd Count By Name", key: "verification_count_by_name" }, // Added
    { label: "3rd Count Time", key: "verification_count_time_formatted" },
    { label: "3rd Loc Skip", key: "verification_loc_scan_skipped_formatted" },
];

// Props:
// - tasks: Array of task objects for this section
// - users: Array of all user objects { user_id, name, role, code }
// - columns: Array of keys (e.g., ['id', 'location_no', 'part_no', 'status']) for this export
// - filename: Desired filename (e.g., 'unassigned_tasks.csv')
export default function TaskExportButton({ tasks = [], users = [], columns = [], filename = "export.csv" }) {
    const [csvData, setCsvData] = useState([]);
    const [csvHeaders, setCsvHeaders] = useState([]);
    const csvLinkRef = useRef(null);
    const [isPreparing, setIsPreparing] = useState(false);

    // Function to look up user name from ID
    const getUserName = (userId) => {
        if (!userId) return '-';
        const user = users.find(u => u.user_id === userId);
        return user ? user.name : userId; // Fallback to ID if user not found
    };

    const prepareDataForExport = () => {
        if (!tasks || tasks.length === 0) {
            alert("No data available to export.");
            return;
        }
        setIsPreparing(true); // Indicate preparation started

        // Select only the headers relevant to the requested columns
        const activeHeaders = ALL_HEADERS.filter(header => columns.includes(header.key));
        setCsvHeaders(activeHeaders);

        // Format data: select columns, calculate variance, format dates, add names
        const formattedData = tasks.map(task => {
            const variance = (task.final_count ?? task.on_hand_qty ?? 0) - (task.on_hand_qty ?? 0);
            const baseData = {
                ...task, // Start with all task data
                variance: variance,
                assigned_to_name: getUserName(task.assigned_to),
                first_count_by_name: getUserName(task.first_count_by),
                second_count_by_name: getUserName(task.second_count_by),
                verification_count_by_name: getUserName(task.verification_count_by),
                first_count_time_formatted: formatDateTime(task.first_count_time),
                second_count_time_formatted: formatDateTime(task.second_count_time),
                verification_count_time_formatted: formatDateTime(task.verification_count_time),
                first_loc_scan_skipped_formatted: task.first_loc_scan_skipped ? 'Yes' : 'No',
                second_loc_scan_skipped_formatted: task.second_loc_scan_skipped ? 'Yes' : 'No',
                verification_loc_scan_skipped_formatted: task.verification_loc_scan_skipped ? 'Yes' : 'No',
                // Clean up potential nulls/undefined for CSV
                final_reason_code: task.final_reason_code || '',
                first_count_notes: task.first_count_notes || '',
                count_report_no: task.count_report_no || '',
                status: task.status || '',
             };

             // Select only the columns needed for *this* export
             const selectedData = {};
             columns.forEach(key => {
                 selectedData[key] = baseData.hasOwnProperty(key) ? baseData[key] : ''; // Use formatted/calculated value if exists
             });
             return selectedData;
        });

        setCsvData(formattedData);

        // Use timeout to allow state update before triggering click
        setTimeout(() => {
            if (csvLinkRef.current?.link) { // Check if ref and link exist
                csvLinkRef.current.link.click(); // Trigger download
            } else {
                 console.error("CSVLink ref not available to trigger download.");
                 alert("Could not trigger download automatically.");
            }
            setIsPreparing(false); // Indicate preparation finished
        }, 100);
    };

    return (
        <>
            {/* Hidden Link */}
            <CSVLink
                data={csvData}
                headers={csvHeaders}
                filename={filename}
                className="hidden"
                ref={csvLinkRef}
                target="_blank"
                asyncOnClick={true} // Important if prepareData takes time, though we do it sync here
            />
            {/* Visible Button */}
            <button
                onClick={prepareDataForExport}
                className="px-3 py-1 bg-teal-600 text-white text-xs font-semibold rounded shadow hover:bg-teal-700 disabled:bg-gray-400 flex items-center gap-1"
                disabled={!tasks || tasks.length === 0 || isPreparing}
            >
                <BsDownload /> {isPreparing ? 'Preparing...' : 'Export (CSV)'}
            </button>
        </>
    );
}