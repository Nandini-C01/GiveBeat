import type {
  DonorSearchResponse,
  EmergencyRequest,
  MapClustersResponse,
  MapHeatmapResponse,
  PlatformStatsSummary,
  RegionStatisticsResponse,
} from '../types/blood';

async function fetchJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

function buildQueryString(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    sp.set(k, String(v));
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export async function fetchPlatformStatsSummary(): Promise<PlatformStatsSummary> {
  return fetchJson<PlatformStatsSummary>('/api/stats/summary');
}

export interface SearchDonorsParams {
  q?: string;
  state?: string;
  district?: string;
  city?: string;
  locality?: string;
  pinCode?: string;
  bloodGroup?: string;
  compatibility?: 'exact' | 'compatible';
  eligibility?: 'all' | 'ready' | 'cooldown';
  plateletOnly?: boolean;
  source?: 'all' | 'real' | 'synthetic';
  lat?: number;
  lon?: number;
  radiusKm?: number;
  sort?: 'nearest' | 'eligible' | 'donations' | 'recent';
  page?: number;
  pageSize?: number;
}

export async function searchDonorsApi(
  params: SearchDonorsParams,
  signal?: AbortSignal
): Promise<DonorSearchResponse> {
  return fetchJson<DonorSearchResponse>(`/api/donors/search${buildQueryString({ ...params })}`, signal);
}

export interface SearchRequestsParams {
  city?: string;
  state?: string;
  bloodGroup?: string;
  urgency?: string;
  status?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}

export async function searchRequestsApi(params: SearchRequestsParams): Promise<{
  items: EmergencyRequest[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  criticalCount: number;
  activeCount: number;
}> {
  return fetchJson(`/api/requests/search${buildQueryString({ ...params })}`);
}

export interface MapFilterParams {
  zoom: number;
  south?: number;
  west?: number;
  north?: number;
  east?: number;
  state?: string;
  district?: string;
  city?: string;
  locality?: string;
  pinCode?: string;
  bloodGroup?: string;
  q?: string;
  onlyReady?: boolean;
}

export async function fetchMapClustersApi(params: MapFilterParams): Promise<MapClustersResponse> {
  return fetchJson<MapClustersResponse>(`/api/map/clusters${buildQueryString({ ...params })}`);
}

export async function fetchMapHeatmapApi(params: MapFilterParams): Promise<MapHeatmapResponse> {
  return fetchJson<MapHeatmapResponse>(`/api/map/heatmap${buildQueryString({ ...params })}`);
}

export async function fetchRegionStatsApi(params: {
  state?: string;
  city?: string;
  district?: string;
  locality?: string;
  pinCode?: string;
  bloodGroup?: string;
  q?: string;
}): Promise<RegionStatisticsResponse> {
  return fetchJson<RegionStatisticsResponse>(`/api/map/region-stats${buildQueryString({ ...params })}`);
}
