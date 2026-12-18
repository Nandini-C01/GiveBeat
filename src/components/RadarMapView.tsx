import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Building2,
  Calendar,
  Compass,
  Droplet,
  Flame,
  Layers,
  Lock,
  MapPin,
  Radio,
  RotateCcw,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  BloodType,
  Donor,
  MapClusterItem,
  MapClustersResponse,
  MapHeatmapPoint,
  RegionStatisticsResponse,
} from '../types/blood';
import {
  fetchMapClustersApi,
  fetchMapHeatmapApi,
  fetchRegionStatsApi,
} from '../services/directoryApi';
import { formatDateIN } from '../utils/indiaFormat';

const INDIA_CENTER: [number, number] = [22.5937, 78.9629];
const INDIA_ZOOM = 5;

const QUICK_MAP_HUBS: Array<{ label: string; lat: number; lon: number; zoom: number; city?: string }> = [
  { label: 'All India', lat: 22.5937, lon: 78.9629, zoom: 5 },
  { label: 'Bengaluru', lat: 12.9716, lon: 77.5946, zoom: 11, city: 'Bengaluru' },
  { label: 'Mumbai', lat: 19.076, lon: 72.8777, zoom: 11, city: 'Mumbai' },
  { label: 'Delhi', lat: 28.6139, lon: 77.209, zoom: 11, city: 'Delhi' },
  { label: 'Hyderabad', lat: 17.385, lon: 78.4867, zoom: 11, city: 'Hyderabad' },
  { label: 'Chennai', lat: 13.0827, lon: 80.2707, zoom: 11, city: 'Chennai' },
  { label: 'Kolkata', lat: 22.5726, lon: 88.3639, zoom: 11, city: 'Kolkata' },
  { label: 'Pune', lat: 18.5204, lon: 73.8567, zoom: 11, city: 'Pune' },
  { label: 'Ahmedabad', lat: 23.0225, lon: 72.5714, zoom: 11, city: 'Ahmedabad' },
  { label: 'Kochi', lat: 9.9312, lon: 76.2673, zoom: 11, city: 'Kochi' },
  { label: 'Mysuru', lat: 12.2958, lon: 76.6394, zoom: 12, city: 'Mysuru' },
  { label: 'Chandigarh', lat: 30.7333, lon: 76.7794, zoom: 12, city: 'Chandigarh' },
];

const BLOOD_GROUPS: ('all' | BloodType)[] = ['all', 'O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'];

const BLOOD_GROUP_CLUSTER_CLASS: Record<BloodType, string> = {
  'O+': 'bg-red-600 border-white',
  'O-': 'bg-red-900 border-red-200',
  'A+': 'bg-blue-600 border-white',
  'A-': 'bg-blue-900 border-blue-200',
  'B+': 'bg-emerald-600 border-white',
  'B-': 'bg-emerald-900 border-emerald-200',
  'AB+': 'bg-purple-600 border-white',
  'AB-': 'bg-orange-600 border-white',
};

const BLOOD_GROUP_LEGEND: Array<{ group: BloodType; label: string; dotClass: string }> = [
  { group: 'O+', label: 'O+', dotClass: 'bg-red-600' },
  { group: 'O-', label: 'O−', dotClass: 'bg-red-900' },
  { group: 'A+', label: 'A+', dotClass: 'bg-blue-600' },
  { group: 'A-', label: 'A−', dotClass: 'bg-blue-900' },
  { group: 'B+', label: 'B+', dotClass: 'bg-emerald-600' },
  { group: 'B-', label: 'B−', dotClass: 'bg-emerald-900' },
  { group: 'AB+', label: 'AB+', dotClass: 'bg-purple-600' },
  { group: 'AB-', label: 'AB−', dotClass: 'bg-orange-600' },
];

interface LocationSuggestion {
  label: string;
  city: string;
  district: string;
  state: string;
  pinCode: string;
  latitude: number;
  longitude: number;
}

function escapeHtml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

class CanvasHeatmapLayer extends L.Layer {
  private canvas: HTMLCanvasElement | null = null;
  private points: MapHeatmapPoint[] = [];
  private leafletMap: L.Map | null = null;

  setPoints(nextPoints: MapHeatmapPoint[]) {
    this.points = nextPoints;
    this.redraw();
  }

  onAdd(map: L.Map): this {
    this.leafletMap = map;
    const canvas = L.DomUtil.create('canvas', 'leaflet-heatmap-canvas') as HTMLCanvasElement;
    canvas.style.position = 'absolute';
    canvas.style.top = '0';
    canvas.style.left = '0';
    canvas.style.pointerEvents = 'none';
    canvas.style.zIndex = '350';
    this.canvas = canvas;

    map.getPanes().overlayPane.appendChild(canvas);
    map.on('move zoom resize viewreset', this.redraw, this);
    this.redraw();
    return this;
  }

  onRemove(map: L.Map): this {
    map.off('move zoom resize viewreset', this.redraw, this);
    if (this.canvas && this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
    this.canvas = null;
    this.leafletMap = null;
    return this;
  }

  private redraw = () => {
    if (!this.leafletMap || !this.canvas) return;
    const size = this.leafletMap.getSize();
    const topLeft = this.leafletMap.containerPointToLayerPoint([0, 0]);
    L.DomUtil.setPosition(this.canvas, topLeft);

    if (this.canvas.width !== size.x || this.canvas.height !== size.y) {
      this.canvas.width = size.x;
      this.canvas.height = size.y;
    }

    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, size.x, size.y);

    if (this.points.length === 0) return;

    const zoom = this.leafletMap.getZoom();
    const radius = zoom <= 5 ? 36 : zoom <= 8 ? 42 : zoom <= 11 ? 48 : 54;

    for (const pt of this.points) {
      const containerPt = this.leafletMap.latLngToContainerPoint([pt.latitude, pt.longitude]);
      if (
        containerPt.x < -radius ||
        containerPt.y < -radius ||
        containerPt.x > size.x + radius ||
        containerPt.y > size.y + radius
      ) {
        continue;
      }

      const intensity = Math.max(0.22, Math.min(1, pt.intensity));
      const grad = ctx.createRadialGradient(
        containerPt.x,
        containerPt.y,
        2,
        containerPt.x,
        containerPt.y,
        radius
      );

      grad.addColorStop(0, `rgba(220, 38, 38, ${(0.58 * intensity).toFixed(2)})`);
      grad.addColorStop(0.42, `rgba(234, 88, 12, ${(0.36 * intensity).toFixed(2)})`);
      grad.addColorStop(0.75, `rgba(245, 158, 11, ${(0.18 * intensity).toFixed(2)})`);
      grad.addColorStop(1, 'rgba(245, 158, 11, 0)');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(containerPt.x, containerPt.y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
  };
}

interface RadarMapViewProps {
  onOpenDispatcher: (requestId: string) => void;
  onSelectDonorForCard?: (donor: Donor) => void;
}

export const RadarMapView: React.FC<RadarMapViewProps> = ({ onOpenDispatcher }) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterLayerRef = useRef<L.LayerGroup | null>(null);
  const heatLayerRef = useRef<CanvasHeatmapLayer | null>(null);

  const [layerMode, setLayerMode] = useState<'clusters' | 'heatmap' | 'both'>('both');
  const [selectedBloodType, setSelectedBloodType] = useState<'all' | BloodType>('all');
  const [onlyReadyDonors, setOnlyReadyDonors] = useState<boolean>(false);

  const [selectedRegion, setSelectedRegion] = useState<{
    state?: string;
    city?: string;
    locality?: string;
    pinCode?: string;
    label: string;
  }>({ label: 'All India' });

  const [locationQuery, setLocationQuery] = useState('');
  const [locationSuggestions, setLocationSuggestions] = useState<LocationSuggestion[]>([]);
  const [mapZoom, setMapZoom] = useState<number>(INDIA_ZOOM);
  const [clusterData, setClusterData] = useState<MapClustersResponse | null>(null);
  const [regionStats, setRegionStats] = useState<RegionStatisticsResponse | null>(null);
  const [selectedCluster, setSelectedCluster] = useState<MapClusterItem | null>(null);
  const [loadingMap, setLoadingMap] = useState<boolean>(true);
  const [mapError, setMapError] = useState<string | null>(null);

  // Refs for latest filter values inside Leaflet event handlers
  const filtersRef = useRef({
    layerMode,
    selectedBloodType,
    onlyReadyDonors,
    selectedRegion,
  });
  filtersRef.current = { layerMode, selectedBloodType, onlyReadyDonors, selectedRegion };

  const loadMapAndStats = useCallback(async () => {
    const map = mapRef.current;
    if (!map) return;

    const bounds = map.getBounds();
    const zoom = Math.round(map.getZoom());
    setMapZoom(zoom);

    const { layerMode: mode, selectedBloodType: bg, onlyReadyDonors: ready, selectedRegion: reg } =
      filtersRef.current;

    setLoadingMap(true);
    setMapError(null);

    const commonParams = {
      zoom,
      south: Number(bounds.getSouth().toFixed(4)),
      west: Number(bounds.getWest().toFixed(4)),
      north: Number(bounds.getNorth().toFixed(4)),
      east: Number(bounds.getEast().toFixed(4)),
      state: reg.state,
      city: reg.city,
      locality: reg.locality,
      pinCode: reg.pinCode,
      bloodGroup: bg !== 'all' ? bg : undefined,
      onlyReady: ready,
    };

    try {
      const [clustersRes, heatRes, statsRes] = await Promise.all([
        fetchMapClustersApi(commonParams),
        mode === 'heatmap' || mode === 'both'
          ? fetchMapHeatmapApi(commonParams)
          : Promise.resolve(null),
        fetchRegionStatsApi({
          state: reg.state,
          city: reg.city,
          locality: reg.locality,
          pinCode: reg.pinCode,
          bloodGroup: bg !== 'all' ? bg : undefined,
        }),
      ]);

      setClusterData(clustersRes);
      setRegionStats(statsRes);

      // Update Heatmap layer
      if (heatLayerRef.current) {
        heatLayerRef.current.setPoints(
          mode === 'heatmap' || mode === 'both' ? heatRes?.points || [] : []
        );
      }

      // Render Clusters + Privacy-Preserved Real Aggregated Zones
      const layer = clusterLayerRef.current;
      if (layer) {
        layer.clearLayers();
        if (mode === 'clusters' || mode === 'both') {
          for (const item of clustersRes.clusters) {
            const size =
              item.count >= 500 ? 48 : item.count >= 100 ? 42 : item.count >= 25 ? 36 : 30;
            const bgClass =
              selectedBloodType !== 'all'
                ? BLOOD_GROUP_CLUSTER_CLASS[selectedBloodType]
                : item.level === 'state'
                ? 'bg-red-700 border-white'
                : item.level === 'city'
                ? 'bg-red-600 border-white'
                : 'bg-slate-900 border-red-200';

            const icon = L.divIcon({
              className: 'givebeat-cluster-marker',
              iconSize: [size, size],
              iconAnchor: [size / 2, size / 2],
              html: `<div class="flex flex-col items-center justify-center rounded-full ${bgClass} text-white border-2 shadow-md font-mono font-extrabold tabular-nums transition-transform hover:scale-110" style="width:${size}px;height:${size}px;font-size:${size >= 44 ? 12 : 11}px;line-height:1;">
                <span>${item.count.toLocaleString('en-IN')}</span>
              </div>`,
            });

            const marker = L.marker([item.latitude, item.longitude], { icon });
            marker.bindTooltip(
              `<div class="text-xs"><strong>${escapeHtml(item.label)}</strong><br/>${item.count.toLocaleString('en-IN')} directory donors (${item.availableCount ?? 0} ready)</div>`,
              { direction: 'top', offset: [0, -size / 2] }
            );

            marker.on('click', () => {
              setSelectedCluster(item);
              if (item.level === 'state') {
                setSelectedRegion({ state: item.state, label: item.state });
                map.flyTo([item.latitude, item.longitude], 8, { duration: 0.7 });
              } else if (item.level === 'city') {
                setSelectedRegion({ state: item.state, city: item.city, label: `${item.city}, ${item.state}` });
                map.flyTo([item.latitude, item.longitude], 12, { duration: 0.7 });
              } else {
                setSelectedRegion({
                  state: item.state,
                  city: item.city,
                  locality: item.area,
                  label: `${item.area || item.label}, ${item.city}`,
                });
              }
            });

            marker.addTo(layer);
          }

          // Render coarse aggregated real donor zones ONLY when >= k-anonymity threshold
          for (const zone of clustersRes.realAggregatedZones) {
            const icon = L.divIcon({
              className: 'givebeat-real-zone-marker',
              iconSize: [34, 34],
              iconAnchor: [17, 17],
              html: `<div class="flex items-center justify-center rounded-full bg-emerald-600 text-white border-2 border-white shadow-md font-mono font-bold text-[11px] tabular-nums" style="width:34px;height:34px;">
                +${zone.count}
              </div>`,
            });
            const m = L.marker([zone.latitude + 0.08, zone.longitude + 0.08], { icon });
            m.bindTooltip(
              `<div class="text-xs"><strong>${escapeHtml(zone.city)} Verified Real Donors</strong><br/>${zone.count} registered (coarse city zone)</div>`,
              { direction: 'top' }
            );
            m.addTo(layer);
          }
        }
      }
    } catch (err) {
      setMapError(err instanceof Error ? err.message : 'Unable to load map clusters.');
    } finally {
      setLoadingMap(false);
    }
  }, []);

  // Initialize Leaflet Map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: INDIA_CENTER,
      zoom: INDIA_ZOOM,
      minZoom: 4,
      maxZoom: 16,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const heatLayer = new CanvasHeatmapLayer();
    heatLayer.addTo(map);
    const clusterLayer = L.layerGroup().addTo(map);

    mapRef.current = map;
    heatLayerRef.current = heatLayer;
    clusterLayerRef.current = clusterLayer;

    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const handleViewChange = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        loadMapAndStats();
      }, 150);
    };

    map.on('moveend zoomend', handleViewChange);
    loadMapAndStats();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      map.off('moveend zoomend', handleViewChange);
      map.remove();
      mapRef.current = null;
      heatLayerRef.current = null;
      clusterLayerRef.current = null;
    };
  }, [loadMapAndStats]);

  // Reload whenever filters or view mode change
  useEffect(() => {
    loadMapAndStats();
  }, [layerMode, selectedBloodType, onlyReadyDonors, selectedRegion, loadMapAndStats]);

  // Dynamic Indian location / PIN autocomplete search
  useEffect(() => {
    const q = locationQuery.trim();
    if (q.length < 2) {
      setLocationSuggestions([]);
      return;
    }

    const timer = setTimeout(async () => {
      try {
        if (/^\d{6}$/.test(q)) {
          const res = await fetch(`/api/locations/pincode/${q}`);
          if (res.ok) {
            const data = await res.json();
            if (data?.location) {
              setLocationSuggestions([
                {
                  label: `${data.location.locality}, ${data.location.city} (${q})`,
                  city: data.location.city,
                  district: data.location.district,
                  state: data.location.state,
                  pinCode: q,
                  latitude: data.location.latitude,
                  longitude: data.location.longitude,
                },
              ]);
              return;
            }
          }
        }

        const res = await fetch(`/api/locations/search?q=${encodeURIComponent(q)}`);
        if (!res.ok) return;
        const data = await res.json();
        const locs = Array.isArray(data?.locations) ? data.locations : [];
        const suggestions: LocationSuggestion[] = locs.slice(0, 8).map((loc: any) => ({
          label: [loc.locality, loc.city, loc.district, loc.state].filter(Boolean).join(', '),
          city: loc.city || '',
          district: loc.district || '',
          state: loc.state || '',
          pinCode: loc.pinCode || '',
          latitude: loc.latitude,
          longitude: loc.longitude,
        }));
        setLocationSuggestions(suggestions);
      } catch {
        setLocationSuggestions([]);
      }
    }, 200);

    return () => clearTimeout(timer);
  }, [locationQuery]);

  const handleSelectSuggestion = (s: LocationSuggestion) => {
    setLocationSuggestions([]);
    setLocationQuery(s.city || s.label);
    setSelectedCluster(null);
    setSelectedRegion({
      state: s.state || undefined,
      city: s.city || undefined,
      label: s.city ? `${s.city}, ${s.state}` : s.state || 'Selected Zone',
    });
    if (mapRef.current && typeof s.latitude === 'number' && typeof s.longitude === 'number') {
      mapRef.current.flyTo([s.latitude, s.longitude], s.pinCode ? 13 : 11, { duration: 0.8 });
    }
  };

  const handleQuickHubSelect = (hub: (typeof QUICK_MAP_HUBS)[number]) => {
    setSelectedCluster(null);
    setLocationQuery('');
    setLocationSuggestions([]);
    if (!hub.city) {
      setSelectedRegion({ label: 'All India' });
    } else {
      setSelectedRegion({ city: hub.city, label: hub.city });
    }
    if (mapRef.current) {
      mapRef.current.flyTo([hub.lat, hub.lon], hub.zoom, { duration: 0.75 });
    }
  };

  const resetToAllIndia = () => {
    setSelectedCluster(null);
    setLocationQuery('');
    setSelectedRegion({ label: 'All India' });
    if (mapRef.current) {
      mapRef.current.flyTo(INDIA_CENTER, INDIA_ZOOM, { duration: 0.7 });
    }
  };

  const maxBloodGroupCount = Math.max(
    1,
    ...(regionStats?.bloodGroupDistribution.map((b) => b.count) || [1])
  );

  return (
    <div className="gb-feature-panel gb-radar-panel space-y-4">
      {/* Header & Controls Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <Compass className="w-5 h-5 text-red-600 shrink-0" />
              <span>India Blood Donor Network Map</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Zoomed-out view clusters donors by state and city; zoom in to inspect neighborhood readiness and regional blood supply.
            </p>
          </div>

          {/* Location Search + Layer Switch */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={locationQuery}
                onChange={(e) => setLocationQuery(e.target.value)}
                placeholder="Fly to Indian city, locality, or PIN..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 focus:bg-white"
              />
              {locationSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-9 z-[1000] bg-white border border-slate-200 rounded-xl shadow-xl py-1 max-h-60 overflow-y-auto">
                  {locationSuggestions.map((s, idx) => (
                    <button
                      key={`${s.label}-${idx}`}
                      type="button"
                      onClick={() => handleSelectSuggestion(s)}
                      className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <span className="font-semibold text-slate-800 truncate">{s.label}</span>
                      {s.pinCode && (
                        <span className="font-mono text-[10px] text-slate-500 shrink-0">{s.pinCode}</span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg text-xs">
              {(
                [
                  { id: 'clusters', label: 'Clusters', icon: Layers },
                  { id: 'heatmap', label: 'Heatmap', icon: Flame },
                  { id: 'both', label: 'Combined', icon: Compass },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLayerMode(opt.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                      layerMode === opt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Blood Group & Quick City Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pt-2.5 border-t border-slate-100 text-xs">
          <div className="flex flex-wrap items-center gap-1">
            {BLOOD_GROUPS.map((bg) => (
              <button
                key={bg}
                type="button"
                onClick={() => setSelectedBloodType(bg)}
                className={`px-2 py-1 rounded font-mono font-semibold cursor-pointer ${
                  selectedBloodType === bg
                    ? 'bg-red-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {bg === 'all' ? 'All Groups' : bg}
              </button>
            ))}

            <label className="inline-flex items-center gap-1.5 ml-2 font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyReadyDonors}
                onChange={(e) => setOnlyReadyDonors(e.target.checked)}
                className="accent-red-600 rounded"
              />
              <span>Eligible Only</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100 text-[11px] text-slate-600">
            <span className="font-bold text-slate-700">Blood Group Legend:</span>
            {BLOOD_GROUP_LEGEND.map((item) => (
              <span key={item.group} className="inline-flex items-center gap-1.5 font-semibold">
                <span className={`w-2.5 h-2.5 rounded-full ${item.dotClass}`} />
                <span>{item.label}</span>
              </span>
            ))}
          </div>

          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {QUICK_MAP_HUBS.map((hub) => {
              const active =
                (!hub.city && !selectedRegion.city && !selectedRegion.state) ||
                (hub.city && selectedRegion.city?.toLowerCase() === hub.city.toLowerCase());
              return (
                <button
                  key={hub.label}
                  type="button"
                  onClick={() => handleQuickHubSelect(hub)}
                  className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap cursor-pointer ${
                    active ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {hub.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {mapError && (
        <div role="alert" className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800">
          {mapError}
        </div>
      )}

      {/* Main Split Workspace: Dominant Map Canvas + Right India Regional Insights Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Dominant Leaflet Canvas */}
        <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 overflow-hidden relative">
          <div ref={mapContainerRef} className="w-full h-[560px] lg:h-[640px] z-0" />

          {/* Floating Map Legend & Privacy Note */}
          <div className="px-4 py-2.5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                <span className="w-3 h-3 rounded-full bg-red-600 inline-block" />
                {clusterData?.level === 'state'
                  ? 'State Clusters'
                  : clusterData?.level === 'city'
                  ? 'City Clusters'
                  : 'Locality Zones'}{' '}
                (Zoom {mapZoom})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-3 rounded-full bg-emerald-600 inline-block" />
                Verified Real Zones (&ge;{clusterData?.kAnonymityThreshold ?? 5} donors)
              </span>
              {loadingMap && <span className="text-slate-400 font-mono">Updating...</span>}
            </div>

            <span className="inline-flex items-center gap-1 text-slate-500">
              <Lock className="w-3 h-3 text-slate-400" />
              <span>Exact donor addresses &amp; real home pins are never displayed</span>
            </span>
          </div>

          {/* Clicked Cluster Floating Inspection Card */}
          {selectedCluster && (
            <div className="absolute bottom-14 left-4 z-[900] max-w-sm bg-white/95 backdrop-blur-xs border border-slate-200 rounded-xl p-4 shadow-lg text-xs space-y-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-red-600">
                    {selectedCluster.level} Zone Summary
                  </span>
                  <h4 className="font-extrabold text-slate-900 text-sm">{selectedCluster.label}</h4>
                  <p className="text-slate-500">
                    {[selectedCluster.city, selectedCluster.state, selectedCluster.pinCode]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedCluster(null)}
                  className="text-slate-400 hover:text-slate-700 font-bold"
                >
                  ✕
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <div className="p-2 rounded-lg bg-slate-50 border border-slate-200/80">
                  <span className="text-[10px] text-slate-500 block">Directory Donors</span>
                  <span className="font-mono font-bold text-slate-900 text-sm tabular-nums">
                    {selectedCluster.count.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="p-2 rounded-lg bg-emerald-50/70 border border-emerald-200/80">
                  <span className="text-[10px] text-emerald-700 block">Ready Now</span>
                  <span className="font-mono font-bold text-emerald-800 text-sm tabular-nums">
                    {(selectedCluster.availableCount ?? 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {selectedCluster.bloodGroupCounts && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {(['O-', 'O+', 'A+', 'B+', 'AB+'] as BloodType[]).map((bt) => (
                    <span
                      key={bt}
                      className="px-1.5 py-0.5 bg-slate-100 rounded font-mono text-[10px] text-slate-700 tabular-nums"
                    >
                      {bt}: {selectedCluster.bloodGroupCounts?.[bt] ?? 0}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right India Regional Insights Side Panel */}
        <div className="lg:col-span-4 space-y-4">
          {/* Selected Region Summary */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                  India Regional Insights
                </span>
                <h3 className="text-base font-extrabold text-slate-900">
                  {regionStats?.regionLabel || selectedRegion.label}
                </h3>
              </div>

              {(selectedRegion.city || selectedRegion.state || selectedRegion.locality) && (
                <button
                  type="button"
                  onClick={resetToAllIndia}
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold rounded-lg cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>All India</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="flex items-center justify-between text-slate-500">
                  <span>Directory Donors</span>
                  <Users className="w-3.5 h-3.5 text-red-600" />
                </div>
                <div className="text-lg font-extrabold text-slate-900 font-mono tabular-nums mt-1">
                  {(regionStats?.donorCount ?? 0).toLocaleString('en-IN')}
                </div>
                <div className="text-[11px] text-emerald-700 font-medium tabular-nums">
                  {(regionStats?.readyDonorCount ?? 0).toLocaleString('en-IN')} ready now
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="flex items-center justify-between text-slate-500">
                  <span>Real Registered</span>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                </div>
                <div className="text-lg font-extrabold text-slate-900 font-mono tabular-nums mt-1">
                  {regionStats?.realDonorsSuppressedUnderThreshold
                    ? 'Private (<5)'
                    : (regionStats?.realDonorsCount ?? regionStats?.realRegisteredGlobalCount ?? 0).toLocaleString('en-IN')}
                </div>
                <div className="text-[11px] text-slate-500">
                  {regionStats?.realDonorsSuppressedUnderThreshold
                    ? 'Hidden under k-anonymity'
                    : 'Verified members'}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="flex items-center justify-between text-slate-500">
                  <span>Hospital Requests</span>
                  <Droplet className="w-3.5 h-3.5 text-red-600" />
                </div>
                <div className="text-lg font-extrabold text-slate-900 font-mono tabular-nums mt-1">
                  {(regionStats?.requestsCount ?? 0).toLocaleString('en-IN')}
                </div>
                <div className="text-[11px] text-red-600 font-semibold tabular-nums">
                  {regionStats?.criticalRequestsCount ?? 0} critical alerts
                </div>
              </div>

              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                <div className="flex items-center justify-between text-slate-500">
                  <span>Orgs &amp; Camps</span>
                  <Building2 className="w-3.5 h-3.5 text-slate-600" />
                </div>
                <div className="text-lg font-extrabold text-slate-900 font-mono tabular-nums mt-1">
                  {(regionStats?.orgsCount ?? 0).toLocaleString('en-IN')} Orgs
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  {regionStats?.campsCount ?? 0} upcoming camps
                </div>
              </div>
            </div>
          </div>

          {/* Blood Group Distribution Breakdown */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              Blood Group Distribution
            </h4>
            <div className="space-y-1.5 text-xs">
              {(regionStats?.bloodGroupDistribution || []).map((row) => (
                <div key={row.bloodType} className="flex items-center gap-2">
                  <span className="w-8 font-mono font-bold text-slate-800">{row.bloodType}</span>
                  <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-red-600 rounded-full"
                      style={{ width: `${Math.round((row.count / maxBloodGroupCount) * 100)}%` }}
                    />
                  </div>
                  <span className="w-20 text-right font-mono text-[11px] text-slate-600 tabular-nums">
                    {row.count.toLocaleString('en-IN')} ({row.percentage}%)
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Region Comparison (Click any City to Fly) */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              City Comparison (Click to Focus)
            </h4>
            <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto pr-1 text-xs">
              {(regionStats?.topCitiesComparison || []).slice(0, 8).map((c) => (
                <button
                  key={c.city}
                  type="button"
                  onClick={() => {
                    setSelectedCluster(null);
                    setSelectedRegion({ city: c.city, state: c.state, label: `${c.city}, ${c.state}` });
                    if (mapRef.current) {
                      mapRef.current.flyTo([c.latitude, c.longitude], 11, { duration: 0.75 });
                    }
                  }}
                  className="w-full py-2 flex items-center justify-between gap-2 text-left hover:bg-slate-50 px-1 rounded cursor-pointer"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-slate-900 block truncate">{c.city}</span>
                    <span className="text-[11px] text-slate-500">{c.state}</span>
                  </div>
                  <div className="text-right font-mono tabular-nums shrink-0">
                    <span className="font-bold text-slate-900 block">
                      {c.donors.toLocaleString('en-IN')} donors
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {c.requests} req · {c.camps} camps
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Upcoming Camps & Active Requests Preview */}
          {(regionStats?.upcomingCampsPreview.length || regionStats?.recentRequestsPreview.length) ? (
            <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 text-xs">
              {regionStats?.upcomingCampsPreview.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-red-600" />
                    <span>Upcoming Blood Camps</span>
                  </h4>
                  {regionStats.upcomingCampsPreview.slice(0, 2).map((camp) => (
                    <div key={camp.id} className="p-2 bg-slate-50 rounded-lg border border-slate-200/70">
                      <div className="font-bold text-slate-900 truncate">{camp.campName}</div>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          {camp.area ? `${camp.area}, ` : ''}
                          {camp.city} · {formatDateIN(camp.proposedDate)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {regionStats?.recentRequestsPreview.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-slate-100">
                  <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-red-600" />
                    <span>Priority Hospital Needs</span>
                  </h4>
                  {regionStats.recentRequestsPreview.slice(0, 2).map((req) => (
                    <div
                      key={req.id}
                      className="p-2 bg-slate-50 rounded-lg border border-slate-200/70 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">
                          {req.bloodTypeNeeded} · {req.hospitalName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {req.city} · {req.urgency}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenDispatcher(req.id)}
                        className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white font-semibold rounded text-[11px] shrink-0 cursor-pointer"
                      >
                        Dispatch
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
