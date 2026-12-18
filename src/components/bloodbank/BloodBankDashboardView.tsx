import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Droplet,
  FileText,
  FlaskConical,
  History,
  LayoutDashboard,
  LogOut,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Truck,
  Users,
} from 'lucide-react';
import type { AuthSession } from '../../services/orgApi';
import type { BloodBankDashboardPayload } from '../../types/bloodBank';
import type { BloodComponent, BloodType } from '../../types/blood';
import {
  addBloodInventoryApi,
  fetchBloodBankDashboardApi,
  recordBloodCollectionApi,
  recordBloodIssueApi,
} from '../../services/bloodBankApi';

type BloodBankNavKey =
  | 'overview'
  | 'inventory'
  | 'components'
  | 'hospital_requests'
  | 'donor_coordination'
  | 'appointments'
  | 'collections'
  | 'testing'
  | 'expiry'
  | 'issues'
  | 'camps'
  | 'analytics'
  | 'profile'
  | 'verification'
  | 'settings';

interface BloodBankDashboardViewProps {
  session: AuthSession;
  onLogout: () => void;
}

const BLOOD_TYPES: BloodType[] = ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];
const COMPONENTS: BloodComponent[] = [
  'Red Blood Cells (PRBC)',
  'Whole Blood',
  'Fresh Frozen Plasma',
];

export const BloodBankDashboardView: React.FC<BloodBankDashboardViewProps> = ({ session, onLogout }) => {
  const [nav, setNav] = useState<BloodBankNavKey>('overview');
  const [data, setData] = useState<BloodBankDashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add inventory state
  const [invBloodType, setInvBloodType] = useState<BloodType>('O+');
  const [invComponent, setInvComponent] = useState<BloodComponent>('Red Blood Cells (PRBC)');
  const [invUnits, setInvUnits] = useState(5);
  const [invBatch, setInvBatch] = useState('');
  const [invExpiry, setInvExpiry] = useState('');
  const [invStorage, setInvStorage] = useState('Cold Room A · Rack 1');

  // Record collection state
  const [colAlias, setColAlias] = useState('');
  const [colBloodType, setColBloodType] = useState<BloodType>('O+');
  const [colComponent, setColComponent] = useState<BloodComponent>('Whole Blood');
  const [colUnits, setColUnits] = useState(1);

  // Record issue state
  const [issHospital, setIssHospital] = useState('');
  const [issBloodType, setIssBloodType] = useState<BloodType>('O+');
  const [issComponent, setIssComponent] = useState<BloodComponent>('Red Blood Cells (PRBC)');
  const [issUnits, setIssUnits] = useState(1);
  const [issNotes, setIssNotes] = useState('');

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await fetchBloodBankDashboardApi(session.token);
      setData(payload);
    } catch (err: any) {
      setError(err.message || 'Failed to load Blood Bank dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [session.token]);

  const navItems: Array<{ key: BloodBankNavKey; label: string; icon: React.ReactNode }> = [
    { key: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { key: 'inventory', label: 'Blood Inventory', icon: <Droplet className="w-4 h-4" /> },
    { key: 'components', label: 'Blood Components', icon: <FlaskConical className="w-4 h-4" /> },
    { key: 'hospital_requests', label: 'Hospital Requests', icon: <ClipboardList className="w-4 h-4" /> },
    { key: 'donor_coordination', label: 'Donor Coordination', icon: <Users className="w-4 h-4" /> },
    { key: 'appointments', label: 'Donation Appointments', icon: <Calendar className="w-4 h-4" /> },
    { key: 'collections', label: 'Collection Records', icon: <Plus className="w-4 h-4" /> },
    { key: 'testing', label: 'Testing & Processing', icon: <Activity className="w-4 h-4" /> },
    { key: 'expiry', label: 'Expiry Monitoring', icon: <AlertTriangle className="w-4 h-4" /> },
    { key: 'issues', label: 'Issue / Supply History', icon: <Truck className="w-4 h-4" /> },
    { key: 'camps', label: 'Blood Camps & Events', icon: <Calendar className="w-4 h-4" /> },
    { key: 'analytics', label: 'Reports & Analytics', icon: <FileText className="w-4 h-4" /> },
    { key: 'profile', label: 'Institutional Profile', icon: <Building2 className="w-4 h-4" /> },
    { key: 'verification', label: 'Verification Status', icon: <ShieldCheck className="w-4 h-4" /> },
    { key: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  ];

  if (loading && !data) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-12 text-center text-xs text-slate-500">
        Loading Blood Bank Portal...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-12 text-center space-y-3">
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
          {error || 'Blood Bank data unavailable.'}
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const { bloodBank, inventory, collections, issues } = data;
  const totalUnits = inventory.reduce((sum, i) => sum + i.unitsAvailable, 0);
  const totalReserved = inventory.reduce((sum, i) => sum + i.unitsReserved, 0);

  return (
    <div className="gb-portal gb-bloodbank-portal max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sidebar */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="gb-portal-identity bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-red-600">Blood Bank Portal</span>
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                {bloodBank.status}
              </span>
            </div>
            <h2 className="text-sm font-extrabold text-slate-900">{bloodBank.officialName}</h2>
            <p className="text-[11px] text-slate-500">
              {bloodBank.city}, {bloodBank.state} • Licence: {bloodBank.licenseNumber}
            </p>
          </div>

          <nav className="gb-workspace-nav bg-white rounded-2xl border border-slate-200 p-2 shadow-xs space-y-1">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setNav(item.key)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  nav === item.key ? 'bg-red-600 text-white' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Logout</span>
            </button>
          </nav>
        </aside>

        {/* Main Content */}
        <main className="lg:col-span-9 space-y-6">
          {nav === 'overview' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h1 className="text-xl font-extrabold text-slate-900">Blood Bank Operations Overview</h1>
                  <p className="text-xs text-slate-500">
                    Pathway: Donor → Authorised Blood Centre → Testing &amp; Processing → Blood Components → Hospital
                  </p>
                </div>
                <button
                  type="button"
                  onClick={loadDashboard}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                  <div className="text-[11px] font-bold text-slate-500">Available Units</div>
                  <div className="text-2xl font-extrabold text-slate-900 mt-1">{totalUnits}</div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                  <div className="text-[11px] font-bold text-slate-500">Reserved Units</div>
                  <div className="text-2xl font-extrabold text-amber-600 mt-1">{totalReserved}</div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                  <div className="text-[11px] font-bold text-slate-500">Collections Recorded</div>
                  <div className="text-2xl font-extrabold text-slate-900 mt-1">{collections.length}</div>
                </div>
                <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
                  <div className="text-[11px] font-bold text-slate-500">Hospital Issues</div>
                  <div className="text-2xl font-extrabold text-emerald-700 mt-1">{issues.length}</div>
                </div>
              </div>
            </div>
          )}

          {(nav === 'inventory' || nav === 'components' || nav === 'expiry') && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-5">
              <h2 className="text-base font-extrabold text-slate-900">
                {nav === 'expiry'
                  ? 'Expiry Monitoring'
                  : nav === 'components'
                  ? 'Blood Components Management'
                  : 'Blood Inventory'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <select
                  value={invBloodType}
                  onChange={(e) => setInvBloodType(e.target.value as BloodType)}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  {BLOOD_TYPES.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <select
                  value={invComponent}
                  onChange={(e) => setInvComponent(e.target.value as BloodComponent)}
                  className="sm:col-span-2 px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  {COMPONENTS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={invUnits}
                  onChange={(e) => setInvUnits(Number(e.target.value))}
                  placeholder="Units"
                  className="px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                />
                <input
                  type="text"
                  value={invBatch}
                  onChange={(e) => setInvBatch(e.target.value)}
                  placeholder="Batch #"
                  className="px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                />
                <input
                  type="date"
                  value={invExpiry}
                  onChange={(e) => setInvExpiry(e.target.value)}
                  className="px-2.5 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!invBatch || !invExpiry) return;
                    await addBloodInventoryApi(session.token, {
                      bloodType: invBloodType,
                      component: invComponent,
                      unitsAvailable: invUnits,
                      batchNumber: invBatch,
                      expiryDate: invExpiry,
                      storageUnit: invStorage,
                    });
                    setInvBatch('');
                    await loadDashboard();
                  }}
                  className="sm:col-span-6 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                >
                  Add Inventory Batch
                </button>
              </div>

              <div className="space-y-2.5">
                {inventory.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {item.bloodType} • {item.component}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Batch {item.batchNumber} • {item.storageUnit} • Expires: {item.expiryDate}
                      </div>
                    </div>
                    <div className="text-xs font-mono font-bold text-slate-900">
                      {item.unitsAvailable} avail / {item.unitsReserved} reserved
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(nav === 'collections' || nav === 'testing') && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
              <h2 className="text-base font-extrabold text-slate-900">
                {nav === 'testing' ? 'Testing & Processing' : 'Collection Records'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <input
                  type="text"
                  value={colAlias}
                  onChange={(e) => setColAlias(e.target.value)}
                  placeholder="Donor Alias / ID"
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                />
                <select
                  value={colBloodType}
                  onChange={(e) => setColBloodType(e.target.value as BloodType)}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  {BLOOD_TYPES.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <select
                  value={colComponent}
                  onChange={(e) => setColComponent(e.target.value as BloodComponent)}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  {COMPONENTS.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    if (!colAlias.trim()) return;
                    await recordBloodCollectionApi(session.token, {
                      donorAlias: colAlias,
                      bloodType: colBloodType,
                      component: colComponent,
                      units: colUnits,
                    });
                    setColAlias('');
                    await loadDashboard();
                  }}
                  className="py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                >
                  Record Collection
                </button>
              </div>
              <div className="space-y-2">
                {collections.map((c) => (
                  <div key={c.id} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {c.donorAlias} • {c.bloodType} ({c.component})
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {c.collectionDate} • Collected by {c.collectedBy}
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-bold">
                      {c.testingStatus}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {nav === 'issues' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
              <h2 className="text-base font-extrabold text-slate-900">Issue / Supply History</h2>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-4 rounded-xl bg-slate-50 border border-slate-200">
                <input
                  type="text"
                  value={issHospital}
                  onChange={(e) => setIssHospital(e.target.value)}
                  placeholder="Hospital Name"
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                />
                <select
                  value={issBloodType}
                  onChange={(e) => setIssBloodType(e.target.value as BloodType)}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                >
                  {BLOOD_TYPES.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={issUnits}
                  onChange={(e) => setIssUnits(Number(e.target.value))}
                  placeholder="Units"
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs bg-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (!issHospital.trim()) return;
                    await recordBloodIssueApi(session.token, {
                      hospitalName: issHospital,
                      bloodType: issBloodType,
                      component: issComponent,
                      unitsIssued: issUnits,
                      notes: issNotes || undefined,
                    });
                    setIssHospital('');
                    setIssNotes('');
                    await loadDashboard();
                  }}
                  className="py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
                >
                  Issue Units
                </button>
              </div>
              <div className="space-y-2">
                {issues.map((iss) => (
                  <div key={iss.id} className="p-3.5 rounded-xl border border-slate-200 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-slate-900">
                        {iss.hospitalName} • {iss.bloodType} ({iss.unitsIssued} unit(s))
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {iss.component} • Issued by {iss.issuedBy}
                      </div>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                      Issued
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(nav === 'hospital_requests' ||
            nav === 'donor_coordination' ||
            nav === 'appointments' ||
            nav === 'camps' ||
            nav === 'analytics' ||
            nav === 'profile' ||
            nav === 'verification' ||
            nav === 'settings') && (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3">
              <h2 className="text-base font-extrabold text-slate-900 capitalize">{nav.replace('_', ' ')}</h2>
              <p className="text-xs text-slate-600">
                Institution: <strong>{bloodBank.officialName}</strong> ({bloodBank.institutionType}) • Status:{' '}
                <strong>{bloodBank.status}</strong> • Licence: <strong>{bloodBank.licenseNumber}</strong>
              </p>
              <p className="text-xs text-slate-500">
                Representative: {bloodBank.representativeName} ({bloodBank.representativeRole}) • {bloodBank.officialPhone}
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
