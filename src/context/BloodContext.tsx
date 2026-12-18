import React, { createContext, useContext, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Donor,
  BloodType,
  EmergencyRequest,
  NotificationAlert,
  DataSourceMode,
  PlatformStatsSummary,
  COMPATIBLE_DONORS_FOR_RECIPIENT,
  checkDonorEligibility,
  getDonorBadge,
  DonorResponse,
} from '../types/blood';
import { INITIAL_DONORS, INITIAL_REQUESTS } from '../data/seedData';
import { calculateDistanceKm } from '../utils/geo';
import { audioFeedback } from '../utils/sound';
import { AppLanguage } from '../utils/i18n';
import { fetchPlatformStatsSummary } from '../services/directoryApi';

export interface HubCenter {
  name: string;
  latitude: number;
  longitude: number;
}

const DEFAULT_BENGALURU_HUB: HubCenter = {
  name: 'Bengaluru Central Dispatch Hub',
  latitude: 12.9716,
  longitude: 77.5946,
};

interface MatchedDonorResult {
  donor: Donor;
  distanceKm: number;
  isExactMatch: boolean;
  isEligible: boolean;
  eligibilityReason: string;
  daysRemaining: number;
  travelTimeMinutes: number;
}

interface BloodContextType {
  donors: Donor[];
  requests: EmergencyRequest[];
  notifications: NotificationAlert[];
  activeRequestCount: number;
  eligibleDonorsCount: number;
  selectedRequestId: string | null;
  setSelectedRequestId: (id: string | null) => void;
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  lowBandwidth: boolean;
  setLowBandwidth: (val: boolean) => void;
  registerDonor: (donorData: Omit<Donor, 'id' | 'registeredAt' | 'badgeLevel' | 'streakCount' | 'impactLogs'>) => Donor;
  submitDonorRegistration: (
    donorData: Omit<Donor, 'id' | 'registeredAt' | 'badgeLevel' | 'streakCount' | 'impactLogs'>
  ) => Promise<{ donor?: Donor; error?: string }>;
  updateDonor: (id: string, updates: Partial<Donor>) => void;
  deleteDonor: (id: string) => void;
  toggleDonorAvailability: (id: string) => void;
  createEmergencyRequest: (
    reqData: Omit<
      EmergencyRequest,
      'id' | 'requestCode' | 'createdAt' | 'unitsFulfilled' | 'status' | 'notifiedCount' | 'responses' | 'broadcastHistory'
    >
  ) => EmergencyRequest;
  upsertRequest: (req: EmergencyRequest) => void;
  refreshRequests: () => Promise<void>;
  syncAuthSession: (token: string | null, role?: string | null) => void;
  authRole: string | null;
  verifyEmergencyRequest: (
    requestId: string,
    requisitionRef: string,
    verifiedBy: string
  ) => Promise<{ ok: boolean; error?: string }>;
  flagEmergencyRequest: (requestId: string, reason: string, flagged?: boolean) => Promise<boolean>;
  requestDonorContact: (
    donorId: string,
    payload: {
      requesterName: string;
      requesterOrg?: string;
      requesterPhone: string;
      bloodTypeNeeded: BloodType;
      hospitalName: string;
      city: string;
      message?: string;
    }
  ) => Promise<{ ok: boolean; notice?: string; error?: string }>;
  dispatchEmergencyBroadcast: (
    requestId: string,
    radiusKm: number,
    channels: ('SMS' | 'Push Notification' | 'Automated Call')[]
  ) => { matchedCount: number; notifiedDonors: Donor[]; blockedReason?: string };
  recordDonorResponse: (
    requestId: string,
    donorId: string,
    status: 'accepted' | 'en-route' | 'arrived' | 'donated',
    etaMinutes?: number,
    note?: string,
    donorRecord?: Donor
  ) => void;
  fulfillRequest: (requestId: string) => void;
  dismissNotification: (id: string) => void;
  markAllNotificationsRead: () => void;
  getMatchedDonorsForRequest: (request: EmergencyRequest, radiusKm?: number) => MatchedDonorResult[];
  resetToDefaultData: () => void;
  hubCenter: HubCenter;
  isSyncingData: boolean;
  syncError: string | null;
  lastSyncedCity: string | null;
  clearSyncError: () => void;
  syncLiveRegionalData: (city: string) => Promise<boolean>;
  dataMode: DataSourceMode;
  setDataMode: (mode: DataSourceMode) => void;
  liveApiAvailable: boolean;
  liveUnavailableReason: string | null;
  demoCityFilter: string;
  setDemoCityFilter: (city: string) => void;
  demoBloodGroupFilter: string;
  setDemoBloodGroupFilter: (bloodGroup: string) => void;
  loadDemoRegionalData: (city?: string, bloodGroup?: string) => Promise<boolean>;
  statsSummary: PlatformStatsSummary | null;
  refreshStatsSummary: () => Promise<PlatformStatsSummary | null>;
}

const BloodContext = createContext<BloodContextType | undefined>(undefined);

const STORAGE_KEYS = {
  DONORS: 'givebeat_donors_v3',
  REQUESTS: 'givebeat_requests_v4',
  LEGACY_REQUESTS: 'givebeat_requests_v3',
  NOTIFICATIONS: 'givebeat_notifications_v3',
  LANGUAGE: 'givebeat_lang_v2',
  LOW_BANDWIDTH: 'givebeat_lite_v2',
  HUB_CENTER: 'givebeat_hub_v3',
  DATA_MODE: 'givebeat_data_mode_v3',
};

export const BloodProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dataMode, setDataModeState] = useState<DataSourceMode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.DATA_MODE);
      if (saved === 'demo' || saved === 'live') return saved;
    } catch {
      // fallback
    }
    return 'demo';
  });

  const [liveApiAvailable, setLiveApiAvailable] = useState<boolean>(false);
  const [liveUnavailableReason, setLiveUnavailableReason] = useState<string | null>(
    'GEMINI_API_KEY is not configured on the server. Live API mode is disabled.'
  );
  const [demoCityFilter, setDemoCityFilter] = useState<string>('Bengaluru');
  const [demoBloodGroupFilter, setDemoBloodGroupFilter] = useState<string>('all');

  const [language, setLanguage] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.LANGUAGE) as AppLanguage | null;
      if (saved && ['en', 'hi', 'ta', 'te', 'kn', 'ml', 'mr'].includes(saved)) return saved;
    } catch {
      // fallback
    }
    return 'en';
  });

  const [lowBandwidth, setLowBandwidth] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_KEYS.LOW_BANDWIDTH) === 'true';
    } catch {
      return false;
    }
  });

  const [donors, setDonors] = useState<Donor[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.DONORS);
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return INITIAL_DONORS;
  });

  const [requests, setRequests] = useState<EmergencyRequest[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.REQUESTS);
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return INITIAL_REQUESTS;
  });

  const [notifications, setNotifications] = useState<NotificationAlert[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.NOTIFICATIONS);
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return [
      {
        id: 'notif-1',
        requestId: 'req-1',
        requestCode: 'SOS-BLR1',
        patientName: 'Emergency Trauma Case #B1',
        hospitalName: 'Civic Victoria Trauma Center, Bengaluru',
        bloodType: 'O-',
        urgency: 'Critical',
        timestamp: new Date().toISOString(),
        unitsNeeded: 3,
        read: false,
        dataSource: 'demo',
      },
    ];
  });

  const [statsSummary, setStatsSummary] = useState<PlatformStatsSummary | null>(null);
  const refreshStatsSummary = useCallback(async (): Promise<PlatformStatsSummary | null> => {
    try {
      const next = await fetchPlatformStatsSummary();
      setStatsSummary(next);
      return next;
    } catch {
      return null;
    }
  }, []);

  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [hubCenter, setHubCenter] = useState<HubCenter>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.HUB_CENTER);
      if (saved) return JSON.parse(saved);
    } catch {
      // fallback
    }
    return DEFAULT_BENGALURU_HUB;
  });
  const [isSyncingData, setIsSyncingData] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lastSyncedCity, setLastSyncedCity] = useState<string | null>('Bengaluru');
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authRole, setAuthRole] = useState<string | null>(null);
  const authTokenRef = useRef<string | null>(null);
  const authRoleRef = useRef<string | null>(null);

  const syncAuthSession = useCallback((token: string | null, role?: string | null) => {
    if (authTokenRef.current !== token) {
      authTokenRef.current = token;
      if (
        authRoleRef.current === 'HOSPITAL' ||
        authRoleRef.current === 'TRUST_REVIEWER' ||
        role === 'HOSPITAL' ||
        role === 'TRUST_REVIEWER'
      ) {
        setRequests([]);
        setSelectedRequestId(null);
        try {
          localStorage.removeItem(STORAGE_KEYS.REQUESTS);
        } catch {
          // ignore
        }
      }
    }
    authRoleRef.current = role || null;
    setAuthToken(token);
    setAuthRole(role || null);
  }, []);

  const upsertRequest = useCallback((req: EmergencyRequest) => {
    setRequests((prev) => {
      const exists = prev.some((r) => r.id === req.id);
      if (exists) {
        return prev.map((r) => (r.id === req.id ? { ...r, ...req } : r));
      }
      return [req, ...prev];
    });
    setSelectedRequestId(req.id);
  }, []);

  const refreshRequests = useCallback(async () => {
    try {
      const requestToken = authToken;
      const headers: Record<string, string> = {};
      if (requestToken) headers.Authorization = `Bearer ${requestToken}`;
      const res = await fetch('/api/requests', { headers });
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !Array.isArray(data.requests)) return;
      if (authTokenRef.current !== requestToken) return;
      if (authRole === 'HOSPITAL') {
        setRequests(data.requests as EmergencyRequest[]);
        return;
      }
      setRequests((prev) => {
        const map = new Map<string, EmergencyRequest>();
        for (const r of prev) map.set(r.id, r);
        for (const r of data.requests as EmergencyRequest[]) {
          map.set(r.id, { ...(map.get(r.id) || {}), ...r });
        }
        return Array.from(map.values());
      });
    } catch {
      // ignore network error during request refresh
    }
  }, [authRole, authToken]);

  // Check server health & whether live Gemini API mode is enabled
  useEffect(() => {
    let cancelled = false;
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const available = Boolean(data?.liveModeAvailable ?? data?.geminiConfigured);
        setLiveApiAvailable(available);
        setLiveUnavailableReason(
          available
            ? null
            : data?.liveUnavailableReason ||
                'GEMINI_API_KEY is not configured on the server. Live API mode is disabled.'
        );
      })
      .catch(() => {
        if (cancelled) return;
        setLiveApiAvailable(false);
        setLiveUnavailableReason(
          'Unable to verify server live API credentials. Live API mode is disabled.'
        );
      });

    // Hydrate any backend-persisted donors (exact street addresses stripped server-side)
    fetch('/api/donors')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data || !Array.isArray(data.donors) || data.donors.length === 0) return;
        setDonors((prev) => {
          const existingIds = new Set(prev.map((d) => d.id));
          const fresh = (data.donors as Donor[]).filter((d) => !existingIds.has(d.id));
          return fresh.length > 0 ? [...fresh, ...prev] : prev;
        });
      })
      .catch(() => {
        // Ignore network error during initial donor hydration
      });

    refreshRequests();
    refreshStatsSummary();

    return () => {
      cancelled = true;
    };
  }, [refreshStatsSummary, refreshRequests]);

  const setDataMode = useCallback((mode: DataSourceMode) => {
    setDataModeState(mode);
    setSyncError(null);
    try {
      localStorage.setItem(STORAGE_KEYS.DATA_MODE, mode);
    } catch {
      // ignore
    }
  }, []);

  // Sync state to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.DONORS, JSON.stringify(donors));
    } catch {
      // ignore
    }
  }, [donors]);

  useEffect(() => {
    try {
      localStorage.removeItem(STORAGE_KEYS.LEGACY_REQUESTS);
      if (authRole === 'HOSPITAL' || authRole === 'TRUST_REVIEWER') {
        localStorage.removeItem(STORAGE_KEYS.REQUESTS);
        return;
      }
      localStorage.setItem(STORAGE_KEYS.REQUESTS, JSON.stringify(requests));
    } catch {
      // ignore
    }
  }, [requests, authRole]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(notifications));
    } catch {
      // ignore
    }
  }, [notifications]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LANGUAGE, language);
    } catch {
      // ignore
    }
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.LOW_BANDWIDTH, String(lowBandwidth));
    } catch {
      // ignore
    }
  }, [lowBandwidth]);

  // Derived metrics (strictly scoped to current dataMode)
  const activeRequestCount = useMemo(() => {
    return requests.filter(
      (r) =>
        (dataMode === 'live' ? r.dataSource === 'live' : r.dataSource !== 'live') &&
        (r.status === 'active' || r.status === 'in-progress')
    ).length;
  }, [requests, dataMode]);

  const eligibleDonorsCount = useMemo(() => {
    return donors.filter((d) => {
      const modeOk = dataMode === 'live' ? d.dataSource === 'live' : d.dataSource !== 'live';
      if (!modeOk) return false;
      const { isEligible } = checkDonorEligibility(d);
      return isEligible && d.isAvailable;
    }).length;
  }, [donors, dataMode]);

  // Register a new donor (local helper)
  const registerDonor = useCallback(
    (donorData: Omit<Donor, 'id' | 'registeredAt' | 'badgeLevel' | 'streakCount' | 'impactLogs'>): Donor => {
      const count = donorData.totalDonations || 0;
      const isDemo = dataMode === 'demo';
      const newDonor: Donor = {
        ...donorData,
        address: 'Locality only (Exact street address kept private)',
        id: `donor-${Date.now()}`,
        registeredAt: new Date().toISOString(),
        badgeLevel: getDonorBadge(count),
        streakCount: count > 0 ? 1 : 0,
        impactLogs: [],
        dataSource: dataMode,
        demoLabel: isDemo ? 'Regional Network Directory' : undefined,
        isContactHidden: isDemo,
      };
      setDonors((prev) => [newDonor, ...prev]);
      audioFeedback.playSuccessChime();
      return newDonor;
    },
    [dataMode]
  );

  // Register a new donor with server-side location & PIN validation and backend persistence
  const submitDonorRegistration = useCallback(
    async (
      donorData: Omit<Donor, 'id' | 'registeredAt' | 'badgeLevel' | 'streakCount' | 'impactLogs'>
    ): Promise<{ donor?: Donor; error?: string }> => {
      try {
        const res = await fetch('/api/donors', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...donorData,
            dataSource: dataMode,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data?.donor) {
          return { error: data?.error || 'Failed to register donor. Please check location and details.' };
        }
        const savedDonor = data.donor as Donor;
        setDonors((prev) => [savedDonor, ...prev.filter((d) => d.id !== savedDonor.id)]);
        refreshStatsSummary();
        audioFeedback.playSuccessChime();
        return { donor: savedDonor };
      } catch (err) {
        return {
          error: err instanceof Error ? err.message : 'Network error registering donor.',
        };
      }
    },
    [dataMode]
  );

  // Update donor
  const updateDonor = useCallback((id: string, updates: Partial<Donor>) => {
    setDonors((prev) =>
      prev.map((donor) => {
        if (donor.id === id) {
          const updated = { ...donor, ...updates };
          if (updates.totalDonations !== undefined) {
            updated.badgeLevel = getDonorBadge(updates.totalDonations);
          }
          return updated;
        }
        return donor;
      })
    );
  }, []);

  // Delete donor
  const deleteDonor = useCallback((id: string) => {
    setDonors((prev) => prev.filter((d) => d.id !== id));
  }, []);

  // Toggle availability
  const toggleDonorAvailability = useCallback((id: string) => {
    setDonors((prev) =>
      prev.map((d) => (d.id === id ? { ...d, isAvailable: !d.isAvailable } : d))
    );
    fetch(`/api/donors/${encodeURIComponent(id)}/availability`, { method: 'PATCH' }).catch(() => {
      // Seeded demo donors live in memory/localStorage only
    });
  }, []);

  // Create an Emergency Request
  const createEmergencyRequest = useCallback(
    (
      reqData: Omit<
        EmergencyRequest,
        'id' | 'requestCode' | 'createdAt' | 'unitsFulfilled' | 'status' | 'notifiedCount' | 'responses' | 'broadcastHistory'
      >
    ): EmergencyRequest => {
      const randomCode = Math.floor(1000 + Math.random() * 9000);
      const isDemo = dataMode === 'demo';
      const newReq: EmergencyRequest = {
        ...reqData,
        id: `req-${Date.now()}`,
        requestCode: `SOS-${randomCode}`,
        createdAt: new Date().toISOString(),
        unitsFulfilled: 0,
        status: 'active',
        notifiedCount: 0,
        responses: [],
        broadcastHistory: [],
        dataSource: dataMode,
        demoLabel: isDemo ? 'Regional Network Directory' : undefined,
      };

      setRequests((prev) => [newReq, ...prev]);
      setSelectedRequestId(newReq.id);
      audioFeedback.playEmergencyTone();

      // Add emergency notification only if verified
      if (newReq.verificationStatus === 'verified') {
        const alert: NotificationAlert = {
          id: `notif-${Date.now()}`,
          requestId: newReq.id,
          requestCode: newReq.requestCode,
          patientName: newReq.patientName,
          hospitalName: newReq.hospitalName,
          bloodType: newReq.bloodTypeNeeded,
          urgency: newReq.urgency,
          timestamp: new Date().toISOString(),
          unitsNeeded: newReq.unitsNeeded,
          read: false,
          dataSource: dataMode,
        };
        setNotifications((prev) => [alert, ...prev]);
      }

      // Persist to backend store when authenticated
      if (authToken) {
        fetch('/api/requests', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            ...reqData,
            dataSource: dataMode,
          }),
        })
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (data?.request) {
              const persisted = data.request as EmergencyRequest;
              setRequests((prev) =>
                prev.map((r) => (r.id === newReq.id ? { ...persisted, dataSource: dataMode } : r))
              );
            }
          })
          .catch(() => undefined);
      }

      return newReq;
    },
    [dataMode, authToken]
  );

  // Verify a pending request via server-enforced endpoint (never optimistic bypass)
  const verifyEmergencyRequest = useCallback(
    async (
      requestId: string,
      requisitionRef: string,
      verifiedBy: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (!authToken) {
        return {
          ok: false,
          error: 'Authentication required. Sign in as an authorized hospital or administrator to verify requests.',
        };
      }
      const refVal = requisitionRef.trim();
      const verifierVal = verifiedBy.trim() || 'Hospital Blood Bank Coordinator';
      try {
        const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}/verify`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({
            requisitionRef: refVal || undefined,
            verifiedBy: verifierVal,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return {
            ok: false,
            error: data?.error || 'Verification rejected by server permissions.',
          };
        }
        if (data?.request) {
          const updated = data.request as EmergencyRequest;
          setRequests((prev) => prev.map((r) => (r.id === requestId ? { ...r, ...updated } : r)));
        }
        audioFeedback.playSuccessChime();
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Network error verifying request.',
        };
      }
    },
    [authToken]
  );

  // Flag suspicious emergency request for coordinator audit
  const flagEmergencyRequest = useCallback(
    async (requestId: string, reason: string, flagged = true): Promise<boolean> => {
      if (!authToken) return false;
      const cleanReason = reason.trim() || 'Flagged for coordinator verification check.';
      try {
        const res = await fetch(`/api/requests/${encodeURIComponent(requestId)}/flag`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${authToken}`,
          },
          body: JSON.stringify({ flagged, reason: cleanReason }),
        });
        if (!res.ok) return false;
        const data = await res.json().catch(() => ({}));
        if (data?.request) {
          setRequests((prev) =>
            prev.map((req) => (req.id === requestId ? { ...req, ...data.request } : req))
          );
        }
        return true;
      } catch {
        return false;
      }
    },
    [authToken]
  );

  // Controlled callback request without exposing raw donor phone publicly
  const requestDonorContact = useCallback(
    async (
      donorId: string,
      payload: {
        requesterName: string;
        requesterOrg?: string;
        requesterPhone: string;
        bloodTypeNeeded: BloodType;
        hospitalName: string;
        city: string;
        message?: string;
      }
    ): Promise<{ ok: boolean; notice?: string; error?: string }> => {
      try {
        const res = await fetch(`/api/donors/${encodeURIComponent(donorId)}/contact-request`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data?.error || 'Could not submit callback request.' };
        }
        return {
          ok: true,
          notice:
            data?.notice ||
            'Callback request logged via Give Beat coordinator relay. Donor contact remains private.',
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Network error sending callback request.',
        };
      }
    },
    []
  );

  // Get matching donors by blood group compatibility AND location radius (never mixes demo and live records)
  const getMatchedDonorsForRequest = useCallback(
    (request: EmergencyRequest, radiusKm = 25): MatchedDonorResult[] => {
      const compatibleGroups = COMPATIBLE_DONORS_FOR_RECIPIENT[request.bloodTypeNeeded] || [];
      const reqIsLive = request.dataSource === 'live';

      return donors
        .filter((d) => (reqIsLive ? d.dataSource === 'live' : d.dataSource !== 'live'))
        .map((donor) => {
          const isCompatible = compatibleGroups.includes(donor.bloodType);
          const isExactMatch = donor.bloodType === request.bloodTypeNeeded;

          const distanceKm = calculateDistanceKm(
            request.latitude,
            request.longitude,
            donor.latitude,
            donor.longitude
          );

          const eligibility = checkDonorEligibility(donor);
          const plateletOk =
            request.componentNeeded !== 'Platelets (Fresh Donor)' || donor.eligibleForPlatelets !== false;
          const travelTimeMinutes = Math.round((distanceKm / 30) * 60) + 5;

          return {
            donor,
            distanceKm,
            isExactMatch,
            isEligible: eligibility.isEligible && donor.isAvailable && isCompatible && plateletOk,
            eligibilityReason: !plateletOk
              ? 'Not opted in for platelet apheresis donation.'
              : eligibility.reason,
            daysRemaining: eligibility.daysRemaining,
            travelTimeMinutes: Math.max(5, travelTimeMinutes),
          };
        })
        .filter((res) => {
          const isCompatible = compatibleGroups.includes(res.donor.bloodType);
          return isCompatible && res.distanceKm <= radiusKm;
        })
        .sort((a, b) => {
          const distDiff = a.distanceKm - b.distanceKm;
          if (Math.abs(distDiff) > 0.05) return distDiff;
          if (a.isEligible && !b.isEligible) return -1;
          if (!a.isEligible && b.isEligible) return 1;
          if (a.isExactMatch && !b.isExactMatch) return -1;
          if (!a.isExactMatch && b.isExactMatch) return 1;
          return distDiff;
        });
    },
    [donors]
  );

  // Dispatch Emergency Alert to all matching donors (requires verified status)
  const dispatchEmergencyBroadcast = useCallback(
    (
      requestId: string,
      radiusKm: number,
      channels: ('SMS' | 'Push Notification' | 'Automated Call')[]
    ) => {
      const targetRequest = requests.find((r) => r.id === requestId);
      if (!targetRequest) return { matchedCount: 0, notifiedDonors: [] };

      if (targetRequest.verificationStatus !== 'verified') {
        return {
          matchedCount: 0,
          notifiedDonors: [],
          blockedReason: 'Request must pass hospital or authenticity verification before notifying donors.',
        };
      }
      if (
        targetRequest.flaggedSuspicious ||
        ['Rejected', 'Cancelled', 'Expired', 'Needs Correction'].includes(
          targetRequest.lifecycleStatus || ''
        )
      ) {
        return {
          matchedCount: 0,
          notifiedDonors: [],
          blockedReason: 'This request is suspended, expired, or cancelled and cannot dispatch donor alerts.',
        };
      }

      const matchedResults = getMatchedDonorsForRequest(targetRequest, radiusKm);
      const eligibleToNotify = matchedResults.filter((m) => m.isEligible).map((m) => m.donor);

      const broadcastEntry = {
        timestamp: new Date().toISOString(),
        radiusKm,
        matchedDonorsCount: eligibleToNotify.length,
        channels,
      };

      let simulatedResponses: DonorResponse[] = [];
      if (eligibleToNotify.length > 0) {
        const primaryDonor = eligibleToNotify[0];
        const distance = calculateDistanceKm(
          targetRequest.latitude,
          targetRequest.longitude,
          primaryDonor.latitude,
          primaryDonor.longitude
        );
        const eta = Math.round((distance / 30) * 60) + 8;

        simulatedResponses.push({
          donorId: primaryDonor.id,
          donorName: primaryDonor.name,
          donorPhone: primaryDonor.phone,
          donorBloodType: primaryDonor.bloodType,
          status: 'accepted',
          etaMinutes: eta,
          timestamp: new Date().toISOString(),
          note: `Received GiveBeat SOS alert. Confirmed ready for ${targetRequest.componentNeeded} at ${targetRequest.hospitalName}.`,
        });
      }

      setRequests((prev) =>
        prev.map((req) => {
          if (req.id === requestId) {
            const existingDonorIds = new Set(req.responses.map((r) => r.donorId));
            const newFiltered = simulatedResponses.filter((r) => !existingDonorIds.has(r.donorId));

            return {
              ...req,
              notifiedCount: req.notifiedCount + eligibleToNotify.length,
              status:
                req.status === 'active' && req.responses.length + newFiltered.length > 0
                  ? 'in-progress'
                  : req.status,
              broadcastHistory: [broadcastEntry, ...req.broadcastHistory],
              responses: [...req.responses, ...newFiltered],
            };
          }
          return req;
        })
      );

      audioFeedback.playEmergencyTone();
      return { matchedCount: eligibleToNotify.length, notifiedDonors: eligibleToNotify };
    },
    [requests, getMatchedDonorsForRequest]
  );

  // Record donor response and generate Impact Feedback + Streak when donated
  const recordDonorResponse = useCallback(
    (
      requestId: string,
      donorId: string,
      status: 'accepted' | 'en-route' | 'arrived' | 'donated',
      etaMinutes?: number,
      note?: string,
      donorRecord?: Donor
    ) => {
      const targetReq = requests.find((r) => r.id === requestId);

      setRequests((prev) =>
        prev.map((req) => {
          if (req.id === requestId) {
            const donorObj = donorRecord || donors.find((d) => d.id === donorId);
            const existingIdx = req.responses.findIndex((r) => r.donorId === donorId);

            const updatedResponses = [...req.responses];
            if (existingIdx >= 0) {
              updatedResponses[existingIdx] = {
                ...updatedResponses[existingIdx],
                status,
                etaMinutes: etaMinutes ?? updatedResponses[existingIdx].etaMinutes,
                note: note ?? updatedResponses[existingIdx].note,
                timestamp: new Date().toISOString(),
              };
            } else if (donorObj) {
              updatedResponses.push({
                donorId: donorObj.id,
                donorName: donorObj.name,
                donorPhone: donorObj.phone,
                donorBloodType: donorObj.bloodType,
                status,
                etaMinutes,
                timestamp: new Date().toISOString(),
                note,
              });
            }

            let newFulfilled = req.unitsFulfilled;
            if (
              status === 'donated' &&
              (existingIdx < 0 || req.responses[existingIdx].status !== 'donated')
            ) {
              newFulfilled = Math.min(req.unitsNeeded, req.unitsFulfilled + 1);
            }

            const isFullyFulfilled = newFulfilled >= req.unitsNeeded;

            return {
              ...req,
              unitsFulfilled: newFulfilled,
              status: isFullyFulfilled ? 'fulfilled' : 'in-progress',
              responses: updatedResponses,
            };
          }
          return req;
        })
      );

      if (status === 'donated') {
        const todayStr = new Date().toISOString().split('T')[0];
        setDonors((prev) =>
          prev.map((d) => {
            if (d.id === donorId) {
              const count = d.totalDonations + 1;
              const newImpact = targetReq
                ? [
                    {
                      id: `imp-${Date.now()}`,
                      date: todayStr,
                      patientAlias: targetReq.patientName,
                      hospitalName: targetReq.hospitalName,
                      component: targetReq.componentNeeded,
                      message: `Your ${targetReq.componentNeeded} donation helped ${targetReq.patientName} at ${targetReq.hospitalName}.`,
                    },
                    ...d.impactLogs,
                  ]
                : d.impactLogs;

              return {
                ...d,
                totalDonations: count,
                streakCount: d.streakCount + 1,
                badgeLevel: getDonorBadge(count),
                lastDonationDate: todayStr,
                isAvailable: false,
                impactLogs: newImpact,
              };
            }
            return d;
          })
        );
        audioFeedback.playSuccessChime();
      }
    },
    [donors, requests]
  );

  // Mark request fulfilled
  const fulfillRequest = useCallback((requestId: string) => {
    setRequests((prev) =>
      prev.map((req) =>
        req.id === requestId
          ? { ...req, status: 'fulfilled', unitsFulfilled: req.unitsNeeded }
          : req
      )
    );
    audioFeedback.playSuccessChime();
  }, []);

  // Notifications
  const dismissNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  }, []);

  // Reset data to defaults (Demo Bengaluru baseline)
  const resetToDefaultData = useCallback(() => {
    setDataMode('demo');
    setDemoCityFilter('Bengaluru');
    setDemoBloodGroupFilter('all');
    setDonors(INITIAL_DONORS);
    setRequests(INITIAL_REQUESTS);
    setNotifications([]);
    setSelectedRequestId(null);
    setLastSyncedCity('Bengaluru');
    setSyncError(null);
    setHubCenter(DEFAULT_BENGALURU_HUB);
    localStorage.removeItem(STORAGE_KEYS.DONORS);
    localStorage.removeItem(STORAGE_KEYS.REQUESTS);
    localStorage.removeItem(STORAGE_KEYS.NOTIFICATIONS);
    localStorage.removeItem(STORAGE_KEYS.HUB_CENTER);
  }, [setDataMode]);

  const clearSyncError = useCallback(() => {
    setSyncError(null);
  }, []);

  // Load clearly labeled fictional regional demo dataset (never requires Gemini API key)
  const loadDemoRegionalData = useCallback(
    async (cityParam?: string, bloodGroupParam?: string): Promise<boolean> => {
      const targetCity = (cityParam ?? demoCityFilter).trim() || 'Bengaluru';
      const targetBloodGroup = (bloodGroupParam ?? demoBloodGroupFilter).trim() || 'all';

      setIsSyncingData(true);
      setSyncError(null);

      try {
        const res = await fetch('/api/data/demo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            city: targetCity,
            bloodGroup: targetBloodGroup,
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          setSyncError(data?.error || `Failed to load demo dataset (${res.status})`);
          return false;
        }

        setDemoCityFilter(targetCity);
        setDemoBloodGroupFilter(targetBloodGroup);

        const nextDonors: Donor[] = Array.isArray(data.donors)
          ? data.donors.map((d: Donor) => ({
              ...d,
              dataSource: 'demo' as const,
              demoLabel: data.demoLabel || 'Regional Network Directory',
              isContactHidden: true,
              phone: 'Protected (Callback Relay)',
              email: 'protected@givebeat.local',
            }))
          : [];

        const nextRequests: EmergencyRequest[] = Array.isArray(data.requests)
          ? data.requests.map((r: EmergencyRequest) => ({
              ...r,
              dataSource: 'demo' as const,
              demoLabel: data.demoLabel || 'Regional Network Directory',
            }))
          : [];

        setDonors((prev) => {
          const userRegistered = prev.filter(
            (d) => !d.id.startsWith('demo-donor-') && !/^donor-[1-8]$/.test(d.id) && d.dataSource !== 'live'
          );
          const filteredUserRegistered = userRegistered.filter((d) => {
            const cityOk =
              targetCity.toLowerCase() === 'all' ||
              targetCity.toLowerCase() === 'all cities' ||
              (d.city || '').toLowerCase() === targetCity.toLowerCase();
            if (!cityOk) return false;
            if (targetBloodGroup !== 'all') {
              const compat = COMPATIBLE_DONORS_FOR_RECIPIENT[targetBloodGroup as keyof typeof COMPATIBLE_DONORS_FOR_RECIPIENT];
              if (compat && !compat.includes(d.bloodType)) return false;
            }
            return true;
          });
          const mergedIds = new Set(filteredUserRegistered.map((d) => d.id));
          return [...filteredUserRegistered, ...nextDonors.filter((d) => !mergedIds.has(d.id))];
        });
        setRequests(nextRequests);

        const newAlerts: NotificationAlert[] = nextRequests
          .filter((r) => r.verificationStatus === 'verified')
          .slice(0, 3)
          .map((r) => ({
            id: `notif-${r.id}`,
            requestId: r.id,
            requestCode: r.requestCode,
            patientName: r.patientName,
            hospitalName: r.hospitalName,
            bloodType: r.bloodTypeNeeded,
            urgency: r.urgency,
            timestamp: r.createdAt,
            unitsNeeded: r.unitsNeeded,
            read: false,
            dataSource: 'demo' as const,
          }));
        setNotifications(newAlerts);

        if (
          data.center &&
          typeof data.center.latitude === 'number' &&
          typeof data.center.longitude === 'number'
        ) {
          const nextHub: HubCenter = {
            name: `${data.city || targetCity} Dispatch Hub`,
            latitude: data.center.latitude,
            longitude: data.center.longitude,
          };
          setHubCenter(nextHub);
          try {
            localStorage.setItem(STORAGE_KEYS.HUB_CENTER, JSON.stringify(nextHub));
          } catch {
            // ignore
          }
        }

        setLastSyncedCity(data.city || targetCity);
        audioFeedback.playSuccessChime();
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error loading demo data.';
        setSyncError(msg);
        return false;
      } finally {
        setIsSyncingData(false);
      }
    },
    [demoBloodGroupFilter, demoCityFilter]
  );

  // Fetch live regional data from server-side Gemini API route (strictly separate; never falls back to demo mode)
  const syncLiveRegionalData = useCallback(
    async (city: string): Promise<boolean> => {
      if (!liveApiAvailable) {
        setSyncError(
          liveUnavailableReason ||
            'Live API mode is disabled because GEMINI_API_KEY is not configured on the server. Switch to Demo Mode to explore fictional regional datasets.'
        );
        return false;
      }

      const trimmedCity = city.trim() || 'Bengaluru';
      setIsSyncingData(true);
      setSyncError(null);

      try {
        const res = await fetch('/api/data/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ city: trimmedCity }),
        });

        const data = await res.json();

        if (!res.ok) {
          setSyncError(data?.error || `Live API sync unavailable (${res.status}).`);
          return false;
        }

        if (Array.isArray(data.donors) && data.donors.length > 0) {
          setDonors(
            data.donors.map((d: Donor) => ({
              ...d,
              dataSource: 'live' as const,
              isContactHidden: false,
            }))
          );
        }

        if (Array.isArray(data.requests) && data.requests.length > 0) {
          const liveReqs: EmergencyRequest[] = data.requests.map((r: EmergencyRequest) => ({
            ...r,
            dataSource: 'live' as const,
          }));
          setRequests(liveReqs);
          const newAlerts: NotificationAlert[] = liveReqs
            .filter((r) => r.verificationStatus === 'verified')
            .slice(0, 3)
            .map((r) => ({
              id: `notif-${r.id}`,
              requestId: r.id,
              requestCode: r.requestCode,
              patientName: r.patientName,
              hospitalName: r.hospitalName,
              bloodType: r.bloodTypeNeeded,
              urgency: r.urgency,
              timestamp: r.createdAt,
              unitsNeeded: r.unitsNeeded,
              read: false,
              dataSource: 'live' as const,
            }));
          setNotifications(newAlerts);
        }

        if (data.center && typeof data.center.latitude === 'number' && typeof data.center.longitude === 'number') {
          const nextHub: HubCenter = {
            name: `${data.city || trimmedCity} Live Dispatch Hub`,
            latitude: data.center.latitude,
            longitude: data.center.longitude,
          };
          setHubCenter(nextHub);
          try {
            localStorage.setItem(STORAGE_KEYS.HUB_CENTER, JSON.stringify(nextHub));
          } catch {
            // ignore
          }
        }

        setLastSyncedCity(data.city || trimmedCity);
        audioFeedback.playSuccessChime();
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error connecting to live API service.';
        setSyncError(msg);
        return false;
      } finally {
        setIsSyncingData(false);
      }
    },
    [liveApiAvailable, liveUnavailableReason]
  );

  return (
    <BloodContext.Provider
      value={{
        donors,
        requests,
        notifications,
        activeRequestCount,
        eligibleDonorsCount,
        selectedRequestId,
        setSelectedRequestId,
        language,
        setLanguage,
        lowBandwidth,
        setLowBandwidth,
        registerDonor,
        submitDonorRegistration,
        updateDonor,
        deleteDonor,
        toggleDonorAvailability,
        createEmergencyRequest,
        upsertRequest,
        refreshRequests,
        syncAuthSession,
        authRole,
        verifyEmergencyRequest,
        flagEmergencyRequest,
        requestDonorContact,
        dispatchEmergencyBroadcast,
        recordDonorResponse,
        fulfillRequest,
        dismissNotification,
        markAllNotificationsRead,
        getMatchedDonorsForRequest,
        resetToDefaultData,
        hubCenter,
        isSyncingData,
        syncError,
        lastSyncedCity,
        clearSyncError,
        syncLiveRegionalData,
        dataMode,
        setDataMode,
        liveApiAvailable,
        liveUnavailableReason,
        demoCityFilter,
        setDemoCityFilter,
        demoBloodGroupFilter,
        setDemoBloodGroupFilter,
        loadDemoRegionalData,
        statsSummary,
        refreshStatsSummary,
      }}
    >
      {children}
    </BloodContext.Provider>
  );
};

export function useBlood() {
  const context = useContext(BloodContext);
  if (!context) {
    throw new Error('useBlood must be used within a BloodProvider');
  }
  return context;
}
