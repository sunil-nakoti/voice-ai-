import React, { useState, useEffect, useCallback } from 'react';
import { Icon } from './Icon.tsx';
import { apiService } from '../services/apiService.ts';
import { useToast } from '../hooks/useToast.ts';

interface AppointmentItem {
    id: string;
    _id?: string;
    customerName: string;
    customerPhone: string;
    customerEmail?: string;
    scheduledAt: string;
    scheduledDateStr?: string;
    scheduledTimeStr?: string;
    timezone?: string;
    durationMinutes?: number;
    purpose?: string;
    notes?: string;
    agentName?: string;
    source?: string;
    status: 'scheduled' | 'confirmed' | 'completed' | 'rescheduled' | 'cancelled' | 'no_show';
    googleSheetSyncStatus?: string;
    googleSheetRowNumber?: number | null;
    googleSheetError?: string;
}

const STATUS_BADGES: Record<string, string> = {
    scheduled: 'bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-sky-300',
    confirmed: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
    completed: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-300',
    rescheduled: 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
    cancelled: 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
    no_show: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300',
};

const APPS_SCRIPT_SNIPPET = `function doPost(e) {
  var body = JSON.parse(e.postData.contents);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(body.sheetName || 'Appointments') || ss.insertSheet(body.sheetName || 'Appointments');
  if (body.action === 'list') {
    var vals = sheet.getDataRange().getValues();
    if (vals.length <= 1) return ContentService.createTextOutput(JSON.stringify({ rows: [] })).setMimeType(ContentService.MimeType.JSON);
    var headers = vals[0];
    var rows = vals.slice(1).map(function(r, i) {
      var o = { _rowNumber: i + 2 };
      headers.forEach(function(h, idx) { o[h] = r[idx]; });
      return o;
    });
    return ContentService.createTextOutput(JSON.stringify({ rows: rows })).setMimeType(ContentService.MimeType.JSON);
  }
  if (sheet.getLastRow() === 0 && body.headers) sheet.appendRow(body.headers);
  var data = sheet.getDataRange().getValues();
  for (var r = 1; r < data.length; r++) {
    if (String(data[r][0]) === String(body.appointmentId)) {
      sheet.getRange(r + 1, 1, 1, body.row.length).setValues([body.row]);
      return ContentService.createTextOutput(JSON.stringify({ status: 'updated', rowNumber: r + 1 })).setMimeType(ContentService.MimeType.JSON);
    }
  }
  sheet.appendRow(body.row);
  return ContentService.createTextOutput(JSON.stringify({ status: 'appended', rowNumber: sheet.getLastRow() })).setMimeType(ContentService.MimeType.JSON);
}`;

const AppointmentsHub: React.FC = () => {
    const addToast = useToast();
    const [tab, setTab] = useState<'table' | 'google_sheets'>('table');
    const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
    const [stats, setStats] = useState<any>({ total: 0, scheduled: 0, confirmed: 0, completed: 0, synced: 0 });
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    // Create / Edit modal state
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState<AppointmentItem | null>(null);
    const [savingAppt, setSavingAppt] = useState(false);
    const [form, setForm] = useState({
        customerName: '',
        customerPhone: '',
        customerEmail: '',
        scheduledDateStr: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
        scheduledTimeStr: '10:00',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        durationMinutes: 30,
        purpose: 'Consultation',
        notes: '',
        status: 'scheduled',
    });

    // Google Sheets config state
    const [gsConfig, setGsConfig] = useState<any>({
        enabled: false,
        authMode: 'service_account',
        spreadsheetId: '',
        sheetName: 'Appointments',
        serviceAccountJson: '',
        serviceAccountEmail: '',
        appsScriptWebhookUrl: '',
        oauthPlatformConfigured: false,
        hasOAuthRefreshToken: false,
        connectedEmail: '',
        lastSyncedAt: null,
        lastError: '',
    });
    const [savingGs, setSavingGs] = useState(false);
    const [testingGs, setTestingGs] = useState(false);
    const [sheetRows, setSheetRows] = useState<any[]>([]);

    const loadAppointments = useCallback(async () => {
        setLoading(true);
        try {
            const res = await apiService.getAppointments({ status: statusFilter, search });
            setAppointments(res.appointments || []);
            setStats(res.stats || {});
        } catch (err: any) {
            addToast(err.message || 'Failed to load appointments', 'error');
        } finally {
            setLoading(false);
        }
    }, [statusFilter, search, addToast]);

    const loadGoogleSheetsConfig = useCallback(async () => {
        try {
            const cfg = await apiService.getGoogleSheetsConfig();
            if (cfg) setGsConfig((prev: any) => ({ ...prev, ...cfg }));
        } catch (err: any) {
            console.warn('Google Sheets config load warning:', err.message);
        }
    }, []);

    useEffect(() => {
        loadAppointments();
        loadGoogleSheetsConfig();
        const params = new URLSearchParams(window.location.search);
        if (params.get('gs_connected')) {
            addToast('Google account connected successfully!', 'success');
            setTab('google_sheets');
        } else if (params.get('gs_error')) {
            addToast(`Google connection error: ${params.get('gs_error')}`, 'error');
            setTab('google_sheets');
        }
    }, [loadAppointments, loadGoogleSheetsConfig, addToast]);

    const openNewModal = () => {
        setEditing(null);
        setForm({
            customerName: '',
            customerPhone: '',
            customerEmail: '',
            scheduledDateStr: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
            scheduledTimeStr: '10:00',
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
            durationMinutes: 30,
            purpose: 'Consultation',
            notes: '',
            status: 'scheduled',
        });
        setModalOpen(true);
    };

    const openEditModal = (appt: AppointmentItem) => {
        setEditing(appt);
        setForm({
            customerName: appt.customerName || '',
            customerPhone: appt.customerPhone || '',
            customerEmail: appt.customerEmail || '',
            scheduledDateStr: appt.scheduledDateStr || (appt.scheduledAt ? new Date(appt.scheduledAt).toISOString().slice(0, 10) : ''),
            scheduledTimeStr: appt.scheduledTimeStr || '10:00',
            timezone: appt.timezone || 'UTC',
            durationMinutes: appt.durationMinutes || 30,
            purpose: appt.purpose || 'Consultation',
            notes: appt.notes || '',
            status: appt.status || 'scheduled',
        });
        setModalOpen(true);
    };

    const handleSaveAppointment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.customerName.trim() || !form.customerPhone.trim()) {
            addToast('Customer Name and Phone are required.', 'error');
            return;
        }
        setSavingAppt(true);
        try {
            if (editing) {
                await apiService.updateAppointment(editing.id || editing._id!, form);
                addToast('Appointment updated & synced to Google Sheet!', 'success');
            } else {
                await apiService.createAppointment(form);
                addToast('Appointment booked & synced!', 'success');
            }
            setModalOpen(false);
            loadAppointments();
        } catch (err: any) {
            addToast(err.message || 'Failed to save appointment', 'error');
        } finally {
            setSavingAppt(false);
        }
    };

    const handleQuickStatus = async (appt: AppointmentItem, status: string) => {
        try {
            await apiService.updateAppointment(appt.id || appt._id!, { status });
            addToast(`Status updated to ${status}`, 'success');
            loadAppointments();
        } catch (err: any) {
            addToast(err.message || 'Status update failed', 'error');
        }
    };

    const handleResyncRow = async (appt: AppointmentItem) => {
        try {
            await apiService.syncAppointmentRow(appt.id || appt._id!);
            addToast('Synced row to Google Sheet.', 'success');
            loadAppointments();
        } catch (err: any) {
            addToast(err.message || 'Sync failed', 'error');
        }
    };

    const handleDelete = async (appt: AppointmentItem) => {
        if (!window.confirm(`Delete appointment for ${appt.customerName}?`)) return;
        try {
            await apiService.deleteAppointment(appt.id || appt._id!);
            addToast('Appointment removed.', 'success');
            loadAppointments();
        } catch (err: any) {
            addToast(err.message || 'Delete failed', 'error');
        }
    };

    const handleExportCsv = () => {
        const headers = ['ID', 'Name', 'Phone', 'Email', 'Date', 'Time', 'Timezone', 'Purpose', 'Notes', 'Agent', 'Status', 'SheetSync'];
        const rows = appointments.map(a => [
            a.id || a._id, a.customerName, a.customerPhone, a.customerEmail || '',
            a.scheduledDateStr || '', a.scheduledTimeStr || '', a.timezone || 'UTC',
            a.purpose || '', (a.notes || '').replace(/"/g, '""'), a.agentName || '', a.status, a.googleSheetSyncStatus || '',
        ].map(v => `"${v}"`).join(','));
        const csv = [headers.join(','), ...rows].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `appointments-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handleSaveGoogleSheets = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingGs(true);
        try {
            const saved = await apiService.saveGoogleSheetsConfig(gsConfig);
            setGsConfig((p: any) => ({ ...p, ...saved }));
            addToast('Google Sheets configuration saved securely!', 'success');
        } catch (err: any) {
            addToast(err.message || 'Failed to save Google Sheets settings', 'error');
        } finally {
            setSavingGs(false);
        }
    };

    const handleTestGoogleSheets = async () => {
        setTestingGs(true);
        try {
            const res = await apiService.testGoogleSheetsConnection();
            setSheetRows(res.rows || []);
            addToast(`Sheet connected & headers initialized (${res.rowCount || 0} row(s))!`, 'success');
            loadGoogleSheetsConfig();
        } catch (err: any) {
            addToast(err.message || 'Google Sheets test failed', 'error');
        } finally {
            setTestingGs(false);
        }
    };

    const handleStartOAuth = async () => {
        try {
            const res = await apiService.getGoogleOAuthUrl();
            if (res?.url) window.location.href = res.url;
        } catch (err: any) {
            addToast(err.message || 'Unable to start Google OAuth', 'error');
        }
    };

    return (
        <div className="p-6 space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
                        <Icon name="calendar" className="h-6 w-6 text-brand-accent" />
                        Appointments &amp; Google Sheets
                    </h1>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                        Every AI-booked appointment is saved in your system table and live-synced/editable in your own Google Sheet.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setTab('table')}
                        className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors ${tab === 'table' ? 'bg-brand-accent text-white' : 'bg-white dark:bg-brand-secondary text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'}`}
                    >
                        Appointments Table
                    </button>
                    <button
                        onClick={() => setTab('google_sheets')}
                        className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors ${tab === 'google_sheets' ? 'bg-emerald-600 text-white' : 'bg-white dark:bg-brand-secondary text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'}`}
                    >
                        Google Sheet Access
                    </button>
                </div>
            </div>

            {tab === 'table' ? (
                <>
                    {/* KPI Row */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-white dark:bg-brand-secondary p-4 rounded-xl border border-slate-200 dark:border-slate-700/60">
                            <p className="text-xs text-slate-500 dark:text-slate-400">Total Appointments</p>
                            <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{stats.total || appointments.length}</p>
                        </div>
                        <div className="bg-white dark:bg-brand-secondary p-4 rounded-xl border border-slate-200 dark:border-slate-700/60">
                            <p className="text-xs text-slate-500 dark:text-slate-400">Scheduled / Confirmed</p>
                            <p className="text-2xl font-bold text-sky-600 dark:text-sky-400 mt-1">{(stats.scheduled || 0) + (stats.confirmed || 0)}</p>
                        </div>
                        <div className="bg-white dark:bg-brand-secondary p-4 rounded-xl border border-slate-200 dark:border-slate-700/60">
                            <p className="text-xs text-slate-500 dark:text-slate-400">Completed</p>
                            <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">{stats.completed || 0}</p>
                        </div>
                        <div className="bg-white dark:bg-brand-secondary p-4 rounded-xl border border-slate-200 dark:border-slate-700/60">
                            <p className="text-xs text-slate-500 dark:text-slate-400">Google Sheet Status</p>
                            <p className="text-sm font-bold mt-2">
                                {gsConfig.enabled ? (
                                    <span className="text-emerald-600 dark:text-emerald-400">● Connected ({gsConfig.sheetName || 'Appointments'})</span>
                                ) : (
                                    <button onClick={() => setTab('google_sheets')} className="text-amber-600 hover:underline">
                                        Configure Google Sheet →
                                    </button>
                                )}
                            </p>
                        </div>
                    </div>

                    {/* Toolbar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-brand-secondary p-4 rounded-xl border border-slate-200 dark:border-slate-700/60">
                        <div className="flex flex-wrap items-center gap-3 flex-1">
                            <div className="relative min-w-[220px] flex-1 max-w-sm">
                                <Icon name="search" className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search name, phone, email..."
                                    className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg dark:text-white"
                                />
                            </div>
                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="px-3 py-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg dark:text-white"
                            >
                                <option value="all">All Statuses</option>
                                <option value="scheduled">Scheduled</option>
                                <option value="confirmed">Confirmed</option>
                                <option value="rescheduled">Rescheduled</option>
                                <option value="completed">Completed</option>
                                <option value="cancelled">Cancelled</option>
                                <option value="no_show">No Show</option>
                            </select>
                        </div>
                        <div className="flex items-center gap-2">
                            <button onClick={handleExportCsv} className="px-3 py-2 text-sm font-medium bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-600 flex items-center gap-1.5">
                                <Icon name="download" className="h-4 w-4" /> Export CSV
                            </button>
                            <button onClick={openNewModal} className="px-4 py-2 text-sm font-semibold bg-brand-accent text-white rounded-lg hover:bg-sky-600 flex items-center gap-1.5">
                                <Icon name="plus-square" className="h-4 w-4" /> New Appointment
                            </button>
                        </div>
                    </div>

                    {/* Appointments Table */}
                    <div className="bg-white dark:bg-brand-secondary rounded-xl border border-slate-200 dark:border-slate-700/60 overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm text-left">
                                <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs uppercase text-slate-500 dark:text-slate-400">
                                    <tr>
                                        <th className="px-4 py-3">Customer</th>
                                        <th className="px-4 py-3">Date &amp; Time</th>
                                        <th className="px-4 py-3">Purpose / Notes</th>
                                        <th className="px-4 py-3">Agent / Source</th>
                                        <th className="px-4 py-3">Status</th>
                                        <th className="px-4 py-3">Google Sheet</th>
                                        <th className="px-4 py-3 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-200 dark:divide-slate-700/50">
                                    {loading ? (
                                        <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">Loading appointments...</td></tr>
                                    ) : appointments.length === 0 ? (
                                        <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">No appointments booked yet.</td></tr>
                                    ) : appointments.map((appt) => (
                                        <tr key={appt.id || appt._id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                                            <td className="px-4 py-3">
                                                <div className="font-semibold text-slate-900 dark:text-white">{appt.customerName}</div>
                                                <div className="text-xs text-slate-500">{appt.customerPhone}</div>
                                                {appt.customerEmail && <div className="text-xs text-slate-400">{appt.customerEmail}</div>}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="font-medium text-slate-800 dark:text-slate-200">
                                                    {appt.scheduledDateStr || new Date(appt.scheduledAt).toISOString().slice(0, 10)}
                                                </div>
                                                <div className="text-xs text-slate-500">
                                                    {appt.scheduledTimeStr || ''} ({appt.timezone || 'UTC'})
                                                </div>
                                            </td>
                                            <td className="px-4 py-3 max-w-xs">
                                                <div className="font-medium text-slate-800 dark:text-slate-200 truncate">{appt.purpose || 'Consultation'}</div>
                                                {appt.notes && <div className="text-xs text-slate-500 truncate">{appt.notes}</div>}
                                            </td>
                                            <td className="px-4 py-3">
                                                <div className="text-slate-800 dark:text-slate-200">{appt.agentName || 'AI Agent'}</div>
                                                <div className="text-[11px] uppercase tracking-wider text-slate-400">{appt.source || 'ai_voice'}</div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <select
                                                    value={appt.status}
                                                    onChange={(e) => handleQuickStatus(appt, e.target.value)}
                                                    className={`text-xs font-semibold px-2.5 py-1 rounded-full border-0 cursor-pointer ${STATUS_BADGES[appt.status] || STATUS_BADGES.scheduled}`}
                                                >
                                                    <option value="scheduled">Scheduled</option>
                                                    <option value="confirmed">Confirmed</option>
                                                    <option value="rescheduled">Rescheduled</option>
                                                    <option value="completed">Completed</option>
                                                    <option value="cancelled">Cancelled</option>
                                                    <option value="no_show">No Show</option>
                                                </select>
                                            </td>
                                            <td className="px-4 py-3">
                                                {appt.googleSheetSyncStatus === 'synced' ? (
                                                    <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                                        Synced {appt.googleSheetRowNumber ? `(Row ${appt.googleSheetRowNumber})` : ''}
                                                    </span>
                                                ) : appt.googleSheetSyncStatus === 'failed' ? (
                                                    <span className="text-xs text-rose-500" title={appt.googleSheetError}>Sync Failed</span>
                                                ) : (
                                                    <span className="text-xs text-slate-400">Local Only</span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                                                <button onClick={() => openEditModal(appt)} className="text-xs px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200">
                                                    Edit
                                                </button>
                                                <button onClick={() => handleResyncRow(appt)} className="text-xs px-2.5 py-1 rounded bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100">
                                                    Sync Sheet
                                                </button>
                                                <button onClick={() => handleDelete(appt)} className="text-xs px-2 py-1 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20">
                                                    Delete
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </>
            ) : (
                /* Per-Admin Google Sheets Configuration */
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <form onSubmit={handleSaveGoogleSheets} className="bg-white dark:bg-brand-secondary p-6 rounded-xl border border-slate-200 dark:border-slate-700/60 space-y-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Your Admin Google Sheet Connection</h2>
                            <label className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={gsConfig.enabled}
                                    onChange={(e) => setGsConfig((p: any) => ({ ...p, enabled: e.target.checked }))}
                                    className="rounded"
                                />
                                Enable Live Sync &amp; AI Sheet Editing
                            </label>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Google Spreadsheet URL or Sheet ID</label>
                            <input
                                type="text"
                                value={gsConfig.spreadsheetId}
                                onChange={(e) => setGsConfig((p: any) => ({ ...p, spreadsheetId: e.target.value }))}
                                placeholder="https://docs.google.com/spreadsheets/d/1AbC.../edit"
                                className="w-full p-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg dark:text-white"
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Sheet Tab Name</label>
                                <input
                                    type="text"
                                    value={gsConfig.sheetName}
                                    onChange={(e) => setGsConfig((p: any) => ({ ...p, sheetName: e.target.value }))}
                                    placeholder="Appointments"
                                    className="w-full p-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg dark:text-white"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1">Connection Method</label>
                                <select
                                    value={gsConfig.authMode}
                                    onChange={(e) => setGsConfig((p: any) => ({ ...p, authMode: e.target.value }))}
                                    className="w-full p-2.5 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg dark:text-white"
                                >
                                    <option value="service_account">Google Service Account JSON (Instant)</option>
                                    <option value="oauth">Sign in with Google (OAuth 2.0)</option>
                                    <option value="apps_script">Google Apps Script Web App</option>
                                </select>
                            </div>
                        </div>

                        {gsConfig.authMode === 'service_account' && (
                            <div className="space-y-2 p-3 bg-slate-50 dark:bg-slate-800/70 rounded-lg border border-slate-200 dark:border-slate-700">
                                <p className="text-xs text-slate-600 dark:text-slate-300">
                                    Paste your Google Cloud Service Account JSON key below (stored encrypted AES-256-GCM), then <strong>Share</strong> your Google Sheet as <strong>Editor</strong> with the service account email:
                                </p>
                                {gsConfig.serviceAccountEmail && (
                                    <div className="text-xs font-mono bg-white dark:bg-slate-900 p-2 rounded border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300">
                                        Share sheet with: {gsConfig.serviceAccountEmail}
                                    </div>
                                )}
                                <textarea
                                    rows={4}
                                    value={gsConfig.serviceAccountJson}
                                    onChange={(e) => setGsConfig((p: any) => ({ ...p, serviceAccountJson: e.target.value }))}
                                    placeholder='{"type":"service_account","client_email":"...","private_key":"-----BEGIN PRIVATE KEY-----..."}'
                                    className="w-full p-2 text-xs font-mono bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg dark:text-white"
                                />
                            </div>
                        )}

                        {gsConfig.authMode === 'oauth' && (
                            <div className="space-y-3 p-3 bg-slate-50 dark:bg-slate-800/70 rounded-lg border border-slate-200 dark:border-slate-700">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs text-slate-600 dark:text-slate-300">
                                        {gsConfig.hasOAuthRefreshToken
                                            ? `Connected as ${gsConfig.connectedEmail || 'Google User'}`
                                            : 'Click to grant read/write access to your Google Sheets'}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={handleStartOAuth}
                                        className="px-3 py-1.5 text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg hover:bg-slate-100"
                                    >
                                        {gsConfig.hasOAuthRefreshToken ? 'Reconnect Google' : 'Connect Google Account'}
                                    </button>
                                </div>
                                {!gsConfig.oauthPlatformConfigured && (
                                    <p className="text-[11px] text-amber-600 dark:text-amber-400">
                                        Note: Platform GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET are not set in backend `.env` yet. You can immediately use Service Account JSON or Apps Script Web App.
                                    </p>
                                )}
                            </div>
                        )}

                        {gsConfig.authMode === 'apps_script' && (
                            <div className="space-y-2 p-3 bg-slate-50 dark:bg-slate-800/70 rounded-lg border border-slate-200 dark:border-slate-700">
                                <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400">Apps Script Web App HTTPS URL</label>
                                <input
                                    type="url"
                                    value={gsConfig.appsScriptWebhookUrl}
                                    onChange={(e) => setGsConfig((p: any) => ({ ...p, appsScriptWebhookUrl: e.target.value }))}
                                    placeholder="https://script.google.com/macros/s/.../exec"
                                    className="w-full p-2 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded-lg dark:text-white"
                                />
                                <details className="text-xs text-slate-500">
                                    <summary className="cursor-pointer font-semibold text-brand-accent">View Apps Script code to paste into Extensions → Apps Script</summary>
                                    <pre className="mt-2 p-2 bg-slate-900 text-slate-100 rounded overflow-x-auto text-[11px]">{APPS_SCRIPT_SNIPPET}</pre>
                                </details>
                            </div>
                        )}

                        {gsConfig.lastError && (
                            <p className="text-xs text-rose-500 bg-rose-50 dark:bg-rose-900/20 p-2 rounded">{gsConfig.lastError}</p>
                        )}

                        <div className="flex items-center gap-3 pt-2">
                            <button type="submit" disabled={savingGs} className="px-4 py-2 bg-brand-accent text-white text-sm font-semibold rounded-lg hover:bg-sky-600 disabled:opacity-50">
                                {savingGs ? 'Saving...' : 'Save Configuration'}
                            </button>
                            <button type="button" onClick={handleTestGoogleSheets} disabled={testingGs} className="px-4 py-2 bg-emerald-600 text-white text-sm font-semibold rounded-lg hover:bg-emerald-700 disabled:opacity-50">
                                {testingGs ? 'Testing...' : 'Test & Initialize Headers'}
                            </button>
                        </div>
                    </form>

                    {/* Live Sheet Preview */}
                    <div className="bg-white dark:bg-brand-secondary p-6 rounded-xl border border-slate-200 dark:border-slate-700/60">
                        <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-2">Live Google Sheet Preview</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                            Click &quot;Test &amp; Initialize Headers&quot; to verify your AI Agent can read &amp; edit rows directly in your spreadsheet.
                        </p>
                        {sheetRows.length === 0 ? (
                            <div className="text-sm text-slate-400 py-10 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-lg">
                                No sheet rows loaded yet.
                            </div>
                        ) : (
                            <div className="overflow-x-auto max-h-96">
                                <table className="w-full text-xs text-left">
                                    <thead className="bg-slate-50 dark:bg-slate-800">
                                        <tr>
                                            <th className="px-2 py-2">Row</th>
                                            <th className="px-2 py-2">Customer</th>
                                            <th className="px-2 py-2">Date</th>
                                            <th className="px-2 py-2">Time</th>
                                            <th className="px-2 py-2">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                                        {sheetRows.map((r, i) => (
                                            <tr key={i}>
                                                <td className="px-2 py-2 font-mono">{r._rowNumber}</td>
                                                <td className="px-2 py-2">{r['Customer Name'] || r.CustomerName || '—'}</td>
                                                <td className="px-2 py-2">{r.Date || '—'}</td>
                                                <td className="px-2 py-2">{r.Time || '—'}</td>
                                                <td className="px-2 py-2">{r.Status || '—'}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Create / Edit Modal */}
            {modalOpen && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
                    <form onSubmit={handleSaveAppointment} className="bg-white dark:bg-brand-secondary rounded-2xl shadow-2xl w-full max-w-lg p-6 space-y-4">
                        <div className="flex items-center justify-between">
                            <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                                {editing ? 'Edit Appointment' : 'Book New Appointment'}
                            </h3>
                            <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-slate-600">✕</button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Customer Name *</label>
                                <input required value={form.customerName} onChange={e => setForm(p => ({ ...p, customerName: e.target.value }))} className="w-full p-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg dark:text-white" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Phone *</label>
                                <input required value={form.customerPhone} onChange={e => setForm(p => ({ ...p, customerPhone: e.target.value }))} className="w-full p-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg dark:text-white" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Email</label>
                                <input type="email" value={form.customerEmail} onChange={e => setForm(p => ({ ...p, customerEmail: e.target.value }))} className="w-full p-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg dark:text-white" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Status</label>
                                <select value={form.status} onChange={e => setForm(p => ({ ...p, status: e.target.value }))} className="w-full p-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg dark:text-white">
                                    <option value="scheduled">Scheduled</option>
                                    <option value="confirmed">Confirmed</option>
                                    <option value="rescheduled">Rescheduled</option>
                                    <option value="completed">Completed</option>
                                    <option value="cancelled">Cancelled</option>
                                    <option value="no_show">No Show</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Date</label>
                                <input type="date" value={form.scheduledDateStr} onChange={e => setForm(p => ({ ...p, scheduledDateStr: e.target.value }))} className="w-full p-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg dark:text-white" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-500 mb-1">Time</label>
                                <input type="time" value={form.scheduledTimeStr} onChange={e => setForm(p => ({ ...p, scheduledTimeStr: e.target.value }))} className="w-full p-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg dark:text-white" />
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-500 mb-1">Purpose</label>
                            <input value={form.purpose} onChange={e => setForm(p => ({ ...p, purpose: e.target.value }))} className="w-full p-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg dark:text-white" />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-500 mb-1">Notes</label>
                            <textarea rows={2} value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))} className="w-full p-2 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg dark:text-white" />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 text-sm bg-slate-100 dark:bg-slate-700 rounded-lg">Cancel</button>
                            <button type="submit" disabled={savingAppt} className="px-4 py-2 text-sm font-semibold bg-brand-accent text-white rounded-lg hover:bg-sky-600 disabled:opacity-50">
                                {savingAppt ? 'Saving...' : 'Save Appointment'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
};

export default AppointmentsHub;
