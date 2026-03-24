import { useState, useEffect } from 'react';
import axios from 'axios';
import { Shield, AlertTriangle, CheckCircle, XCircle, Search, RefreshCw, Activity, Terminal } from 'lucide-react';
import { format } from 'date-fns';

const StatusBadge = ({ status }) => {
  const styles = {
    allowed: 'bg-green-500/10 text-green-400 border border-green-500/20',
    blocked: 'bg-red-500/10 text-red-400 border border-red-500/20',
    pending_approval: 'bg-yellow-500/10 text-yellow-400 border border-yellow-500/20',
  };

  const icons = {
    allowed: <CheckCircle className="w-3.5 h-3.5 mr-1.5" />,
    blocked: <XCircle className="w-3.5 h-3.5 mr-1.5" />,
    pending_approval: <AlertTriangle className="w-3.5 h-3.5 mr-1.5" />
  };

  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${styles[status] || 'bg-zinc-800 text-zinc-300'}`}>
      {icons[status] || null}
      {status.replace('_', ' ').toUpperCase()}
    </span>
  );
};

export default function AuditDashboard() {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // all, allowed, blocked, pending_approval

  const fetchLogs = async () => {
    try {
      setLoading(true);
      const res = await axios.get('http://localhost:3000/api/audit');
      setLogs(res.data.logs.sort((a, b) => b.timestamp - a.timestamp));
    } catch (err) {
      console.error('Failed to fetch logs', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
    const interval = setInterval(fetchLogs, 2000);
    return () => clearInterval(interval);
  }, []);

  const filteredLogs = logs.filter(log => filter === 'all' || log.status === filter);

  const stats = {
    total: logs.length,
    allowed: logs.filter(l => l.status === 'allowed').length,
    blocked: logs.filter(l => l.status === 'blocked').length,
    drifted: logs.filter(l => l.drifted).length
  };

  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-100 p-8 font-sans">
      <div className="max-w-7xl mx-auto space-y-8">
        
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-500/20 flex items-center justify-center border border-indigo-500/30">
                <Shield className="w-5 h-5 text-indigo-400" />
              </div>
              <h1 className="text-3xl font-bold tracking-tight text-white">SENTRA <span className="text-zinc-500 font-normal">Audit Trail</span></h1>
            </div>
            <p className="mt-2 text-zinc-400">Runtime intent-aware enforcement layer for AI agents</p>
          </div>

          <div className="flex items-center gap-4">
            <button 
              onClick={fetchLogs}
              className="inline-flex items-center justify-center px-4 py-2 text-sm font-medium text-zinc-300 bg-zinc-800/50 border border-zinc-700/50 rounded-lg focus:outline-none focus:ring-2 focus:ring-zinc-600 hover:bg-zinc-800 hover:text-white transition-all shadow-sm"
            >
              <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin text-indigo-400' : 'text-zinc-400'}`} />
              Refresh
            </button>
          </div>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-zinc-400">Total Actions Evaluated</span>
              <Activity className="w-4 h-4 text-indigo-400" />
            </div>
            <p className="mt-2 text-3xl font-bold text-white tracking-tight">{stats.total}</p>
          </div>
          
          <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-zinc-400">Allowed Actions</span>
              <CheckCircle className="w-4 h-4 text-green-400" />
            </div>
            <p className="mt-2 text-3xl font-bold text-green-400 tracking-tight">{stats.allowed}</p>
          </div>

          <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-zinc-400">Blocked Actions</span>
              <XCircle className="w-4 h-4 text-red-500" />
            </div>
            <p className="mt-2 text-3xl font-bold text-red-500 tracking-tight">{stats.blocked}</p>
          </div>

          <div className="bg-zinc-900/50 border border-zinc-800 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-zinc-400">Intent Drifts Detected</span>
              <AlertTriangle className="w-4 h-4 text-orange-400" />
            </div>
            <p className="mt-2 text-3xl font-bold text-orange-400 tracking-tight">{stats.drifted}</p>
          </div>
        </div>

        {/* Main Content Area */}
        <div className="bg-zinc-900/70 border border-zinc-800 rounded-xl shadow-lg ring-1 ring-white/5 flex flex-col overflow-hidden">
          
          {/* Table Header Controls */}
          <div className="px-6 py-4 border-b border-zinc-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-zinc-900/50">
            <div className="flex items-center space-x-2">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input 
                  type="text" 
                  placeholder="Search intent, action..." 
                  className="pl-9 pr-4 py-2 w-64 bg-zinc-950/50 border border-zinc-800 rounded-lg text-sm text-zinc-200 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 focus:border-indigo-500/50 transition-colors placeholder:text-zinc-600"
                />
              </div>
            </div>

            <div className="flex bg-zinc-950/50 rounded-lg p-1 border border-zinc-800">
              {['all', 'allowed', 'pending_approval', 'blocked'].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-all ${
                    filter === tab 
                      ? 'bg-zinc-800 text-white shadow-sm' 
                      : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'
                  }`}
                >
                  {tab === 'all' ? 'All' : tab.replace('_', ' ').charAt(0).toUpperCase() + tab.replace('_', ' ').slice(1)}
                </button>
              ))}
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto min-h-[400px]">
            <table className="w-full text-left text-sm whitespace-nowrap">
              <thead className="bg-zinc-900/50 text-zinc-400 sticky top-0 border-b border-zinc-800">
                <tr>
                  <th className="px-6 py-3 font-medium">Timestamp</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Agent</th>
                  <th className="px-6 py-3 font-medium">Intent Context</th>
                  <th className="px-6 py-3 font-medium flex items-center gap-2">
                    <Terminal className="w-3.5 h-3.5" />
                    Action Requested
                  </th>
                  <th className="px-6 py-3 font-medium w-full">Decision Rationale</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80 bg-zinc-900/30">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-20 text-center text-zinc-500">
                      <div className="flex flex-col items-center justify-center">
                        <Terminal className="w-8 h-8 opacity-20 mb-3" />
                        <p>No agent actions recorded yet.</p>
                        <p className="text-xs text-zinc-600 mt-1">Start a session via the API to see logs appear here.</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => (
                    <tr 
                      key={log.id} 
                      className="group hover:bg-zinc-800/40 transition-colors duration-150"
                    >
                      <td className="px-6 py-4 text-zinc-400 font-mono text-xs">
                        {format(new Date(log.timestamp), 'HH:mm:ss.SSS')}
                      </td>
                      <td className="px-6 py-4">
                        <StatusBadge status={log.status} />
                      </td>
                      <td className="px-6 py-4 font-mono text-xs text-zinc-300">
                        {log.agentId}
                      </td>
                      <td className="px-6 py-4 text-indigo-300 font-mono text-xs bg-indigo-500/5 px-2 py-1 rounded inline-flex mt-3 mb-3 ml-6 border border-indigo-500/10">
                        {log.intent}
                      </td>
                      <td className="px-6 py-4">
                        <span className="font-mono text-[13px] text-zinc-200 bg-zinc-800 px-2 py-1 rounded-md border border-zinc-700/50">
                          {log.action}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-zinc-400 text-[13px] whitespace-normal max-w-md">
                        <span className={log.drifted ? 'text-orange-400/90' : ''}>
                          {log.reason}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          
        </div>
      </div>
    </div>
  );
}
