import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  Search, Filter, Upload, Download, Package, ChevronDown, ChevronRight,
  Plus, Trash2, Pencil, Users, LogOut, Shield, User, RefreshCw, X, Layers,
  ArrowUpDown, ArrowUp, ArrowDown, Bell,
} from 'lucide-react';
import { Shipment, ShipmentStatus, transitTimeDays } from '../types';
import { fetchShipments, upsertShipment, upsertShipments, deleteShipment, deleteShipments } from '../data/store';
import { parseExcelFile, exportToExcel } from '../utils/excel';
import { useAuth } from '../contexts/AuthContext';
import StatusBadge from './StatusBadge';
import ShipmentModal from './ShipmentModal';

interface Props {
  onView: (id: string) => void;
  onViewContainer: (container: string) => void;
  onViewPartNumber: (partNumber: string) => void;
  onUserManagement: () => void;
  onAlerts: () => void;
}

type StatusFilter = 'ALL' | ShipmentStatus;

const STATUS_OPTIONS: { value: StatusFilter; label: string }[] = [
  { value: 'ALL', label: 'All Status' },
  { value: 'AT_DEPARTURE_PORT', label: 'At Departure Port' },
  { value: 'DEPARTED', label: 'Departed' },
  { value: 'IN_TRANSIT', label: 'In Transit' },
  { value: 'ARRIVED', label: 'Arrived' },
  { value: 'DELIVERED', label: 'Delivered' },
];

export default function Dashboard({ onView, onViewContainer, onViewPartNumber, onUserManagement, onAlerts }: Props) {
  const { profile, signOut } = useAuth();
  const isAdmin = profile?.role === 'admin';

  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [cwFilter, setCwFilter] = useState('ALL');
  const [vesselFilter, setVesselFilter] = useState('ALL');
  const [statusOpen, setStatusOpen] = useState(false);
  const [cwOpen, setCwOpen] = useState(false);
  const [vesselOpen, setVesselOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const [importWarning, setImportWarning] = useState('');
  const [editTarget, setEditTarget] = useState<Shipment | null | 'new'>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [searchFocused, setSearchFocused] = useState(false);
  const [suggestionIndex, setSuggestionIndex] = useState(-1);
  const [groupByContainer, setGroupByContainer] = useState(false);
  const [groupByPartNumber, setGroupByPartNumber] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deletingBulk, setDeletingBulk] = useState(false);

  const fileRef = useRef<HTMLInputElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const cwRef = useRef<HTMLDivElement>(null);
  const vesselRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoadingData(true);
    try {
      const data = await fetchShipments();
      setShipments(data);
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    function handle(e: MouseEvent) {
      if (statusRef.current && !statusRef.current.contains(e.target as Node)) setStatusOpen(false);
      if (cwRef.current && !cwRef.current.contains(e.target as Node)) setCwOpen(false);
      if (vesselRef.current && !vesselRef.current.contains(e.target as Node)) setVesselOpen(false);
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) setSearchFocused(false);
    }
    document.addEventListener('mousedown', handle);
    return () => document.removeEventListener('mousedown', handle);
  }, []);

  const allCWs = Array.from(new Set(shipments.map((s) => s.cw))).sort();
  const allVessels = Array.from(new Set(shipments.map((s) => s.vessel))).sort();

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || q.length < 1) return [];
    const seen = new Set<string>();
    const results: { label: string; value: string }[] = [];
    const add = (label: string, value: string) => {
      const key = `${label}:${value.toLowerCase()}`;
      if (value && value.toLowerCase().includes(q) && !seen.has(key)) {
        seen.add(key);
        results.push({ label, value });
      }
    };
    for (const s of shipments) {
      add('LLS Ref', s.llsReference);
      add('Invoice Spl', s.invoice);
      add('Delivery Note', s.deliveryNote);
      add('PO', s.po);
      add('Booking', s.booking);
      add('Container', s.container);
      add('Supplier', s.supplier);
      add('Part Number', s.partNumber);
      add('Vessel', s.vessel);
      add('CW', s.cw);
    }
    return results.slice(0, 8);
  }, [query, shipments]);

  const filtered = shipments.filter((s) => {
    const q = query.toLowerCase();
    const matchQ =
      !q ||
      s.cw.toLowerCase().includes(q) ||
      s.llsReference.toLowerCase().includes(q) ||
      s.supplier.toLowerCase().includes(q) ||
      s.invoice.toLowerCase().includes(q) ||
      s.deliveryNote.toLowerCase().includes(q) ||
      s.po.toLowerCase().includes(q) ||
      s.partNumber.toLowerCase().includes(q) ||
      s.vessel.toLowerCase().includes(q) ||
      s.container.toLowerCase().includes(q) ||
      s.booking.toLowerCase().includes(q);
    const matchStatus = statusFilter === 'ALL' || s.status === statusFilter;
    const matchCW = cwFilter === 'ALL' || s.cw === cwFilter;
    const matchVessel = vesselFilter === 'ALL' || s.vessel === vesselFilter;
    return matchQ && matchStatus && matchCW && matchVessel;
  });

  const COL_KEYS: Record<string, keyof Shipment> = {
    'CW Consolidation': 'cw',
    'LLS Reference': 'llsReference',
    'Supplier': 'supplier',
    'Invoice Spl': 'invoice',
    'Delivery Note': 'deliveryNote',
    'PO': 'po',
    'Part Number': 'partNumber',
    'Quantity': 'quantity',
    'Package': 'package',
    'Kilo': 'kilo',
    'Pick up': 'pickUp',
    'Booking': 'booking',
    'Vessel': 'vessel',
    'Container': 'container',
    'ETS': 'ets',
    'ETA': 'eta',
    'Invoice LLS': 'llsInvoice',
    'Status': 'status',
  };

  function handleSort(col: string) {
    if (!COL_KEYS[col]) return;
    if (sortCol === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else { setSortCol(col); setSortDir('asc'); }
  }

  const sorted = useMemo(() => {
    if (!sortCol || !COL_KEYS[sortCol]) return filtered;
    const key = COL_KEYS[sortCol];
    return [...filtered].sort((a, b) => {
      const av = a[key] ?? '';
      const bv = b[key] ?? '';
      const cmp = typeof av === 'number' && typeof bv === 'number'
        ? av - bv
        : String(av).localeCompare(String(bv));
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [filtered, sortCol, sortDir]);

  const grouped = useMemo(() => {
    const map = new Map<string, Shipment[]>();
    for (const s of filtered) {
      const key = s.container || '(no container)';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  const groupedByPartNumber = useMemo(() => {
    const map = new Map<string, Shipment[]>();
    for (const s of filtered) {
      const key = s.partNumber || '(no part number)';
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(s);
    }
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [filtered]);

  function toggleGroup(key: string) {
    setCollapsedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    if (!isAdmin) return;
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportError('');
    setImportWarning('');
    try {
      const imported = await parseExcelFile(file);
      const warn = (imported as typeof imported & { duplicateWarning?: string }).duplicateWarning;
      await upsertShipments(imported);
      await load();
      if (warn) setImportWarning(warn);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
          ? String((err as { message: unknown }).message)
          : typeof err === 'string'
          ? err
          : 'Failed to parse file. Check column headers and try again.';
      setImportError(msg || 'Failed to parse file. Check column headers and try again.');
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function handleSave(s: Shipment) {
    await upsertShipment(s);
    setEditTarget(null);
    await load();
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Delete this shipment? This cannot be undone.')) return;
    setDeletingId(id);
    await deleteShipment(id);
    setDeletingId(null);
    setShipments((prev) => prev.filter((s) => s.id !== id));
    setSelectedIds((prev) => { const next = new Set(prev); next.delete(id); return next; });
  }

  async function handleBulkDelete() {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (!window.confirm(`Delete ${ids.length} selected shipment${ids.length > 1 ? 's' : ''}? This cannot be undone.`)) return;
    setDeletingBulk(true);
    try {
      await deleteShipments(ids);
      const idSet = new Set(ids);
      setShipments((prev) => prev.filter((s) => !idSet.has(s.id)));
      setSelectedIds(new Set());
    } catch (err) {
      console.error('Bulk delete failed:', err);
      alert('Delete failed. Please try again.');
    } finally {
      setDeletingBulk(false);
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedIds.size === sorted.length && sorted.length > 0) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(sorted.map((s) => s.id)));
    }
  }

  function fmtDate(iso: string) {
    if (!iso) return '—';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? iso : `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
  }

  function ddpLeadTime(eta: string, days: number): string {
    if (!eta) return '—';
    const d = new Date(eta);
    if (isNaN(d.getTime())) return '—';
    d.setDate(d.getDate() + (days ?? 10));
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
  }

  function ddpDeviation(customClearance: number | undefined): string {
    const diff = (customClearance ?? 10) - 10;
    if (diff === 0) return '0';
    return diff > 0 ? `+${diff}` : `${diff}`;
  }


  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 px-6 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="Knipping Logo" className="h-28 w-auto object-contain" />
          <div>
            <h1 className="text-base font-bold text-gray-900 leading-tight">Knipping- LLS Mexico Consol Dashboard</h1>
            <p className="text-xs text-gray-400">Monitor all your shipments</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* User info */}
          <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-xl mr-1">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-bold ${isAdmin ? 'bg-blue-600' : 'bg-gray-400'}`}>
              {(profile?.full_name || profile?.email || '?').charAt(0).toUpperCase()}
            </div>
            <div className="text-xs">
              <p className="font-semibold text-gray-800 leading-none">{profile?.full_name || profile?.email}</p>
              <p className={`mt-0.5 flex items-center gap-1 ${isAdmin ? 'text-blue-600' : 'text-gray-400'}`}>
                {isAdmin ? <Shield className="w-2.5 h-2.5" /> : <User className="w-2.5 h-2.5" />}
                {profile?.role}
              </p>
            </div>
          </div>

          {isAdmin && (
            <button
              onClick={onAlerts}
              className="flex items-center gap-1.5 px-3 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
            >
              <Bell className="w-4 h-4" />
              Alerts
            </button>
          )}

          {isAdmin && (
            <button
              onClick={onUserManagement}
              className="flex items-center gap-1.5 px-3 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
            >
              <Users className="w-4 h-4" />
              Users
            </button>
          )}

          <button
            onClick={() => exportToExcel(shipments)}
            className="flex items-center gap-1.5 px-3 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
          >
            <Download className="w-4 h-4" />
            Export
          </button>

          {isAdmin && (
            <>
              <button
                onClick={() => fileRef.current?.click()}
                disabled={importing}
                className="flex items-center gap-1.5 px-3 py-2 text-sm text-gray-600 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-50"
              >
                <Upload className="w-4 h-4" />
                {importing ? 'Importing…' : 'Import'}
              </button>
              <button
                onClick={() => setEditTarget('new')}
                className="flex items-center gap-1.5 px-3 py-2 text-sm text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </>
          )}

          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={handleImport} />

          <button
            onClick={signOut}
            className="p-2 text-gray-400 hover:text-gray-600 transition-colors"
            title="Sign out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="px-6 py-5">
        {importError && (
          <div className="mb-4 px-4 py-3 bg-rose-50 border border-rose-200 text-rose-700 rounded-lg text-sm whitespace-pre-line">
            {importError}
          </div>
        )}

        {importWarning && (
          <div className="mb-4 px-4 py-3 bg-amber-50 border border-amber-200 text-amber-700 rounded-lg text-sm flex items-start justify-between gap-3">
            <span>{importWarning}</span>
            <button onClick={() => setImportWarning('')} className="shrink-0 text-amber-400 hover:text-amber-600 transition-colors mt-0.5">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <div ref={searchRef} className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none z-10" />
            <input
              type="text"
              placeholder="Search parameters"
              value={query}
              onChange={(e) => { setQuery(e.target.value); setSuggestionIndex(-1); }}
              onFocus={() => setSearchFocused(true)}
              onKeyDown={(e) => {
                if (!suggestions.length) return;
                if (e.key === 'ArrowDown') { e.preventDefault(); setSuggestionIndex((i) => Math.min(i + 1, suggestions.length - 1)); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setSuggestionIndex((i) => Math.max(i - 1, -1)); }
                else if (e.key === 'Enter' && suggestionIndex >= 0) { e.preventDefault(); setQuery(suggestions[suggestionIndex].value); setSearchFocused(false); setSuggestionIndex(-1); }
                else if (e.key === 'Escape') { setSearchFocused(false); setSuggestionIndex(-1); }
              }}
              className="pl-9 pr-8 py-2 text-sm border border-gray-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent placeholder:text-gray-400 w-80"
            />
            {query && (
              <button
                onClick={() => { setQuery(''); setSuggestionIndex(-1); }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-300 hover:text-gray-500 transition-colors"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            {searchFocused && suggestions.length > 0 && (
              <div className="absolute left-0 top-full mt-1 w-full min-w-[320px] bg-white border border-gray-200 rounded-xl shadow-xl z-40 py-1.5 overflow-hidden">
                <p className="px-3 pb-1 text-[10px] font-semibold text-gray-400 uppercase tracking-wider">Suggestions</p>
                {suggestions.map((s, i) => (
                  <button
                    key={i}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => { setQuery(s.value); setSearchFocused(false); setSuggestionIndex(-1); }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm text-left transition-colors ${i === suggestionIndex ? 'bg-blue-50' : 'hover:bg-gray-50'}`}
                  >
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-gray-100 text-gray-500 shrink-0 min-w-[70px] justify-center">
                      {s.label}
                    </span>
                    <span className="text-gray-800 truncate">{s.value}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <DropdownFilter
            ref={cwRef}
            open={cwOpen}
            onToggle={() => { setCwOpen((o) => !o); setStatusOpen(false); setVesselOpen(false); }}
            label={cwFilter === 'ALL' ? 'All CW' : cwFilter}
          >
            <DropItem active={cwFilter === 'ALL'} onClick={() => { setCwFilter('ALL'); setCwOpen(false); }}>All CW</DropItem>
            {allCWs.map((cw) => (
              <DropItem key={cw} active={cwFilter === cw} onClick={() => { setCwFilter(cw); setCwOpen(false); }}>{cw}</DropItem>
            ))}
          </DropdownFilter>

          <DropdownFilter
            ref={vesselRef}
            open={vesselOpen}
            onToggle={() => { setVesselOpen((o) => !o); setStatusOpen(false); setCwOpen(false); }}
            label={vesselFilter === 'ALL' ? 'All Vessels' : vesselFilter}
          >
            <DropItem active={vesselFilter === 'ALL'} onClick={() => { setVesselFilter('ALL'); setVesselOpen(false); }}>All Vessels</DropItem>
            {allVessels.map((v) => (
              <DropItem key={v} active={vesselFilter === v} onClick={() => { setVesselFilter(v); setVesselOpen(false); }}>{v}</DropItem>
            ))}
          </DropdownFilter>

          <DropdownFilter
            ref={statusRef}
            open={statusOpen}
            onToggle={() => { setStatusOpen((o) => !o); setCwOpen(false); setVesselOpen(false); }}
            label={STATUS_OPTIONS.find((o) => o.value === statusFilter)?.label ?? 'All Status'}
            icon={<Filter className="w-3.5 h-3.5 text-gray-400" />}
          >
            {STATUS_OPTIONS.map((opt) => (
              <DropItem key={opt.value} active={statusFilter === opt.value} onClick={() => { setStatusFilter(opt.value); setStatusOpen(false); }}>
                {opt.label}
              </DropItem>
            ))}
          </DropdownFilter>

          <button onClick={load} className="p-2 text-gray-400 hover:text-gray-600 transition-colors" title="Refresh">
            <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
          </button>

          <button
            onClick={() => { setGroupByPartNumber((v) => !v); if (!groupByPartNumber) setGroupByContainer(false); setCollapsedGroups(new Set()); }}
            className={`flex items-center gap-1.5 px-3 py-2 text-sm border rounded-lg transition-colors font-medium ${groupByPartNumber ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'}`}
            title="Group by part number"
          >
            <Layers className="w-3.5 h-3.5" />
            Group by Part Number
          </button>

          <button
            onClick={() => { setGroupByContainer((v) => !v); if (!groupByContainer) setGroupByPartNumber(false); setCollapsedGroups(new Set()); }}
            className={`flex items-center gap-1.5 px-3 py-2 text-sm border rounded-lg transition-colors font-medium ${groupByContainer ? 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700' : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'}`}
            title="Group by container"
          >
            <Layers className="w-3.5 h-3.5" />
            Group by Container
          </button>

          <span className="ml-auto text-xs text-gray-400">
            {filtered.length} of {shipments.length} rows
          </span>
        </div>

        {/* Part Number card grid */}
        {groupByPartNumber ? (
          loadingData ? (
            <div className="flex items-center justify-center py-20 text-gray-400 text-sm">Loading shipments…</div>
          ) : groupedByPartNumber.length === 0 ? (
            <div className="flex items-center justify-center py-20 text-gray-400 text-sm">No shipments match your filters.</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {groupedByPartNumber.map(([partKey, rows]) => {
                const totalKg = rows.reduce((sum, r) => sum + (r.kilo || 0), 0);
                const totalPieces = rows.reduce((sum, r) => {
                  const n = parseInt(r.quantity);
                  return sum + (isNaN(n) ? 0 : n);
                }, 0);
                const suppliers = Array.from(new Set(rows.map((r) => r.supplier).filter(Boolean)));
                const statuses = Array.from(new Set(rows.map((r) => r.status)));
                return (
                  <button
                    key={partKey}
                    onClick={() => onViewPartNumber(partKey)}
                    className="group text-left bg-white border border-gray-200 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-emerald-300 hover:-translate-y-0.5 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-emerald-50 flex items-center justify-center shrink-0 group-hover:bg-emerald-100 transition-colors">
                          <Layers className="text-emerald-600" style={{ width: 18, height: 18 }} />
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-0.5">Part Number</p>
                          <p className="font-mono font-bold text-gray-900 text-sm leading-tight">{partKey}</p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-emerald-500 transition-colors mt-1 shrink-0" />
                    </div>
                    <div className="grid grid-cols-3 gap-2 mb-4">
                      <div className="bg-gray-50 rounded-xl px-3 py-2.5 text-center">
                        <p className="text-lg font-bold text-gray-900 leading-none">{rows.length}</p>
                        <p className="text-[10px] text-gray-400 mt-0.5">Shipments</p>
                      </div>
                      <div className="bg-gray-50 rounded-xl px-3 py-2.5 text-center">
                        <p className="text-lg font-bold text-gray-900 leading-none">{totalKg.toLocaleString()}</p>
                        <p className="text-[10px] text-gray-400 mt-0.5">kg</p>
                      </div>
                      <div className="bg-gray-50 rounded-xl px-3 py-2.5 text-center">
                        <p className="text-lg font-bold text-gray-900 leading-none">{totalPieces > 0 ? totalPieces.toLocaleString() : '—'}</p>
                        <p className="text-[10px] text-gray-400 mt-0.5">Pieces</p>
                      </div>
                    </div>
                    {suppliers.length > 0 && (
                      <p className="text-xs text-gray-500 truncate mb-3">
                        <span className="font-medium text-gray-700">Supplier:</span> {suppliers.join(', ')}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-1">
                      {statuses.map((st) => (
                        <StatusBadge key={st} status={st} />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          )
        ) : null}

        {/* Container card grid */}
        {!groupByPartNumber && groupByContainer ? (
          loadingData ? (
            <div className="flex items-center justify-center py-20 text-gray-400 text-sm">Loading shipments…</div>
          ) : grouped.length === 0 ? (
            <div className="flex items-center justify-center py-20 text-gray-400 text-sm">No shipments match your filters.</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {grouped.map(([containerKey, rows]) => {
                const totalKg = rows.reduce((sum, r) => sum + (r.kilo || 0), 0);
                const totalPieces = rows.reduce((sum, r) => {
                  const n = parseInt(r.quantity);
                  return sum + (isNaN(n) ? 0 : n);
                }, 0);
                const vessels = Array.from(new Set(rows.map((r) => r.vessel).filter(Boolean)));
                const statuses = Array.from(new Set(rows.map((r) => r.status)));
                const etaDates = rows.map((r) => r.eta).filter(Boolean).sort();
                const earliestEta = etaDates[0];
                return (
                  <button
                    key={containerKey}
                    onClick={() => onViewContainer(containerKey)}
                    className="group text-left bg-white border border-gray-200 rounded-2xl p-5 shadow-sm hover:shadow-md hover:border-blue-300 hover:-translate-y-0.5 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {/* Container number */}
                    <div className="flex items-start justify-between mb-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center shrink-0 group-hover:bg-blue-100 transition-colors">
                          <Layers className="w-4.5 h-4.5 text-blue-600" style={{ width: 18, height: 18 }} />
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold text-gray-400 uppercase tracking-wide mb-0.5">Container</p>
                          <p className="font-mono font-bold text-gray-900 text-sm leading-tight">{containerKey}</p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-blue-500 transition-colors mt-1 shrink-0" />
                    </div>

                    {/* Stats row */}
                    <div className="grid grid-cols-3 gap-2 mb-4">
                      <div className="bg-gray-50 rounded-xl px-3 py-2.5 text-center">
                        <p className="text-lg font-bold text-gray-900 leading-none">{rows.length}</p>
                        <p className="text-[10px] text-gray-400 mt-0.5">Shipments</p>
                      </div>
                      <div className="bg-gray-50 rounded-xl px-3 py-2.5 text-center">
                        <p className="text-lg font-bold text-gray-900 leading-none">{totalKg.toLocaleString()}</p>
                        <p className="text-[10px] text-gray-400 mt-0.5">kg</p>
                      </div>
                      <div className="bg-gray-50 rounded-xl px-3 py-2.5 text-center">
                        <p className="text-lg font-bold text-gray-900 leading-none">{totalPieces > 0 ? totalPieces.toLocaleString() : '—'}</p>
                        <p className="text-[10px] text-gray-400 mt-0.5">Pieces</p>
                      </div>
                    </div>

                    {/* Vessel */}
                    {vessels.length > 0 && (
                      <p className="text-xs text-gray-500 truncate mb-2">
                        <span className="font-medium text-gray-700">Vessel:</span> {vessels.join(', ')}
                      </p>
                    )}

                    {/* ETA */}
                    {earliestEta && (
                      <p className="text-xs text-gray-500 mb-3">
                        <span className="font-medium text-gray-700">ETA:</span> {fmtDate(earliestEta)}
                      </p>
                    )}

                    {/* Status chips */}
                    <div className="flex flex-wrap gap-1">
                      {statuses.map((st) => (
                        <StatusBadge key={st} status={st} />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          )
        ) : null}

        {/* Bulk action bar */}
        {isAdmin && selectedIds.size > 0 && (
          <div className="flex items-center gap-3 px-4 py-2.5 bg-rose-50 border border-rose-200 rounded-xl text-sm">
            <span className="text-rose-700 font-medium">
              {selectedIds.size} shipment{selectedIds.size > 1 ? 's' : ''} selected
            </span>
            <button
              onClick={handleBulkDelete}
              disabled={deletingBulk}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {deletingBulk ? 'Deleting…' : 'Delete selected'}
            </button>
            <button
              onClick={() => setSelectedIds(new Set())}
              className="ml-auto text-rose-400 hover:text-rose-600 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Flat table */}
        {!groupByPartNumber && !groupByContainer && (
          <div className="bg-white border border-gray-200 rounded-xl shadow-sm overflow-hidden">
            <div className="overflow-x-auto max-h-[calc(100vh-220px)] overflow-y-auto">
              <table className="w-full text-xs whitespace-nowrap">
                <thead className="sticky top-0 z-10">
                  <tr className="bg-gray-50 border-b border-gray-200">
                    {isAdmin && (
                      <th className="w-8 px-3 py-2.5 bg-gray-50 border-r border-gray-100" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          className="rounded border-gray-300 text-blue-600 cursor-pointer"
                          checked={sorted.length > 0 && selectedIds.size === sorted.length}
                          ref={(el) => { if (el) el.indeterminate = selectedIds.size > 0 && selectedIds.size < sorted.length; }}
                          onChange={toggleSelectAll}
                        />
                      </th>
                    )}
                    {[
                      'CW Consolidation','LLS Reference','Supplier','Invoice Spl','Delivery Note',
                      'PO','Part Number','Quantity','Quantity Unit','Package','Package Unit','Kilo',
                      'Pick up','Booking','Vessel','Container',
                      'ETS','ETA','Transit Time (Days)','DDP ETA KN-MX','Requested DDP ETA KN-MX','DDP ETA Deviation (Days)','Status',
                      ...(isAdmin ? ['DDP Lead Time (Days)', ''] : []),
                      'Remarks',
                      'Invoice LLS',
                    ].map((h, i) => {
                      const sortable = !!COL_KEYS[h];
                      const active = sortCol === h;
                      return (
                        <th
                          key={i}
                          onClick={() => handleSort(h)}
                          className={`text-left px-3 py-2.5 text-xs font-semibold text-gray-500 tracking-wide border-r border-gray-100 last:border-r-0 bg-gray-50 ${sortable ? 'cursor-pointer select-none hover:bg-gray-100 hover:text-gray-700' : ''}`}
                        >
                          <div className="flex items-center gap-1">
                            {h}
                            {sortable && (
                              active
                                ? sortDir === 'asc'
                                  ? <ArrowUp className="w-3 h-3 text-blue-500 shrink-0" />
                                  : <ArrowDown className="w-3 h-3 text-blue-500 shrink-0" />
                                : <ArrowUpDown className="w-3 h-3 text-gray-300 shrink-0" />
                            )}
                          </div>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {loadingData ? (
                    <tr>
                      <td colSpan={isAdmin ? 26 : 23} className="px-4 py-12 text-center text-gray-400">
                        Loading shipments…
                      </td>
                    </tr>
                  ) : filtered.length === 0 ? (
                    <tr>
                      <td colSpan={isAdmin ? 26 : 23} className="px-4 py-12 text-center text-gray-400">
                        No shipments match your filters.
                      </td>
                    </tr>
                  ) : (
                    sorted.map((s) => (
                      <tr
                        key={s.id}
                        onClick={() => onView(s.id)}
                        className={`transition-colors cursor-pointer group ${selectedIds.has(s.id) ? 'bg-blue-50' : 'hover:bg-blue-50/40'}`}
                      >
                        {isAdmin && (
                          <td className="px-3 py-2 border-r border-gray-50" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              className="rounded border-gray-300 text-blue-600 cursor-pointer"
                              checked={selectedIds.has(s.id)}
                              onChange={() => toggleSelect(s.id)}
                            />
                          </td>
                        )}
                        <td className="px-3 py-2 border-r border-gray-50">
                          <span className="text-gray-700">{s.cw.replace(/^CW/i, '')}</span>
                        </td>
                        <td className="px-3 py-2 text-gray-700 border-r border-gray-50">{s.llsReference}</td>
                        <td className="px-3 py-2 text-gray-700 border-r border-gray-50">{s.supplier}</td>
                        <td className="px-3 py-2 text-gray-600 border-r border-gray-50">{s.invoice}</td>
                        <td className="px-3 py-2 text-gray-600 border-r border-gray-50">{s.deliveryNote}</td>
                        <td className="px-3 py-2 text-gray-600 border-r border-gray-50">{s.po || '—'}</td>
                        <td className="px-3 py-2 text-gray-700 font-medium border-r border-gray-50 max-w-[180px] truncate">{s.partNumber}</td>
                        <td className="px-3 py-2 text-gray-600 border-r border-gray-50">{s.quantity}</td>
                        <td className="px-3 py-2 text-gray-600 border-r border-gray-50">{s.quantityUnit}</td>
                        <td className="px-3 py-2 text-gray-600 border-r border-gray-50">{s.package}</td>
                        <td className="px-3 py-2 text-gray-600 border-r border-gray-50">{s.packageUnit}</td>
                        <td className="px-3 py-2 text-gray-600 border-r border-gray-50 text-right">{s.kilo}</td>
                        <td className="px-3 py-2 text-gray-600 border-r border-gray-50">{fmtDate(s.pickUp)}</td>
                        <td className="px-3 py-2 text-gray-700 font-medium border-r border-gray-50">{s.booking}</td>
                        <td className="px-3 py-2 text-gray-700 border-r border-gray-50">{s.vessel}</td>
                        <td className="px-3 py-2 text-gray-700 font-medium border-r border-gray-50">{s.container}</td>
                        <td className="px-3 py-2 text-gray-600 border-r border-gray-50">{fmtDate(s.ets)}</td>
                        <td className="px-3 py-2 text-gray-600 border-r border-gray-50">{fmtDate(s.eta)}</td>
                        <td className={`px-3 py-2 border-r border-gray-50 text-center font-medium ${(() => { const tt = transitTimeDays(s.pickUp, s.eta); return tt !== null && tt > 42 ? 'text-red-600 bg-red-50' : 'text-gray-600'; })()}`}>{(() => { const tt = transitTimeDays(s.pickUp, s.eta); return tt === null ? '—' : tt; })()}</td>
                        <td className="px-3 py-2 text-gray-600 border-r border-gray-50">{ddpLeadTime(s.eta, s.customClearance ?? 10)}</td>
                        <td className="px-3 py-2 text-gray-600 border-r border-gray-50">{s.requestedDdpEta ? fmtDate(s.requestedDdpEta) : '—'}</td>
                        <td className={`px-3 py-2 border-r border-gray-50 text-center font-medium ${(() => { const d = (s.customClearance ?? 10) - 10; return d > 5 ? 'text-red-600' : d > 0 ? 'text-orange-500' : 'text-emerald-600'; })()}`}>{ddpDeviation(s.customClearance)}</td>
                        <td className="px-3 py-2 border-r border-gray-50">
                          <StatusBadge status={s.status} note={s.statusNote} />
                        </td>
                        {isAdmin && (
                          <td className="px-3 py-2 text-center text-gray-700 border-r border-gray-50 font-medium">{s.customClearance ?? 10}</td>
                        )}
                        {isAdmin && (
                          <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button
                                onClick={() => setEditTarget(s)}
                                className="p-1.5 text-gray-400 hover:text-blue-600 transition-colors"
                                title="Edit"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDelete(s.id)}
                                disabled={deletingId === s.id}
                                className="p-1.5 text-gray-400 hover:text-rose-600 transition-colors disabled:opacity-40"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        )}
                        <td className="px-3 py-2 text-gray-600 border-l border-gray-100 max-w-[240px] truncate" title={s.remarks || ''}>{s.remarks || '—'}</td>
                        <td className="px-3 py-2 text-gray-600 border-l border-gray-100">{s.llsInvoice || '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 py-2.5 border-t border-gray-100 bg-gray-50/40 text-xs text-gray-400">
              Showing {filtered.length} of {shipments.length} shipment{shipments.length !== 1 ? 's' : ''}
            </div>
          </div>
        )}
      </main>

      {/* Add/Edit modal */}
      {editTarget !== null && (
        <ShipmentModal
          initial={editTarget === 'new' ? undefined : editTarget}
          onSave={handleSave}
          onClose={() => setEditTarget(null)}
        />
      )}
    </div>
  );
}

/* ── mini dropdown ── */
import { forwardRef } from 'react';

const DropdownFilter = forwardRef<HTMLDivElement, {
  open: boolean; onToggle: () => void; label: string;
  icon?: React.ReactNode; children: React.ReactNode;
}>(({ open, onToggle, label, icon, children }, ref) => (
  <div ref={ref} className="relative">
    <button
      onClick={onToggle}
      className="flex items-center gap-1.5 px-3 py-2 text-sm border border-gray-200 rounded-lg bg-white hover:bg-gray-50 transition-colors font-medium text-gray-700"
    >
      {icon}
      {label}
      <ChevronDown className={`w-3.5 h-3.5 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
    </button>
    {open && (
      <div className="absolute left-0 top-full mt-1 min-w-[160px] bg-white border border-gray-200 rounded-lg shadow-lg z-30 py-1 max-h-60 overflow-y-auto">
        {children}
      </div>
    )}
  </div>
));

function DropItem({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`w-full text-left px-3 py-2 text-sm transition-colors ${active ? 'bg-blue-50 text-blue-700 font-semibold' : 'text-gray-700 hover:bg-gray-50'}`}
    >
      {children}
    </button>
  );
}
