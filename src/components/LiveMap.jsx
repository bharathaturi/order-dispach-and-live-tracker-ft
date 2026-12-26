import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

function createIcon(className, label) {
  return L.divIcon({
    className: '',
    html: `<div class="map-pin ${className}">${label}</div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16],
  });
}

/**
 * Reusable interactive Leaflet map (zero API key required — OpenStreetMap / CARTO tiles).
 * Props:
 *  - center: { lat, lng }
 *  - zoom: number
 *  - markers: Array<{ id, lat, lng, kind: 'restaurant'|'dropoff'|'rider'|'rider-busy'|'rider-offline', label, popup }>
 *  - polylines: Array<{ id, positions: [[lat,lng],...], color, dashed }>
 *  - onClick: ({ lat, lng }) => void
 *  - tall: boolean
 *  - hideLeafletAttribution: boolean
 */
export function LiveMap({ center = { lat: 12.9716, lng: 77.5946 }, zoom = 14, markers = [], polylines = [], onClick, tall = false, hideLeafletAttribution = false }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);
  const fittedKeyRef = useRef('');
  const onClickRef = useRef(onClick);
  onClickRef.current = onClick;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: [center.lat, center.lng],
      zoom,
      zoomControl: true,
    });
    if (hideLeafletAttribution) {
      map.attributionControl.setPrefix(false);
    }
    L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 19,
    }).addTo(map);
    const group = L.layerGroup().addTo(map);
    map.on('click', (e) => {
      if (onClickRef.current) {
        onClickRef.current({ lat: Number(e.latlng.lat.toFixed(6)), lng: Number(e.latlng.lng.toFixed(6)) });
      }
    });
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const bounds = [];

    for (const line of polylines) {
      if (!line.positions || line.positions.length < 2) continue;
      L.polyline(line.positions, {
        color: line.color || '#e23744',
        weight: 3.5,
        opacity: 0.85,
        dashArray: line.dashed ? '7 8' : undefined,
      }).addTo(group);
    }

    for (const m of markers) {
      if (m.lat == null || m.lng == null) continue;
      const iconSpec = {
        restaurant: ['pin-restaurant', '🍽'],
        dropoff: ['pin-dropoff', '📍'],
        rider: ['pin-rider', '🛵'],
        'rider-busy': ['pin-rider-busy', '🛵'],
        'rider-offline': ['pin-rider-offline', '•'],
      }[m.kind] || ['pin-dropoff', m.label || '•'];

      const marker = L.marker([m.lat, m.lng], {
        icon: createIcon(iconSpec[0], m.label || iconSpec[1]),
      }).addTo(group);
      if (m.popup) {
        marker.bindPopup(m.popup);
      }
      bounds.push([m.lat, m.lng]);
    }

    // Fit bounds only when the set of static marker IDs changes, so moving riders don't hijack zoom
    const fitKey = markers.map((m) => m.id).sort().join('|');
    if (bounds.length >= 2 && fitKey && fitKey !== fittedKeyRef.current) {
      fittedKeyRef.current = fitKey;
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
    } else if (bounds.length === 1 && fitKey && fitKey !== fittedKeyRef.current) {
      fittedKeyRef.current = fitKey;
      map.setView(bounds[0], zoom);
    }
  }, [markers, polylines, zoom]);

  return <div ref={containerRef} className={`map-box ${tall ? 'tall' : ''}`} />;
}
