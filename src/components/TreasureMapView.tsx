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
  Lock,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Radar,
  ShieldAlert,
  Sparkles,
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
  playerCoord: GeoCoord;
  onStepMove: (dLat: number, dLng: number) => void;
  onRequestRealGps: () => void;
  gpsMode: 'sim' | 'real';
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

const TILE_CONFIG: Record<MapStyle, { url: string; attribution: string; maxZoom: number }> = {
  dark: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap',
    maxZoom: 19,
  },
  light: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap',
    maxZoom: 19,
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
    maxZoom: 19,
  },
};

export function TreasureMapView({
  lang,
  city,
  onChangeCity,
  playerCoord,
  onStepMove,
  onRequestRealGps,
  gpsMode,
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
  const prevCoordRef = useRef<{ lat: number; lng: number }>({
    lat: playerCoord.lat,
    lng: playerCoord.lng,
  });

  const [pulseKey, setPulseKey] = useState(0);
  const [showSimPad, setShowSimPad] = useState(false);
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [mapStyle, setMapStyle] = useState<MapStyle>('dark');
  const [stepCountLocal, setStepCountLocal] = useState(0);
  const [zoomLevel, setZoomLevel] = useState(16);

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
    map.flyTo([box.lat, box.lng], 18, { duration: 0.45 });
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

    const map = L.map(mapElRef.current, {
      center: [playerCoord.lat, playerCoord.lng],
      zoom: 16,
      zoomControl: false,
      attributionControl: true,
    });

    map.on('zoomend', () => {
      setZoomLevel(map.getZoom());
    });

    const cfg = TILE_CONFIG.dark;
    tileLayerRef.current = L.tileLayer(cfg.url, {
      maxZoom: cfg.maxZoom,
      attribution: cfg.attribution,
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 180);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      markersLayerRef.current = null;
      markerMapRef.current.clear();
      playerMarkerRef.current = null;
      radarCircleRef.current = null;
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
      Math.abs(playerCoord.lat - prevCoordRef.current.lat) > 0.00001 ||
      Math.abs(playerCoord.lng - prevCoordRef.current.lng) > 0.00001;
    if (moved) {
      prevCoordRef.current = { lat: playerCoord.lat, lng: playerCoord.lng };
      map.panTo([playerCoord.lat, playerCoord.lng], { animate: true, duration: 0.3 });
    }
  }, [playerCoord.lat, playerCoord.lng, radarRadiusMeters, radarActive]);

  // Center map gently when city changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    prevCoordRef.current = { lat: playerCoord.lat, lng: playerCoord.lng };
    map.flyTo([playerCoord.lat, playerCoord.lng], 16, { duration: 0.55 });
  }, [city.id]);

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
        mapRef.current?.flyTo([box.lat, box.lng], 18, { duration: 0.45 });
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
    mapRef.current?.flyTo([playerCoord.lat, playerCoord.lng], 16, { duration: 0.4 });
  };

  const handleCenterPlayer = () => {
    sfx.tap();
    mapRef.current?.flyTo([playerCoord.lat, playerCoord.lng], 17, { duration: 0.4 });
  };

  const handleZoomIn = () => {
    sfx.tap();
    mapRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    sfx.tap();
    mapRef.current?.zoomOut();
  };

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
      {/* Main Interactive Map Stage */}
      <div
        className={`lg:col-span-8 relative rounded-2xl overflow-hidden border border-white/10 bg-[#0B1518] min-h-[440px] sm:min-h-[500px] lg:min-h-[620px] ${mapStyleClass}`}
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

        {/* Top-left City Switcher & GPS Control */}
        <div className="absolute top-3 left-3 z-[500] flex flex-wrap items-center gap-2 max-w-[calc(100%-24px)]">
          <select
            aria-label="Select city"
            value={city.id}
            onChange={(e) => {
              const found = CITY_PRESETS.find((c) => c.id === e.target.value);
              if (found) onChangeCity(found);
            }}
            className="h-9 px-2.5 rounded-xl bg-[#0F1E22]/92 backdrop-blur-md border border-white/14 text-xs font-semibold text-[#F4F1EA] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F0B429]"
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
              gpsMode === 'real'
                ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200'
                : 'bg-[#0F1E22]/92 border-white/14 text-[#F4F1EA] hover:border-[#F0B429]/50'
            }`}
          >
            <Navigation className="w-3.5 h-3.5" />
            {gpsMode === 'real' ? 'Live GPS' : lang === 'ur' ? 'GPS Chalu' : 'GPS'}
          </button>

          {isAdminDropMode && (
            <div className="h-9 px-3 rounded-xl bg-amber-500/95 text-[#0B1518] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
              {lang === 'ur' ? 'Map par click kar ke box rakhein' : 'Click map to drop box'}
            </div>
          )}
        </div>

        {/* GPS Feedback Bar */}
        {gpsMessage && (
          <div className="absolute top-14 left-3 right-3 sm:right-auto sm:max-w-xs z-[500] px-3 py-2 rounded-xl bg-[#0F1E22]/94 backdrop-blur-md border border-amber-400/40 text-xs text-amber-200">
            {gpsMessage}
          </div>
        )}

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
