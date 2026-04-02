/**
 * src/components/map/PotholeMap.jsx
 * -----------------------------------
 * The main Google Maps component.
 *
 * How markers work:
 *   - One <Marker> per pothole, positioned at [lat, lng]
 *   - Icon colour = pothole status (via STATUS_CONFIG)
 *   - Clicking a marker opens an <InfoWindow> with image + quick details
 *   - Socket.io events update the potholes array → markers re-render instantly
 *
 * Dark map style:
 *   We apply a custom JSON style to match the dashboard's dark theme.
 *   Generated from: https://mapstyle.withgoogle.com
 */
import { useCallback, useRef, useState } from "react";
import {
  GoogleMap,
  Marker,
  InfoWindow,
  useJsApiLoader,
} from "@react-google-maps/api";
import { statusColor, statusLabel } from "../../utils/status";

// ── Dark map style ────────────────────────────────────────────────────────
const DARK_STYLE = [
  { elementType: "geometry",            stylers: [{ color: "#0f172a" }] },
  { elementType: "labels.text.stroke",  stylers: [{ color: "#0f172a" }] },
  { elementType: "labels.text.fill",    stylers: [{ color: "#475569" }] },
  { featureType: "road",                elementType: "geometry",           stylers: [{ color: "#1e293b" }] },
  { featureType: "road",                elementType: "geometry.stroke",    stylers: [{ color: "#334155" }] },
  { featureType: "road",                elementType: "labels.text.fill",   stylers: [{ color: "#64748b" }] },
  { featureType: "water",               elementType: "geometry",           stylers: [{ color: "#0a0f1e" }] },
  { featureType: "poi",                 elementType: "all",                stylers: [{ visibility: "off" }] },
  { featureType: "transit",             elementType: "all",                stylers: [{ visibility: "off" }] },
  { featureType: "administrative",      elementType: "geometry.stroke",    stylers: [{ color: "#1e293b" }] },
  { featureType: "administrative.land_parcel", elementType: "labels",     stylers: [{ visibility: "off" }] },
];

const MAP_OPTIONS = {
  styles:            DARK_STYLE,
  disableDefaultUI:  false,
  zoomControl:       true,
  streetViewControl: false,
  mapTypeControl:    false,
  fullscreenControl: true,
};

const CENTER  = { lat: 19.0760, lng: 72.8777 }; // Mumbai

/**
 * makeMarkerIcon
 * Returns a Google Maps SVG icon for a pothole marker.
 * The colour is derived from the pothole's status.
 */
function makeMarkerIcon(color, isNew = false) {
  const size = isNew ? 18 : 14;
  return {
    url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="${size*2}" height="${size*2}" viewBox="0 0 ${size*2} ${size*2}">
        <circle cx="${size}" cy="${size}" r="${size - 2}" fill="${color}" opacity="0.25"/>
        <circle cx="${size}" cy="${size}" r="${size / 2}" fill="${color}" stroke="white" stroke-width="1.5"/>
      </svg>
    `)}`,
    scaledSize: { width: size * 2, height: size * 2 },
    anchor:     { x: size,         y: size },
  };
}

export default function PotholeMap({ potholes, newestId, onMarkerClick }) {
  const [selected, setSelected] = useState(null);
  const mapRef = useRef(null);

  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: import.meta.env.VITE_GOOGLE_MAPS_KEY || "",
    libraries: ["places"],
  });

  const onMapLoad = useCallback((map) => { mapRef.current = map; }, []);

  if (loadError) return (
    <div className="w-full h-full flex items-center justify-center bg-surface-800 rounded-2xl">
      <div className="text-center">
        <p className="text-red-400 font-semibold">Map failed to load</p>
        <p className="text-slate-500 text-sm mt-1">Check your VITE_GOOGLE_MAPS_KEY in .env</p>
      </div>
    </div>
  );

  if (!isLoaded) return (
    <div className="w-full h-full flex items-center justify-center bg-surface-800 rounded-2xl">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 border-2 border-brand border-t-transparent rounded-full animate-spin" />
        <p className="text-slate-400 text-sm">Loading map…</p>
      </div>
    </div>
  );

  return (
    <GoogleMap
      mapContainerClassName="w-full h-full rounded-2xl overflow-hidden"
      center={CENTER}
      zoom={12}
      options={MAP_OPTIONS}
      onLoad={onMapLoad}
    >
      {/* ── One marker per pothole ────────────────────────────────── */}
      {potholes.map((p) => {
        const [lng, lat] = p.location.coordinates;
        const isNew  = p._id === newestId;
        const color  = statusColor(p.status);

        return (
          <Marker
            key={p._id}
            position={{ lat, lng }}
            icon={makeMarkerIcon(color, isNew)}
            animation={isNew ? window.google?.maps?.Animation?.DROP : undefined}
            onClick={() => setSelected(p)}
            title={`${statusLabel(p.status)} · ${(p.severity * 100).toFixed(0)}% confidence`}
          />
        );
      })}

      {/* ── InfoWindow appears when a marker is clicked ───────────── */}
      {selected && (() => {
        const [lng, lat] = selected.location.coordinates;
        return (
          <InfoWindow
            position={{ lat, lng }}
            onCloseClick={() => setSelected(null)}
          >
            <div className="w-64 p-3">
              {/* Image */}
              <img
                src={selected.detectedImageUrl}
                alt="pothole"
                className="w-full h-36 object-cover rounded-xl mb-3 bg-surface-700"
                onError={(e) => { e.target.src = "https://placehold.co/256x144/1e293b/475569?text=No+Image"; }}
              />

              {/* Status badge */}
              <div className="flex items-center justify-between mb-2">
                <span
                  className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
                  style={{ background: statusColor(selected.status) + "33", color: statusColor(selected.status) }}
                >
                  {statusLabel(selected.status)}
                </span>
                <span className="text-xs text-slate-400">
                  {(selected.severity * 100).toFixed(0)}% confidence
                </span>
              </div>

              {/* Coords */}
              <p className="text-xs text-slate-400 mb-1">
                📍 {lat.toFixed(5)}, {lng.toFixed(5)}
              </p>
              <p className="text-xs text-slate-400 mb-3">
                🗂 {selected.region || "—"} · {new Date(selected.detectedAt).toLocaleString()}
              </p>

              {/* Action */}
              <button
                onClick={() => { onMarkerClick?.(selected); setSelected(null); }}
                className="w-full py-1.5 bg-brand text-white text-xs font-semibold rounded-lg hover:bg-brand-dark transition-colors"
              >
                View Full Details →
              </button>
            </div>
          </InfoWindow>
        );
      })()}
    </GoogleMap>
  );
}
