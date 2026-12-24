import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Crosshair,
  Footprints,
  Layers,
  Loader2,
  Lock,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Radar,
  Search,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { ASSETS, CITY_PRESETS, CLAIM_RADIUS_METERS } from '../constants';
import { formatDistance, haversineMeters } from '../lib/antiCheat';
import { sfx } from '../lib/audioFx';
import type { CityPreset, GeoCoord, Language, MapStyle, TreasureBox } from '../types';
import { ChestImage } from './ChestImage';

interface TreasureMapViewProps {
  lang: Language;
  city: CityPreset;
  onChangeCity: (city: CityPreset) => void;
  onSelectSearchedLocation: (lat: number, lng: number, label: string) => void;
  activeAreaLabel: string;
  playerCoord: GeoCoord;
  onStepMove: (dLat: number, dLng: number) => void;
  onRequestRealGps: () => void;
  gpsMode: 'sim' | 'real';
  gpsWatching: boolean;
  gpsMessage: string | null;
  radarRadiusMeters: number;
  boxes: TreasureBox[];
  claimedIds: Set<string>;
  selectedBox: TreasureBox | null;
  onSelectBox: (box: TreasureBox | null) => void;
  onOpenClaim: (box: TreasureBox, distMeters: number) => void;
  isSignedIn: boolean;
  onRequireSignIn: () => void;
  radarActive: boolean;
  onTriggerRadar: () => void;
  isAdminDropMode?: boolean;
  onAdminMapClick?: (lat: number, lng: number) => void;
  onWalkTowardBox: (box: TreasureBox) => void;
  onTriggerTeleportTest?: () => void;
}

interface NominatimResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

const TILE_CONFIG: Record<
  MapStyle,
  { url: string; attribution: string; maxZoom: number; maxNativeZoom: number }
> = {
  dark: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap',
    maxZoom: 21,
    maxNativeZoom: 19,
  },
  light: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap',
    maxZoom: 21,
    maxNativeZoom: 19,
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    maxZoom: 21,
    maxNativeZoom: 18,
  },
};

function isValidCoord(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function safeFlyTo(
  map: L.Map | null,
  lat: number,
  lng: number,
  zoom: number,
  duration = 0.45,
): void {
  if (!map || !isValidCoord(lat, lng) || !Number.isFinite(zoom)) return;
  const clampedZoom = Math.min(21, Math.max(3, zoom));
  const size = map.getSize();
  if (!size || size.x < 10 || size.y < 10) {
    map.invalidateSize({ animate: false });
    map.setView([lat, lng], clampedZoom, { animate: false });
    return;
  }
  const cur = map.getCenter();
  if (!isValidCoord(cur.lat, cur.lng)) {
    map.setView([lat, lng], clampedZoom, { animate: false });
    return;
  }
  const sameSpot =
    Math.abs(cur.lat - lat) < 0.00001 &&
    Math.abs(cur.lng - lng) < 0.00001 &&
    Math.abs(map.getZoom() - clampedZoom) < 0.01;
  if (sameSpot) return;

  try {
    map.stop();
    const distMeters = cur.distanceTo([lat, lng]);
    // Short distances animate cleanly with setView and avoid Leaflet flyTo NaN edge cases
    if (distMeters < 200) {
      map.setView([lat, lng], clampedZoom, { animate: true, duration });
    } else {
      map.flyTo([lat, lng], clampedZoom, { duration });
    }
  } catch {
    map.setView([lat, lng], clampedZoom, { animate: false });
  }
}

export function TreasureMapView({
  lang,
  city,
  onChangeCity,
  onSelectSearchedLocation,
  activeAreaLabel,
  playerCoord,
  onStepMove,
  onRequestRealGps,
  gpsMode,
  gpsWatching,
  gpsMessage,
  radarRadiusMeters,
  boxes,
  claimedIds,
  selectedBox,
  onSelectBox,
  onOpenClaim,
  isSignedIn,
  onRequireSignIn,
  radarActive,
  onTriggerRadar,
  isAdminDropMode = false,
  onAdminMapClick,
  onWalkTowardBox,
  onTriggerTeleportTest,
}: TreasureMapViewProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const markerMapRef = useRef<Map<string, L.Marker>>(new Map());
  const playerMarkerRef = useRef<L.Marker | null>(null);
  const radarCircleRef = useRef<L.Circle | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const isInitialAnchorRef = useRef(true);
  const prevCoordRef = useRef<{ lat: number; lng: number }>({
    lat: playerCoord.lat,
    lng: playerCoord.lng,
  });

  const [pulseKey, setPulseKey] = useState(0);
  const [showSimPad, setShowSimPad] = useState(false);
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [mapStyle, setMapStyle] = useState<MapStyle>('dark');
  const [stepCountLocal, setStepCountLocal] = useState(0);
  const [zoomLevel, setZoomLevel] = useState(17);

  // Global gali / street / area / city search (free OpenStreetMap Nominatim)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [showSearchResults, setShowSearchResults] = useState(false);

  const enrichedBoxes = useMemo(() => {
    return boxes
      .map((box) => {
        const dist = haversineMeters(playerCoord.lat, playerCoord.lng, box.lat, box.lng);
        const claimed = claimedIds.has(box.id);
        const inRadar = dist <= radarRadiusMeters;
        const inClaimZone = dist <= CLAIM_RADIUS_METERS;
        return { box, dist, claimed, inRadar, inClaimZone };
      })
      .sort((a, b) => a.dist - b.dist);
  }, [boxes, playerCoord.lat, playerCoord.lng, claimedIds, radarRadiusMeters]);

  const nearestUnclaimed = useMemo(
    () => enrichedBoxes.find((e) => !e.claimed) || null,
    [enrichedBoxes],
  );

  const activeEntry = useMemo(() => {
    if (!selectedBox) return nearestUnclaimed;
    return enrichedBoxes.find((e) => e.box.id === selectedBox.id) || nearestUnclaimed;
  }, [selectedBox, enrichedBoxes, nearestUnclaimed]);

  // Safe DOM popup builder (zero raw HTML interpolation)
  const buildBoxPopupNode = useCallback(
    (entry: (typeof enrichedBoxes)[number]) => {
      const { box, dist, claimed, inClaimZone } = entry;
      const root = document.createElement('div');
      root.style.minWidth = '210px';
      root.style.maxWidth = '240px';
      root.style.fontFamily = 'Plus Jakarta Sans, system-ui, sans-serif';

      const tierRow = document.createElement('div');
      tierRow.style.fontSize = '11px';
      tierRow.style.fontWeight = '700';
      tierRow.style.color = box.tier === 'vip' ? '#2DD4BF' : box.tier === 'golden' ? '#F0B429' : '#F59E0B';
      tierRow.style.marginBottom = '3px';
      const tierLabel =
        box.tier === 'vip'
          ? 'SPONSOR VIP'
          : box.tier === 'golden'
            ? 'GOLDEN BOX'
            : 'BRONZE BOX';
      tierRow.textContent = `${tierLabel} · ${box.coinReward} Coins`;
      root.appendChild(tierRow);

      const title = document.createElement('div');
      title.style.fontSize = '14px';
      title.style.fontWeight = '700';
      title.style.color = '#F4F1EA';
      title.style.marginBottom = '4px';
      title.textContent = box.title;
      root.appendChild(title);

      const area = document.createElement('div');
      area.style.fontSize = '11px';
      area.style.color = '#D6E0E3';
      area.style.marginBottom = '4px';
      area.textContent = `Area: ${box.areaName || `${box.title}, ${box.city}`}`;
      root.appendChild(area);

      const sponsor = document.createElement('div');
      sponsor.style.fontSize = '11px';
      sponsor.style.color = '#94A8AD';
      sponsor.style.marginBottom = '4px';
      sponsor.textContent = `Spot: ${box.sponsorName || 'LootoGali Community Drop'}`;
      root.appendChild(sponsor);

      if (box.voucherBonus) {
        const bonus = document.createElement('div');
        bonus.style.fontSize = '11px';
        bonus.style.fontWeight = '600';
        bonus.style.color = '#34D399';
        bonus.style.marginBottom = '4px';
        bonus.textContent = `Bonus: ${box.voucherBonus}`;
        root.appendChild(bonus);
      }

      const meta = document.createElement('div');
      meta.style.fontSize = '10px';
      meta.style.fontFamily = 'JetBrains Mono, monospace';
      meta.style.color = '#94A8AD';
      meta.style.paddingTop = '6px';
      meta.style.borderTop = '1px solid rgba(255,255,255,0.08)';
      meta.style.marginBottom = '8px';
      meta.textContent = `${box.lat.toFixed(5)}, ${box.lng.toFixed(5)} · ${formatDistance(dist)}`;
      root.appendChild(meta);

      if (claimed) {
        const doneEl = document.createElement('div');
        doneEl.style.fontSize = '11px';
        doneEl.style.color = '#94A8AD';
        doneEl.style.fontWeight = '600';
        doneEl.textContent = lang === 'ur' ? 'Pehle claim ho chuka hai' : 'Already claimed';
        root.appendChild(doneEl);
      } else {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.style.width = '100%';
        btn.style.height = '34px';
        btn.style.borderRadius = '8px';
        btn.style.border = 'none';
        btn.style.cursor = 'pointer';
        btn.style.fontSize = '12px';
        btn.style.fontWeight = '700';

        if (!isSignedIn) {
          btn.style.background = '#F0B429';
          btn.style.color = '#0B1518';
          btn.textContent = lang === 'ur' ? 'Sign In Kar Ke Kholein' : 'Sign In to Open';
          btn.onclick = (e) => {
            e.stopPropagation();
            onRequireSignIn();
          };
        } else if (inClaimZone) {
          btn.style.background = '#10B981';
          btn.style.color = '#0B1518';
          btn.textContent = lang === 'ur' ? 'Abhi Box Kholein!' : 'Unlock Chest Now';
          btn.onclick = (e) => {
            e.stopPropagation();
            onOpenClaim(box, dist);
          };
        } else {
          btn.style.background = '#1E3A42';
          btn.style.color = '#F4F1EA';
          btn.textContent = lang === 'ur' ? 'Qareeb Chalein (+35m)' : 'Step Closer (+35m)';
          btn.onclick = (e) => {
            e.stopPropagation();
            onWalkTowardBox(box);
          };
        }
        root.appendChild(btn);
      }

      return root;
    },
    [isSignedIn, lang, onOpenClaim, onRequireSignIn, onWalkTowardBox],
  );

  const focusBoxOnMap = useCallback((box: TreasureBox) => {
    const map = mapRef.current;
    if (!map) return;
    safeFlyTo(map, box.lat, box.lng, 19, 0.45);
    const marker = markerMapRef.current.get(box.id);
    if (marker) {
      window.setTimeout(() => {
        marker.openPopup();
      }, 280);
    }
  }, []);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const initLat = isValidCoord(playerCoord.lat, playerCoord.lng) ? playerCoord.lat : 24.8607;
    const initLng = isValidCoord(playerCoord.lat, playerCoord.lng) ? playerCoord.lng : 67.0011;

    const map = L.map(mapElRef.current, {
      center: [initLat, initLng],
      zoom: 17,
      minZoom: 3,
      maxZoom: 21,
      zoomControl: false,
      scrollWheelZoom: true,
      touchZoom: true,
      doubleClickZoom: true,
      attributionControl: true,
    });

    const syncZoom = () => {
      const z = Math.round(map.getZoom());
      if (Number.isFinite(z)) setZoomLevel(z);
    };
    map.on('zoom', syncZoom);
    map.on('zoomend', syncZoom);

    const cfg = TILE_CONFIG.dark;
    tileLayerRef.current = L.tileLayer(cfg.url, {
      maxZoom: cfg.maxZoom,
      maxNativeZoom: cfg.maxNativeZoom,
      attribution: cfg.attribution,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const ro =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.invalidateSize({ animate: false });
          })
        : null;
    if (ro && mapElRef.current) {
      ro.observe(mapElRef.current);
    }

    const timer = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      ro?.disconnect();
      map.stop();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markersLayerRef.current = null;
      markerMapRef.current.clear();
      playerMarkerRef.current = null;
      radarCircleRef.current = null;
      routeLineRef.current = null;
    };
  }, []);

  // Switch tile layer cleanly when Map Style changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const cfg = TILE_CONFIG[mapStyle];
    tileLayerRef.current = L.tileLayer(cfg.url, {
      maxZoom: cfg.maxZoom,
      maxNativeZoom: cfg.maxNativeZoom,
      attribution: cfg.attribution,
    }).addTo(map);
    tileLayerRef.current.bringToBack();
  }, [mapStyle]);

  // Wire admin click-on-map drop listener cleanly
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const handleClick = (e: L.LeafletMouseEvent) => {
      if (isAdminDropMode && onAdminMapClick) {
        onAdminMapClick(e.latlng.lat, e.latlng.lng);
      }
    };

    map.on('click', handleClick);
    return () => {
      map.off('click', handleClick);
    };
  }, [isAdminDropMode, onAdminMapClick]);

  // Sync player marker, radar circle, AND smoothly pan map when player walks
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const icon = L.divIcon({
      className: 'lootogali-player-marker',
      html: `
        <div style="position:relative;width:36px;height:36px;display:flex;align-items:center;justify-content:center;">
          <div style="position:absolute;inset:0;border-radius:9999px;background:rgba(16,185,129,0.28);border:2px solid rgba(16,185,129,0.85);"></div>
          <div style="width:14px;height:14px;border-radius:9999px;background:#10B981;border:2.5px solid #F4F1EA;box-shadow:0 0 14px rgba(16,185,129,0.9);"></div>
        </div>
      `,
      iconSize: [36, 36],
      iconAnchor: [18, 18],
    });

    if (!playerMarkerRef.current) {
      playerMarkerRef.current = L.marker([playerCoord.lat, playerCoord.lng], {
        icon,
        zIndexOffset: 700,
      }).addTo(map);
    } else {
      playerMarkerRef.current.setLatLng([playerCoord.lat, playerCoord.lng]);
      playerMarkerRef.current.setIcon(icon);
    }

    if (!radarCircleRef.current) {
      radarCircleRef.current = L.circle([playerCoord.lat, playerCoord.lng], {
        radius: radarRadiusMeters,
        color: '#F0B429',
        weight: 1.5,
        dashArray: '6 6',
        fillColor: '#10B981',
        fillOpacity: radarActive ? 0.12 : 0.05,
      }).addTo(map);
    } else {
      radarCircleRef.current.setLatLng([playerCoord.lat, playerCoord.lng]);
      radarCircleRef.current.setRadius(radarRadiusMeters);
      radarCircleRef.current.setStyle({
        fillOpacity: radarActive ? 0.12 : 0.05,
      });
    }

    const moved =
      isValidCoord(playerCoord.lat, playerCoord.lng) &&
      (Math.abs(playerCoord.lat - prevCoordRef.current.lat) > 0.00001 ||
        Math.abs(playerCoord.lng - prevCoordRef.current.lng) > 0.00001);
    if (moved) {
      prevCoordRef.current = { lat: playerCoord.lat, lng: playerCoord.lng };
      const size = map.getSize();
      if (size && size.x >= 10 && size.y >= 10) {
        map.panTo([playerCoord.lat, playerCoord.lng], { animate: true, duration: 0.3 });
      } else {
        map.setView([playerCoord.lat, playerCoord.lng], map.getZoom(), { animate: false });
      }
    }
  }, [playerCoord.lat, playerCoord.lng, radarRadiusMeters, radarActive]);

  // Center map smoothly when city or active area anchor changes (skip initial mount)
  useEffect(() => {
    if (isInitialAnchorRef.current) {
      isInitialAnchorRef.current = false;
      return;
    }
    const map = mapRef.current;
    if (!map || !isValidCoord(playerCoord.lat, playerCoord.lng)) return;
    prevCoordRef.current = { lat: playerCoord.lat, lng: playerCoord.lng };
    safeFlyTo(map, playerCoord.lat, playerCoord.lng, 17, 0.55);
  }, [city.id, activeAreaLabel]);

  // Draw live dashed golden walking route line from player marker to selected unclaimed chest
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!activeEntry || activeEntry.claimed) {
      if (routeLineRef.current) {
        map.removeLayer(routeLineRef.current);
        routeLineRef.current = null;
      }
      return;
    }

    const latLngs: [number, number][] = [
      [playerCoord.lat, playerCoord.lng],
      [activeEntry.box.lat, activeEntry.box.lng],
    ];

    if (!routeLineRef.current) {
      routeLineRef.current = L.polyline(latLngs, {
        color: activeEntry.inClaimZone ? '#10B981' : '#F0B429',
        weight: 3,
        opacity: 0.9,
        dashArray: '8 8',
      }).addTo(map);
    } else {
      routeLineRef.current.setLatLngs(latLngs);
      routeLineRef.current.setStyle({
        color: activeEntry.inClaimZone ? '#10B981' : '#F0B429',
      });
    }
  }, [activeEntry, playerCoord.lat, playerCoord.lng]);

  // Render treasure box pins with interactive popups
  useEffect(() => {
    const layer = markersLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    markerMapRef.current.clear();

    for (const entry of enrichedBoxes) {
      const { box, claimed, inClaimZone, inRadar } = entry;
      const isSelected = activeEntry?.box.id === box.id;

      const borderColor = claimed
        ? 'rgba(148,168,173,0.4)'
        : box.tier === 'vip'
          ? '#2DD4BF'
          : box.tier === 'golden'
            ? '#F0B429'
            : '#D97706';

      const chestSrc =
        box.tier === 'vip'
          ? ASSETS.vipChest
          : box.tier === 'golden'
            ? ASSETS.goldenChest
            : ASSETS.bronzeChest;

      const size = isSelected ? 52 : 44;
      const opacity = claimed ? 0.5 : inRadar || radarActive ? 1 : 0.78;
      const ring =
        inClaimZone && !claimed
          ? '0 0 0 3px rgba(16,185,129,0.65), 0 10px 20px rgba(0,0,0,0.45)'
          : '0 8px 18px rgba(0,0,0,0.45)';

      const icon = L.divIcon({
        className: 'lootogali-chest-marker',
        html: `
          <div style="width:${size}px;height:${size}px;border-radius:14px;overflow:hidden;border:2px solid ${borderColor};background:#0F1E22;box-shadow:${ring};opacity:${opacity};position:relative;cursor:pointer;">
            <img src="${chestSrc}" alt="${box.tier}" style="width:100%;height:100%;object-fit:cover;display:block;" />
            ${claimed ? '<div style="position:absolute;inset:0;background:rgba(11,21,24,0.68);display:flex;align-items:center;justify-content:center;color:#94A8AD;font-size:10px;font-weight:700;">OK</div>' : ''}
          </div>
        `,
        iconSize: [size, size],
        iconAnchor: [size / 2, size / 2],
      });

      const marker = L.marker([box.lat, box.lng], {
        icon,
        zIndexOffset: isSelected ? 400 : 100,
      });

      marker.bindPopup(() => buildBoxPopupNode(entry), {
        className: 'lootogali-popup',
        offset: [0, -size / 2 + 4],
        maxWidth: 260,
      });

      marker.on('click', () => {
        sfx.tap();
        onSelectBox(box);
        safeFlyTo(mapRef.current, box.lat, box.lng, 19, 0.45);
        marker.openPopup();
      });

      marker.addTo(layer);
      markerMapRef.current.set(box.id, marker);
    }
  }, [enrichedBoxes, activeEntry?.box.id, radarActive, onSelectBox, buildBoxPopupNode]);

  const handleRadarClick = () => {
    sfx.radarPing();
    setPulseKey((k) => k + 1);
    onTriggerRadar();
    safeFlyTo(mapRef.current, playerCoord.lat, playerCoord.lng, 17, 0.4);
  };

  const handleCenterPlayer = () => {
    sfx.tap();
    safeFlyTo(mapRef.current, playerCoord.lat, playerCoord.lng, 18, 0.4);
  };

  const handleZoomIn = () => {
    sfx.tap();
    const map = mapRef.current;
    if (!map) return;
    const next = Math.min(21, Math.round(map.getZoom()) + 1);
    map.setZoom(next, { animate: true });
    setZoomLevel(next);
  };

  const handleZoomOut = () => {
    sfx.tap();
    const map = mapRef.current;
    if (!map) return;
    const next = Math.max(3, Math.round(map.getZoom()) - 1);
    map.setZoom(next, { animate: true });
    setZoomLevel(next);
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) return;
    sfx.tap();
    setSearching(true);
    setSearchError(null);
    setShowSearchResults(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&addressdetails=0&q=${encodeURIComponent(q)}`,
        {
          headers: {
            Accept: 'application/json',
          },
        },
      );
      if (!res.ok) throw new Error('Search unavailable');
      const data = (await res.json()) as NominatimResult[];
      setSearchResults(data);
      if (data.length === 0) {
        setSearchError(lang === 'ur' ? 'Koi gali ya area nahi mila.' : 'No street or area matched.');
      }
    } catch {
      setSearchResults([]);
      setSearchError(
        lang === 'ur' ? 'Search server busy hai, dobara try karein.' : 'Search temporarily unavailable.',
      );
    } finally {
      setSearching(false);
    }
  };

  const handlePickSearchResult = (item: NominatimResult) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const shortLabel = item.display_name.split(',').slice(0, 2).join(', ');
    setSearchQuery(shortLabel);
    setShowSearchResults(false);
    setSearchResults([]);
    onSelectSearchedLocation(lat, lng, item.display_name);
    safeFlyTo(mapRef.current, lat, lng, 17, 0.6);
  };

  const walkMinutes = activeEntry ? Math.max(1, Math.round(activeEntry.dist / 80)) : 1;

  // ~35 meters per walk arrow tap so map motion is unmistakable
  const stepAmount = 0.00032;

  const triggerStep = (dLat: number, dLng: number) => {
    setStepCountLocal((c) => c + 1);
    onStepMove(dLat, dLng);
  };

  const mapStyleClass =
    mapStyle === 'satellite'
      ? 'map-style-satellite'
      : mapStyle === 'light'
        ? 'map-style-light'
        : 'map-style-dark';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 h-full">
      {/* Main Interactive Map Stage (isolated stacking context prevents overlapping header or bottom nav) */}
      <div
        className={`lg:col-span-8 isolate relative z-0 rounded-2xl overflow-hidden border border-white/10 bg-[#0B1518] h-[calc(100svh-12.5rem)] min-h-[380px] max-h-[520px] lg:h-[620px] lg:max-h-none ${mapStyleClass}`}
      >
        {/* Subtle fallback grid underneath OSM/Satellite tiles */}
        <div
          className="absolute inset-0 pointer-events-none opacity-20"
          style={{
            backgroundImage:
              'linear-gradient(to right, rgba(16,185,129,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(16,185,129,0.18) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />

        <div ref={mapElRef} className="absolute inset-0 z-0 h-full w-full" />

        {/* Radar wave sweep overlay */}
        {pulseKey > 0 && (
          <div
            key={pulseKey}
            className="pointer-events-none absolute top-1/2 left-1/2 w-[320px] h-[320px] rounded-full border-2 border-[#F0B429]/75 bg-[#10B981]/12 animate-radar-sweep z-[400]"
          />
        )}

        {/* Top Bar Inside Map: City Switcher + Live GPS Toggle + Global Street/Gali Search */}
        <div className="absolute top-3 left-3 right-3 z-[510] flex flex-col gap-2 pointer-events-none">
          <div className="flex flex-wrap items-center gap-2 pointer-events-auto">
            <select
              aria-label="Select city"
              value={city.id}
              onChange={(e) => {
                const found = CITY_PRESETS.find((c) => c.id === e.target.value);
                if (found) onChangeCity(found);
              }}
              className="h-9 px-2.5 rounded-xl bg-[#0F1E22]/94 backdrop-blur-md border border-white/14 text-xs font-semibold text-[#F4F1EA] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F0B429]"
            >
              {CITY_PRESETS.map((c) => (
                <option key={c.id} value={c.id} className="bg-[#0F1E22]">
                  {c.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onRequestRealGps}
              className={`h-9 px-2.5 rounded-xl backdrop-blur-md border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                gpsWatching || gpsMode === 'real'
                  ? 'bg-emerald-500/28 border-emerald-400/60 text-emerald-100'
                  : 'bg-[#0F1E22]/94 border-white/14 text-[#F4F1EA] hover:border-[#F0B429]/50'
              }`}
            >
              {gpsWatching ? (
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                </span>
              ) : (
                <Navigation className="w-3.5 h-3.5 shrink-0" />
              )}
              {gpsWatching ? 'Live ON' : 'Live GPS'}
            </button>

            {isAdminDropMode && (
              <div className="h-9 px-3 rounded-xl bg-amber-500/95 text-[#0B1518] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                <Sparkles className="w-3.5 h-3.5" />
                {lang === 'ur' ? 'Map par click kar ke box rakhein' : 'Click map to drop box'}
              </div>
            )}
          </div>

          {/* Search ANY street, gali, mohalla, area, or city worldwide */}
          <form
            onSubmit={(e) => void handleSearchSubmit(e)}
            className="relative max-w-sm pointer-events-auto"
          >
            <div className="flex items-center h-9 rounded-xl bg-[#0F1E22]/94 backdrop-blur-md border border-white/14 px-2.5 gap-1.5 focus-within:border-[#F0B429]/70">
              <Search className="w-3.5 h-3.5 text-[#F0B429] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  lang === 'ur'
                    ? 'Gali, area, chowk ya shehar likhein...'
                    : 'Search street, area, or city...'
                }
                className="flex-1 bg-transparent text-xs text-[#F4F1EA] placeholder:text-[#94A8AD] focus:outline-none min-w-0"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchResults([]);
                    setShowSearchResults(false);
                    setSearchError(null);
                  }}
                  className="text-[#94A8AD] hover:text-[#F4F1EA] p-0.5"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="submit"
                disabled={searching}
                className="px-2 py-1 rounded-lg bg-[#F0B429] text-[#0B1518] text-[11px] font-bold shrink-0"
              >
                {searching ? <Loader2 className="w-3 h-3 animate-spin" /> : lang === 'ur' ? 'Dhoondein' : 'Go'}
              </button>
            </div>

            {showSearchResults && (
              <div className="mt-1.5 rounded-xl bg-[#0F1E22]/98 backdrop-blur-md border border-white/14 shadow-2xl overflow-hidden max-h-48 overflow-y-auto">
                {searching && (
                  <div className="px-3 py-2.5 text-xs text-[#94A8AD]">
                    {lang === 'ur' ? 'Location talaash ho rahi hai...' : 'Searching places...'}
                  </div>
                )}
                {!searching && searchError && (
                  <div className="px-3 py-2.5 text-xs text-amber-200">{searchError}</div>
                )}
                {!searching &&
                  searchResults.map((item) => (
                    <button
                      key={item.place_id}
                      type="button"
                      onClick={() => handlePickSearchResult(item)}
                      className="w-full text-left px-3 py-2 text-xs text-[#F4F1EA] hover:bg-white/10 border-b border-white/6 last:border-b-0 flex items-start gap-2"
                    >
                      <MapPin className="w-3.5 h-3.5 text-[#F0B429] shrink-0 mt-0.5" />
                      <span className="line-clamp-2 leading-snug">{item.display_name}</span>
                    </button>
                  ))}
              </div>
            )}
          </form>

          {/* GPS Feedback Bar */}
          {gpsMessage && (
            <div className="pointer-events-auto self-start max-w-xs px-3 py-1.5 rounded-xl bg-[#0F1E22]/94 backdrop-blur-md border border-amber-400/40 text-[11px] text-amber-200">
              {gpsMessage}
            </div>
          )}

          {/* Live Walking Route Summary Pill (Where you are -> Target Box + Walking Time) */}
          {activeEntry && !activeEntry.claimed && !showSearchResults && (
            <button
              type="button"
              onClick={() => focusBoxOnMap(activeEntry.box)}
              className="pointer-events-auto self-start max-w-[calc(100%-8px)] px-2.5 py-1.5 rounded-xl bg-[#0F1E22]/92 backdrop-blur-md border border-[#F0B429]/35 text-[11px] text-[#F4F1EA] inline-flex items-center gap-1.5 shadow-lg"
            >
              <MapPin
                className={`w-3.5 h-3.5 shrink-0 ${activeEntry.inClaimZone ? 'text-emerald-400' : 'text-[#F0B429]'}`}
              />
              <span className="truncate font-semibold max-w-[145px] sm:max-w-[220px]">
                {activeEntry.box.title}
              </span>
              <span className="text-[#94A8AD]">·</span>
              <span
                className={`font-mono font-bold tabular-nums whitespace-nowrap ${
                  activeEntry.inClaimZone ? 'text-emerald-400' : 'text-[#F0B429]'
                }`}
              >
                {formatDistance(activeEntry.dist)}
              </span>
              <span className="text-[#94A8AD] whitespace-nowrap">
                (~{walkMinutes}m {lang === 'ur' ? 'paidl' : 'walk'})
              </span>
            </button>
          )}
        </div>

        {/* Bottom-left Sleek Real-Map Zoom / Recenter Controls (+ optional Walk popover) */}
        <div className="absolute bottom-6 left-3 z-[500] flex items-end gap-2">
          <div className="flex flex-col rounded-2xl bg-[#0F1E22]/92 backdrop-blur-md border border-white/14 shadow-xl overflow-hidden">
            <button
              type="button"
              aria-label="Zoom in"
              onClick={handleZoomIn}
              className="w-10 h-10 hover:bg-white/10 active:bg-[#F0B429] active:text-[#0B1518] flex items-center justify-center text-[#F4F1EA] border-b border-white/10 transition-colors"
            >
              <Plus className="w-4 h-4" />
            </button>
            <div className="h-6 bg-[#0B1518]/60 flex items-center justify-center font-mono text-[10px] font-semibold text-[#94A8AD] border-b border-white/10 tabular-nums select-none">
              {zoomLevel}x
            </div>
            <button
              type="button"
              aria-label="Zoom out"
              onClick={handleZoomOut}
              className="w-10 h-10 hover:bg-white/10 active:bg-[#F0B429] active:text-[#0B1518] flex items-center justify-center text-[#F4F1EA] border-b border-white/10 transition-colors"
            >
              <Minus className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Recenter on my location"
              title="Recenter"
              onClick={handleCenterPlayer}
              className="w-10 h-10 hover:bg-emerald-500/20 flex items-center justify-center text-emerald-300 border-b border-white/10 transition-colors"
            >
              <Crosshair className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Toggle Walk Simulator"
              title={lang === 'ur' ? 'Walk Pad' : 'Walk Simulator'}
              onClick={() => {
                sfx.tap();
                setShowSimPad((s) => !s);
              }}
              className={`w-10 h-10 flex items-center justify-center transition-colors ${
                showSimPad
                  ? 'bg-[#F0B429] text-[#0B1518]'
                  : 'text-[#F0B429] hover:bg-white/10'
              }`}
            >
              <Footprints className="w-4 h-4" />
            </button>
          </div>

          {showSimPad && (
            <div className="p-2 rounded-2xl bg-[#0F1E22]/94 backdrop-blur-md border border-white/14 shadow-2xl">
              <div className="flex items-center justify-between gap-2 mb-1 px-0.5">
                <span className="text-[10px] font-semibold text-[#F0B429] font-mono tabular-nums">
                  {stepCountLocal} steps
                </span>
                <button
                  type="button"
                  onClick={() => setShowSimPad(false)}
                  className="text-[10px] text-[#94A8AD] hover:text-[#F4F1EA]"
                >
                  ×
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1">
                <div />
                <button
                  type="button"
                  aria-label="Walk North"
                  onClick={() => triggerStep(stepAmount, 0)}
                  className="w-8 h-8 rounded-lg bg-[#172B31] hover:bg-[#1E3A42] active:bg-[#F0B429] active:text-[#0B1518] flex items-center justify-center text-[#F4F1EA]"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <div />
                <button
                  type="button"
                  aria-label="Walk West"
                  onClick={() => triggerStep(0, -stepAmount)}
                  className="w-8 h-8 rounded-lg bg-[#172B31] hover:bg-[#1E3A42] active:bg-[#F0B429] active:text-[#0B1518] flex items-center justify-center text-[#F4F1EA]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Center on Player"
                  onClick={handleCenterPlayer}
                  className="w-8 h-8 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Walk East"
                  onClick={() => triggerStep(0, stepAmount)}
                  className="w-8 h-8 rounded-lg bg-[#172B31] hover:bg-[#1E3A42] active:bg-[#F0B429] active:text-[#0B1518] flex items-center justify-center text-[#F4F1EA]"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <div />
                <button
                  type="button"
                  aria-label="Walk South"
                  onClick={() => triggerStep(-stepAmount, 0)}
                  className="w-8 h-8 rounded-lg bg-[#172B31] hover:bg-[#1E3A42] active:bg-[#F0B429] active:text-[#0B1518] flex items-center justify-center text-[#F4F1EA]"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <div />
              </div>
            </div>
          )}
        </div>

        {/* Bottom-right Compact Map Layer Switcher directly ABOVE Radar button */}
        <div className="absolute bottom-6 right-3 z-[500] flex flex-col items-end gap-2">
          <div className="flex flex-col items-end gap-1.5">
            {showLayerMenu && (
              <div className="p-1 rounded-xl bg-[#0F1E22]/96 backdrop-blur-md border border-white/14 shadow-2xl flex items-center gap-1">
                {([
                  ['dark', 'Dark'],
                  ['light', 'Map'],
                  ['satellite', 'Sat'],
                ] as const).map(([style, label]) => (
                  <button
                    key={style}
                    type="button"
                    onClick={() => {
                      sfx.tap();
                      setMapStyle(style);
                      setShowLayerMenu(false);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors ${
                      mapStyle === style
                        ? 'bg-[#F0B429] text-[#0B1518]'
                        : 'text-[#D6E0E3] hover:bg-white/10'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              aria-label="Change map style"
              onClick={() => {
                sfx.tap();
                setShowLayerMenu((s) => !s);
              }}
              className={`h-9 px-2.5 rounded-xl backdrop-blur-md border text-[11px] font-bold inline-flex items-center gap-1.5 shadow-lg transition-colors ${
                showLayerMenu
                  ? 'bg-[#1A333B] border-[#F0B429]/60 text-[#F0B429]'
                  : 'bg-[#0F1E22]/92 border-white/14 text-[#F4F1EA] hover:border-[#F0B429]/50'
              }`}
            >
              <Layers className="w-3.5 h-3.5 text-[#F0B429]" />
              <span className="capitalize">
                {mapStyle === 'satellite' ? 'Sat' : mapStyle === 'light' ? 'Map' : 'Dark'}
              </span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleRadarClick}
            className="h-11 sm:h-12 px-3.5 sm:px-4 rounded-2xl bg-[#F0B429] hover:bg-[#F5C54E] active:scale-[0.98] text-[#0B1518] font-bold text-xs sm:text-sm shadow-lg shadow-amber-500/25 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-transform"
          >
            <Radar className="w-4 h-4" />
            {lang === 'ur' ? `Radar (${formatDistance(radarRadiusMeters)})` : `Scan ${formatDistance(radarRadiusMeters)}`}
          </button>
        </div>
      </div>

      {/* Contextual Side Drawer: Active Box + Nearby Drops */}
      <div className="lg:col-span-4 flex flex-col gap-4">
        {activeEntry ? (
          <div className="rounded-2xl bg-[#122126] border border-white/10 p-4 space-y-4">
            <div className="flex items-start gap-3.5">
              <ChestImage tier={activeEntry.box.tier} className="w-16 h-16 border border-white/10" />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="text-xs text-[#94A8AD] flex items-center gap-1.5">
                  <span className="capitalize font-medium text-[#F0B429]">
                    {activeEntry.box.tier === 'vip'
                      ? 'Sponsor VIP'
                      : activeEntry.box.tier === 'golden'
                        ? 'Golden Box'
                        : 'Bronze Box'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {activeEntry.box.roundType === 'warmup'
                      ? 'Round 1'
                      : activeEntry.box.roundType === 'riddle'
                        ? 'Round 2'
                        : 'Mega Boss'}
                  </span>
                </div>
                <h3 className="font-display text-lg font-bold text-[#F4F1EA] leading-snug truncate">
                  {activeEntry.box.title}
                </h3>
                <p className="text-xs text-[#94A8AD] line-clamp-2">{activeEntry.box.description}</p>
              </div>
            </div>

            {/* Exact Area / Shop / GPS Location Details */}
            <div className="p-2.5 rounded-xl bg-[#0B1518] border border-white/8 text-xs space-y-1">
              <div className="flex items-center gap-1.5 text-[#D6E0E3]">
                <MapPin className="w-3.5 h-3.5 text-[#F0B429] shrink-0" />
                <span className="truncate font-medium">
                  {activeEntry.box.areaName || `${activeEntry.box.title}, ${activeEntry.box.city}`}
                </span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#94A8AD] font-mono tabular-nums">
                <span>
                  {activeEntry.box.lat.toFixed(5)}, {activeEntry.box.lng.toFixed(5)}
                </span>
                <button
                  type="button"
                  onClick={() => focusBoxOnMap(activeEntry.box)}
                  className="text-[#F0B429] hover:underline font-sans font-semibold"
                >
                  {lang === 'ur' ? 'Zoom Map' : 'Zoom Pin'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1 border-t border-white/8 text-sm">
              <div>
                <div className="text-[11px] text-[#94A8AD]">{lang === 'ur' ? 'Inaam' : 'Reward'}</div>
                <div className="font-mono font-semibold text-[#F0B429] tabular-nums">
                  {activeEntry.box.coinReward} Coins
                </div>
                {activeEntry.box.voucherBonus && (
                  <div className="text-[11px] text-emerald-300 mt-0.5 truncate">
                    + {activeEntry.box.voucherBonus}
                  </div>
                )}
              </div>
              <div>
                <div className="text-[11px] text-[#94A8AD]">{lang === 'ur' ? 'Fasla' : 'Distance'}</div>
                <div
                  className={`font-mono font-semibold tabular-nums ${
                    activeEntry.inClaimZone ? 'text-emerald-400' : 'text-[#F4F1EA]'
                  }`}
                >
                  {formatDistance(activeEntry.dist)}
                </div>
                <div className="text-[11px] text-[#94A8AD]">
                  {activeEntry.inClaimZone
                    ? lang === 'ur'
                      ? 'Unlock range mein'
                      : 'Within 35m lock'
                    : lang === 'ur'
                      ? '35m ke andar jayein'
                      : 'Move inside 35m'}
                </div>
              </div>
            </div>

            {activeEntry.claimed ? (
              <div className="w-full h-11 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-[#94A8AD] flex items-center justify-center">
                {lang === 'ur' ? 'Yeh box aap pehle loot chuke hain' : 'Already claimed (single-use lock)'}
              </div>
            ) : !isSignedIn ? (
              <button
                type="button"
                onClick={onRequireSignIn}
                className="w-full h-11 rounded-xl bg-[#F0B429] hover:bg-[#F5C54E] text-[#0B1518] font-bold text-sm transition-colors whitespace-nowrap"
              >
                {lang === 'ur' ? 'Khazana Kholne Ke Liye Sign In' : 'Sign In to Unlock Chest'}
              </button>
            ) : activeEntry.inClaimZone ? (
              <button
                type="button"
                onClick={() => onOpenClaim(activeEntry.box, activeEntry.dist)}
                className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#0B1518] font-bold text-sm transition-colors whitespace-nowrap"
              >
                {lang === 'ur' ? 'Box Kholein & Coins Lein' : 'Unlock Chest Now'}
              </button>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onWalkTowardBox(activeEntry.box)}
                  className="h-11 px-3 rounded-xl bg-[#1A333B] hover:bg-[#22414B] text-[#F4F1EA] font-semibold text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Footprints className="w-4 h-4 text-[#F0B429]" />
                  {lang === 'ur' ? 'Qareeb Chalein' : 'Step Closer'}
                </button>
                <div className="h-11 px-3 rounded-xl bg-white/5 border border-white/8 text-[#94A8AD] text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap">
                  <Lock className="w-3.5 h-3.5" />
                  GPS Locked
                </div>
              </div>
            )}

            {activeEntry.box.sponsorName && (
              <div className="text-[11px] text-[#94A8AD] pt-1 border-t border-white/6 flex items-center justify-between gap-2">
                <span className="truncate">{activeEntry.box.sponsorName}</span>
                {onTriggerTeleportTest && isSignedIn && (
                  <button
                    type="button"
                    onClick={onTriggerTeleportTest}
                    className="text-amber-300/90 hover:text-amber-200 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
                    title="Test GPS anti-cheat alert"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    {lang === 'ur' ? 'Test Anti-Cheat' : 'Test Spoof'}
                  </button>
                )}
              </div>
            )}
          </div>
        ) : null}

        {/* Nearby Boxes List */}
        <div className="rounded-2xl bg-[#122126] border border-white/10 p-4 flex-1 flex flex-col min-h-[200px]">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-display text-sm font-bold text-[#F4F1EA]">
              {lang === 'ur' ? 'Qareebi Khazane' : 'Nearby Treasure Drops'}
            </h4>
            <span className="text-xs font-mono text-[#94A8AD] tabular-nums">
              {enrichedBoxes.filter((b) => !b.claimed).length} {lang === 'ur' ? 'baqi' : 'open'}
            </span>
          </div>

          <div className="space-y-1.5 overflow-y-auto max-h-[300px] pr-1">
            {enrichedBoxes.map(({ box, dist, claimed, inClaimZone }) => {
              const isSelected = activeEntry?.box.id === box.id;
              return (
                <button
                  key={box.id}
                  type="button"
                  onClick={() => {
                    sfx.tap();
                    onSelectBox(box);
                    focusBoxOnMap(box);
                  }}
                  className={`w-full text-left p-2.5 rounded-xl flex items-center gap-3 transition-colors border ${
                    isSelected
                      ? 'bg-[#1A3138] border-[#F0B429]/50'
                      : 'bg-transparent border-transparent hover:bg-white/[0.04]'
                  }`}
                >
                  <ChestImage tier={box.tier} className="w-11 h-11" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-[#F4F1EA] truncate">{box.title}</div>
                    <div className="text-[11px] text-[#94A8AD] truncate">{box.sponsorName}</div>
                    <div className="text-xs text-[#94A8AD] flex items-center gap-1.5 mt-0.5">
                      <span className="font-mono text-[#F0B429] tabular-nums">{box.coinReward}c</span>
                      <span aria-hidden="true">·</span>
                      <span className={inClaimZone && !claimed ? 'text-emerald-400 font-medium' : ''}>
                        {formatDistance(dist)}
                      </span>
                      {claimed && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Opened</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
