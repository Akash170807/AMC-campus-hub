import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useApiLoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Box,
  Building2,
  Calendar,
  Compass,
  Crosshair,
  Edit3,
  ExternalLink,
  Layers,
  Map as MapIcon,
  MapPin,
  Navigation,
  Plus,
  Satellite,
  Save,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { getDict, pickLocalized, type LanguageCode } from '../i18n/index.ts';
import { apiFetch } from '../lib/api.ts';
import type { AppView, CampusEvent, StudentRegistration, UserSession, Venue } from '../types.ts';

interface CampusMapPageProps {
  lang: LanguageCode;
  venues: Venue[];
  events: CampusEvent[];
  user: UserSession | null;
  myRegistrations: StudentRegistration[];
  onNavigate: (view: AppView) => void;
  onRefreshPublic: () => Promise<void>;
}

const AMC_CAMPUS_CENTER = { lat: 12.82848, lng: 77.58892 };
const AMC_DMS_COORDS = '12° 49′ 43″ N, 77° 35′ 20″ E';
const GOOGLE_MAPS_OPEN_URL = 'https://www.google.com/maps/search/?api=1&query=12.82848,77.58892';
const GOOGLE_MAPS_DIRECTIONS_URL = 'https://www.google.com/maps/dir/?api=1&destination=12.82848,77.58892';
// Exact 360° / 3D campus panorama viewer extracted from amcgroup.edu.in (standalone view only)
const AMC_3D_PANORAMA_EMBED_URL =
  'https://www.google.com/maps/embed?pb=!4v1589395618947!6m8!1m7!1sCAoSLEFGMVFpcE5wd2U3UmpFOVVwRzBrdEJtOGJvN3FRRUVHU1UtRkNGbHVoYW8x!2m2!1d12.8287112!2d77.5875289!3f180!4f0!5f0.7820865974627469';
const AMC_3D_PANORAMA_OPEN_URL =
  'https://www.google.com/maps/@12.8287112,77.5875289,3a,75y,180h,90t/data=!3m6!1e1!3m4!1sAF1QipNpwe7RjE9UpG0ktBm8bo7qQEEGSU-FCFluhao1!2e10!7i13312!8i6656';

type CampusViewTab = 'googleMap' | 'tour3d';
type GoogleMapStyle = 'hybrid' | 'roadmap';

interface VenueEditForm {
  id: number | null;
  name_en: string;
  name_kn: string;
  name_hi: string;
  building_name: string;
  floor_number: string;
  room_number: string;
  venue_type: string;
  capacity: number;
  map_x: number;
  map_y: number;
  lat: number;
  lng: number;
  notes: string;
}

function emptyVenueForm(): VenueEditForm {
  return {
    id: null,
    name_en: '',
    name_kn: '',
    name_hi: '',
    building_name: '',
    floor_number: 'Ground Floor',
    room_number: '',
    venue_type: 'Seminar Hall',
    capacity: 120,
    map_x: 50,
    map_y: 50,
    lat: AMC_CAMPUS_CENTER.lat,
    lng: AMC_CAMPUS_CENTER.lng,
    notes: '',
  };
}

function venueToEditForm(v: Venue): VenueEditForm {
  const coords = venueToLatLng(v);
  return {
    id: v.id,
    name_en: v.name_en,
    name_kn: v.name_kn,
    name_hi: v.name_hi,
    building_name: v.building_name,
    floor_number: v.floor_number,
    room_number: v.room_number,
    venue_type: v.venue_type,
    capacity: v.capacity,
    map_x: Number(v.map_x ?? 50),
    map_y: Number(v.map_y ?? 50),
    lat: coords.lat,
    lng: coords.lng,
    notes: v.notes || '',
  };
}

function percentToLatLng(mapX: number, mapY: number): { lat: number; lng: number } {
  const latOffset = (50 - mapY) * 0.000018;
  const lngOffset = (mapX - 50) * 0.000022;
  return {
    lat: Number((AMC_CAMPUS_CENTER.lat + latOffset).toFixed(6)),
    lng: Number((AMC_CAMPUS_CENTER.lng + lngOffset).toFixed(6)),
  };
}

function latLngToPercent(lat: number, lng: number): { map_x: number; map_y: number } {
  const x = 50 + (lng - AMC_CAMPUS_CENTER.lng) / 0.000022;
  const y = 50 - (lat - AMC_CAMPUS_CENTER.lat) / 0.000018;
  return {
    map_x: Number(Math.max(4, Math.min(96, x)).toFixed(1)),
    map_y: Number(Math.max(6, Math.min(94, y)).toFixed(1)),
  };
}

function venueToLatLng(v: Venue): { lat: number; lng: number } {
  if (typeof v.lat === 'number' && typeof v.lng === 'number' && Number.isFinite(v.lat) && Number.isFinite(v.lng)) {
    return { lat: Number(v.lat.toFixed(6)), lng: Number(v.lng.toFixed(6)) };
  }
  return percentToLatLng(v.map_x || 50, v.map_y || 50);
}

interface VenueMarkerProps {
  venue: Venue;
  lang: LanguageCode;
  isSelected: boolean;
  overridePos?: { lat: number; lng: number } | null;
  onSelect: (venue: Venue) => void;
}

const VenueAdvancedMarker: React.FC<VenueMarkerProps> = ({
  venue,
  lang,
  isSelected,
  overridePos,
  onSelect,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const position = useMemo(() => overridePos || venueToLatLng(venue), [venue, overridePos]);
  const venueName = pickLocalized(lang, venue.name_en, venue.name_kn, venue.name_hi);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={position}
        title={venueName}
        onClick={() => onSelect(venue)}
      >
        <Pin
          background={isSelected ? '#D98A16' : '#0B1D3A'}
          borderColor="#FFFFFF"
          glyphColor="#FFFFFF"
          scale={isSelected ? 1.2 : 0.95}
        />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={250} onCloseClick={() => onSelect(venue)}>
          <div className="p-1 text-left space-y-1">
            <p className="text-[11px] font-semibold text-[#B4690E]">{venue.venue_type}</p>
            <p className="text-sm font-bold text-[#0B1D3A] leading-snug">{venueName}</p>
            <p className="text-xs text-slate-600">
              {venue.building_name} · {venue.floor_number} · {venue.room_number}
            </p>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

interface MapCameraSyncProps {
  center: { lat: number; lng: number };
  mapStyle: GoogleMapStyle;
}

const MapCameraSync: React.FC<MapCameraSyncProps> = ({ center, mapStyle }) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    map.panTo(center);
    map.setMapTypeId(mapStyle);
    map.setTilt(mapStyle === 'hybrid' ? 45 : 0);
    map.setHeading(mapStyle === 'hybrid' ? 20 : 0);
  }, [map, center, mapStyle]);

  return null;
};

interface SdkMapCanvasProps {
  lang: LanguageCode;
  venues: Venue[];
  selectedVenue: Venue | null;
  onSelectVenue: (v: Venue) => void;
  mapStyle: GoogleMapStyle;
  editMode: boolean;
  editForm: VenueEditForm;
  onMapPickLatLng: (lat: number, lng: number) => void;
}

const SdkMapCanvas: React.FC<SdkMapCanvasProps> = ({
  lang,
  venues,
  selectedVenue,
  onSelectVenue,
  mapStyle,
  editMode,
  editForm,
  onMapPickLatLng,
}) => {
  const status = useApiLoadingStatus();
  const [campusMarkerRef, campusMarker] = useAdvancedMarkerRef();
  const [showCampusInfo, setShowCampusInfo] = useState(true);

  const activeCenter = useMemo(() => {
    if (editMode) return { lat: editForm.lat, lng: editForm.lng };
    return selectedVenue ? venueToLatLng(selectedVenue) : AMC_CAMPUS_CENTER;
  }, [editMode, editForm.lat, editForm.lng, selectedVenue]);

  if (status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    const embedUrl = `https://www.google.com/maps/embed?origin=mfe&pb=!1m4!2m1!1s12.82848,77.58892!5e${mapStyle === 'hybrid' ? '1' : '0'}!6i18`;
    return (
      <div className="relative w-full h-[480px] sm:h-[540px] rounded-lg overflow-hidden border border-slate-200 bg-slate-100">
        <iframe
          title="AMC Engineering College Google Map"
          src={embedUrl}
          className="w-full h-full border-0"
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>
    );
  }

  return (
    <div className="relative w-full h-[480px] sm:h-[540px] rounded-lg overflow-hidden border border-slate-200">
      <GoogleMap
        mapId="DEMO_MAP_ID"
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        defaultCenter={AMC_CAMPUS_CENTER}
        defaultZoom={18}
        defaultTilt={mapStyle === 'hybrid' ? 45 : 0}
        defaultHeading={mapStyle === 'hybrid' ? 20 : 0}
        mapTypeId={mapStyle}
        gestureHandling="greedy"
        streetViewControl={true}
        mapTypeControl={false}
        fullscreenControl={true}
        style={{ width: '100%', height: '100%' }}
        onClick={(e) => {
          if (!editMode || !e.detail.latLng) return;
          onMapPickLatLng(e.detail.latLng.lat, e.detail.latLng.lng);
        }}
      >
        <MapCameraSync center={activeCenter} mapStyle={mapStyle} />

        {/* Exact AMC Engineering College Primary Marker */}
        <AdvancedMarker
          ref={campusMarkerRef}
          position={AMC_CAMPUS_CENTER}
          title="AMC Engineering College (12.82848° N, 77.58892° E)"
          onClick={() => setShowCampusInfo(true)}
        >
          <Pin background="#D98A16" borderColor="#0B1D3A" glyphColor="#0B1D3A" scale={1.25} />
        </AdvancedMarker>

        {showCampusInfo && campusMarker && !selectedVenue && (
          <InfoWindow anchor={campusMarker} maxWidth={260} onCloseClick={() => setShowCampusInfo(false)}>
            <div className="p-1 space-y-1">
              <p className="text-xs font-bold text-[#0B1D3A]">AMC Engineering College</p>
              <p className="text-[11px] text-slate-600">Bannerghatta Road, Bengaluru</p>
              <p className="text-[11px] font-mono text-[#B4690E]">12.82848° N, 77.58892° E</p>
            </div>
          </InfoWindow>
        )}

        {/* Campus Event Venues on Google Maps */}
        {venues.map((v) => {
          const isEditingThis = editMode && editForm.id === v.id;
          return (
            <VenueAdvancedMarker
              key={v.id}
              venue={v}
              lang={lang}
              isSelected={selectedVenue?.id === v.id || isEditingThis}
              overridePos={isEditingThis ? { lat: editForm.lat, lng: editForm.lng } : null}
              onSelect={onSelectVenue}
            />
          );
        })}

        {/* Draft marker when creating a brand new venue */}
        {editMode && editForm.id === null && (
          <AdvancedMarker position={{ lat: editForm.lat, lng: editForm.lng }} title="New Venue Pin">
            <Pin background="#059669" borderColor="#FFFFFF" glyphColor="#FFFFFF" scale={1.2} />
          </AdvancedMarker>
        )}
      </GoogleMap>
    </div>
  );
};

export const CampusMapPage: React.FC<CampusMapPageProps> = ({
  lang,
  venues,
  events,
  user,
  myRegistrations,
  onNavigate,
  onRefreshPublic,
}) => {
  const t = getDict(lang);
  const isAdmin = user?.role === 'admin';

  const [selectedVenue, setSelectedVenue] = useState<Venue | null>(venues[0] || null);
  const [viewTab, setViewTab] = useState<CampusViewTab>('googleMap');
  const [mapStyle, setMapStyle] = useState<GoogleMapStyle>('hybrid');
  const [sdkLoadFailed, setSdkLoadFailed] = useState(false);

  // Admin Edit Mode directly on Google Maps
  const [editMode, setEditMode] = useState(false);
  const [creatingNew, setCreatingNew] = useState(false);
  const [editForm, setEditForm] = useState<VenueEditForm>(() =>
    venues[0] ? venueToEditForm(venues[0]) : emptyVenueForm()
  );
  const [savingVenue, setSavingVenue] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const mapBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (creatingNew) return;
    if (venues.length > 0 && !selectedVenue) {
      setSelectedVenue(venues[0]);
      if (!editMode) {
        setEditForm(venueToEditForm(venues[0]));
      }
    } else if (selectedVenue) {
      const updated = venues.find((v) => v.id === selectedVenue.id);
      if (updated) {
        setSelectedVenue(updated);
      } else if (venues.length > 0) {
        setSelectedVenue(venues[0]);
      } else {
        setSelectedVenue(null);
      }
    }
  }, [venues, selectedVenue, creatingNew, editMode]);

  const rawMapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const isValidMapsKey = /^AIza[0-9A-Za-z_-]{30,}$/.test(rawMapsApiKey);
  const canUseMapsSdk = isValidMapsKey && !sdkLoadFailed;
  const googleEmbedSrc = `https://www.google.com/maps/embed?origin=mfe&pb=!1m4!2m1!1s12.82848,77.58892!5e${mapStyle === 'hybrid' ? '1' : '0'}!6i18`;

  const selectedVenueEvents = useMemo(() => {
    if (!selectedVenue) return [];
    return events.filter((ev) => ev.venue_id === selectedVenue.id);
  }, [events, selectedVenue]);

  const handleSelectVenue = (v: Venue) => {
    setCreatingNew(false);
    setSelectedVenue(v);
    if (editMode) {
      setEditForm(venueToEditForm(v));
      setStatusMsg('');
      setErrorMsg('');
    }
  };

  const handleToggleEditMode = () => {
    if (!isAdmin) {
      onNavigate('admin-login');
      return;
    }
    const next = !editMode;
    setEditMode(next);
    setCreatingNew(false);
    setStatusMsg('');
    setErrorMsg('');
    if (next) {
      setViewTab('googleMap');
      if (selectedVenue) {
        setEditForm(venueToEditForm(selectedVenue));
      } else {
        setCreatingNew(true);
        setEditForm(emptyVenueForm());
      }
    }
  };

  const handleBoxClickPlacePin = (
    e: React.MouseEvent<HTMLDivElement>,
    containerEl: HTMLDivElement | null
  ) => {
    if (!editMode || !containerEl) return;
    const rect = containerEl.getBoundingClientRect();
    const rawX = ((e.clientX - rect.left) / rect.width) * 100;
    const rawY = ((e.clientY - rect.top) / rect.height) * 100;
    const map_x = Number(Math.max(4, Math.min(96, rawX)).toFixed(1));
    const map_y = Number(Math.max(6, Math.min(94, rawY)).toFixed(1));
    const coords = percentToLatLng(map_x, map_y);
    setEditForm((prev) => ({
      ...prev,
      map_x,
      map_y,
      lat: coords.lat,
      lng: coords.lng,
    }));
  };

  const handleSdkPickLatLng = (lat: number, lng: number) => {
    const pct = latLngToPercent(lat, lng);
    setEditForm((prev) => ({
      ...prev,
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      map_x: pct.map_x,
      map_y: pct.map_y,
    }));
  };

  const handleSaveVenue = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVenue(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      if (editForm.id) {
        await apiFetch(`/api/admin/venues/${editForm.id}`, {
          method: 'PUT',
          body: JSON.stringify(editForm),
        });
        setCreatingNew(false);
        setStatusMsg('Venue position & schematic details updated.');
      } else {
        const res = await apiFetch<{ id: number }>('/api/admin/venues', {
          method: 'POST',
          body: JSON.stringify(editForm),
        });
        setCreatingNew(false);
        setEditForm((prev) => ({ ...prev, id: res.id }));
        setSelectedVenue({
          id: res.id,
          name_en: editForm.name_en.trim(),
          name_kn: (editForm.name_kn || editForm.name_en).trim(),
          name_hi: (editForm.name_hi || editForm.name_en).trim(),
          building_name: editForm.building_name.trim(),
          floor_number: editForm.floor_number.trim() || 'Ground Floor',
          room_number: editForm.room_number.trim() || 'Main Hall',
          venue_type: editForm.venue_type,
          capacity: Math.max(1, Number(editForm.capacity) || 100),
          map_x: editForm.map_x,
          map_y: editForm.map_y,
          lat: editForm.lat,
          lng: editForm.lng,
          is_placeholder: 0,
          notes: editForm.notes,
        });
        setStatusMsg('New venue added to campus schematic & Google Maps.');
      }
      await onRefreshPublic();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save venue.');
    } finally {
      setSavingVenue(false);
    }
  };

  const handleDeleteVenue = async () => {
    if (!editForm.id) return;
    setSavingVenue(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await apiFetch(`/api/admin/venues/${editForm.id}`, { method: 'DELETE' });
      setStatusMsg('Venue removed from schematic.');
      setCreatingNew(false);
      setEditForm(emptyVenueForm());
      setSelectedVenue(null);
      await onRefreshPublic();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Cannot delete venue.');
    } finally {
      setSavingVenue(false);
    }
  };

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-10 space-y-7">
      {/* Header + Coordinates Strip */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="font-display text-3xl font-bold text-[#0B1D3A]">{t.campusMap.title}</h1>
          <p className="text-sm sm:text-base text-slate-600">{t.campusMap.subtitle}</p>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700 bg-slate-100 border border-slate-200 rounded-lg px-3.5 py-2">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B1D3A]">
              <Compass className="w-4 h-4 text-[#D98A16]" />
              {t.campusMap.exactCoordinates}:
            </span>
            <span className="font-mono font-semibold text-[#0B1D3A] tabular-nums">
              12.82848° N, 77.58892° E
            </span>
            <span className="text-slate-500 font-mono">({AMC_DMS_COORDS})</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleEditMode}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              editMode
                ? 'bg-[#D98A16] text-white hover:bg-[#B4690E]'
                : 'border border-[#D98A16] bg-amber-50 text-[#9A5804] hover:bg-amber-100'
            }`}
          >
            {editMode ? <X className="w-3.5 h-3.5" /> : <Edit3 className="w-3.5 h-3.5" />}
            {isAdmin
              ? editMode
                ? t.campusMap.doneEditing
                : t.campusMap.editSchematic
              : t.campusMap.adminLoginToEdit}
          </button>

          <a
            href={GOOGLE_MAPS_OPEN_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white text-[#0B1D3A] hover:bg-slate-50 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            {t.campusMap.openInGoogleMaps}
          </a>
          <a
            href={GOOGLE_MAPS_DIRECTIONS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#0B1D3A] text-white hover:bg-[#162E54] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Navigation className="w-3.5 h-3.5" />
            {t.campusMap.getDirections}
          </a>
        </div>
      </div>

      {/* Main Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
          {/* View Mode Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3.5">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setViewTab('googleMap')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                  viewTab === 'googleMap'
                    ? 'bg-[#0B1D3A] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                {t.campusMap.tabGoogleMap}
              </button>
              <button
                type="button"
                onClick={() => setViewTab('tour3d')}
                className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${
                  viewTab === 'tour3d'
                    ? 'bg-[#D98A16] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                {t.campusMap.tabTour3d}
              </button>
            </div>

            {viewTab === 'googleMap' && (
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setMapStyle('hybrid')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md inline-flex items-center gap-1 whitespace-nowrap ${
                      mapStyle === 'hybrid'
                        ? 'bg-white text-[#0B1D3A] shadow-xs'
                        : 'text-slate-600 hover:text-[#0B1D3A]'
                    }`}
                  >
                    <Satellite className="w-3.5 h-3.5" />
                    {t.campusMap.satelliteView}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapStyle('roadmap')}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md inline-flex items-center gap-1 whitespace-nowrap ${
                      mapStyle === 'roadmap'
                        ? 'bg-white text-[#0B1D3A] shadow-xs'
                        : 'text-slate-600 hover:text-[#0B1D3A]'
                    }`}
                  >
                    <MapIcon className="w-3.5 h-3.5" />
                    {t.campusMap.streetView}
                  </button>
                </div>
              </div>
            )}

            {viewTab === 'tour3d' && (
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={AMC_3D_PANORAMA_OPEN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-amber-50 text-[#B4690E] border border-amber-200 hover:bg-amber-100 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <ExternalLink className="w-3 h-3" />
                  {t.campusMap.openExternalTour}
                </a>
              </div>
            )}
          </div>

          {viewTab === 'googleMap' && editMode && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2 text-xs text-amber-900">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Crosshair className="w-3.5 h-3.5 shrink-0" />
                {t.campusMap.clickMapToPlace}
              </span>
              <span className="text-amber-700 font-mono tabular-nums">
                {venues.length} {t.campusMap.allVenues}
              </span>
            </div>
          )}

          {/* 1. Google Maps View with Interactive Venue Pins (Only place to Add / Change Venues on map) */}
          {viewTab === 'googleMap' && (
            <div className="space-y-3">
              {canUseMapsSdk ? (
                <APIProvider
                  apiKey={rawMapsApiKey}
                  libraries={['marker']}
                  language={lang}
                  region="IN"
                  onError={() => setSdkLoadFailed(true)}
                >
                  <SdkMapCanvas
                    lang={lang}
                    venues={venues}
                    selectedVenue={selectedVenue}
                    onSelectVenue={handleSelectVenue}
                    mapStyle={mapStyle}
                    editMode={editMode}
                    editForm={editForm}
                    onMapPickLatLng={handleSdkPickLatLng}
                  />
                </APIProvider>
              ) : (
                <>
                  <div
                    ref={mapBoxRef}
                    onClick={(e) => handleBoxClickPlacePin(e, mapBoxRef.current)}
                    className={`relative w-full h-[480px] sm:h-[540px] rounded-lg overflow-hidden border border-slate-200 bg-slate-100 ${
                      editMode ? 'cursor-crosshair ring-2 ring-[#D98A16]' : ''
                    }`}
                  >
                    <iframe
                      title="AMC Engineering College Exact Campus Location on Google Maps"
                      src={googleEmbedSrc}
                      className={`w-full h-full border-0 ${editMode ? 'pointer-events-none' : ''}`}
                      loading="lazy"
                      referrerPolicy="no-referrer-when-downgrade"
                    />

                    {/* Interactive Venue Pins directly atop Google Maps */}
                    <div
                      className={`absolute inset-0 ${
                        editMode ? 'pointer-events-auto' : 'pointer-events-none'
                      }`}
                    >
                      {venues.map((v) => {
                        const isEditingThis = editMode && editForm.id === v.id;
                        const pinX = isEditingThis ? editForm.map_x : v.map_x;
                        const pinY = isEditingThis ? editForm.map_y : v.map_y;
                        const active = selectedVenue?.id === v.id || isEditingThis;
                        const shortLabel = pickLocalized(lang, v.name_en, v.name_kn, v.name_hi).split('(')[0].trim();

                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={(ev) => {
                              ev.stopPropagation();
                              handleSelectVenue(v);
                            }}
                            style={{ left: `${pinX}%`, top: `${pinY}%` }}
                            className={`pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold shadow-md transition-transform flex items-center gap-1.5 whitespace-nowrap border ${
                              active
                                ? 'bg-[#D98A16] text-white border-white scale-105 z-30'
                                : 'bg-[#0B1D3A]/95 text-white border-white/80 hover:bg-[#162E54] z-20'
                            }`}
                          >
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span className="max-w-[145px] truncate">{shortLabel}</span>
                          </button>
                        );
                      })}

                      {/* Draft New Venue Pin preview while creating */}
                      {editMode && editForm.id === null && (
                        <div
                          style={{ left: `${editForm.map_x}%`, top: `${editForm.map_y}%` }}
                          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold shadow-md bg-emerald-600 text-white border border-white z-30 flex items-center gap-1 whitespace-nowrap"
                        >
                          <Crosshair className="w-3 h-3" />
                          <span>{editForm.name_en || t.campusMap.newVenue}</span>
                        </div>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-500">{t.campusMap.mapsKeyHint}</p>
                </>
              )}
            </div>
          )}

          {/* 2. Standalone 3D / 360° Campus Panorama View (from amcgroup.edu.in) */}
          {viewTab === 'tour3d' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div>
                  <h2 className="font-display text-base font-bold text-[#0B1D3A]">{t.campusMap.tour3dTitle}</h2>
                  <p className="text-xs text-slate-600">{t.campusMap.tour3dSubtitle}</p>
                </div>
              </div>
              <div className="w-full h-[480px] sm:h-[540px] rounded-lg overflow-hidden border border-slate-200 bg-[#0B1D3A]">
                <iframe
                  title="AMC Engineering College 3D Campus Panorama View"
                  src={AMC_3D_PANORAMA_EMBED_URL}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; fullscreen; gyroscope; xr-spatial-tracking"
                  allowFullScreen
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />
              </div>
            </div>
          )}
        </div>

        {/* Right Sidebar: Google Maps Venue Editor OR Venue Inspector & Directory */}
        <div className="space-y-6">
          {editMode && isAdmin && viewTab === 'googleMap' ? (
            <div className="bg-white border-2 border-[#D98A16] rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2 className="font-display text-lg font-bold text-[#0B1D3A]">
                  {editForm.id ? t.campusMap.editSchematic : t.campusMap.newVenue}
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingNew(true);
                    setEditForm(emptyVenueForm());
                    setSelectedVenue(null);
                    setStatusMsg('');
                    setErrorMsg('');
                  }}
                  className="px-2.5 py-1 text-xs font-semibold rounded-md bg-slate-100 text-[#0B1D3A] hover:bg-slate-200 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {t.campusMap.newVenue}
                </button>
              </div>

              {statusMsg && (
                <p className="text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  {statusMsg}
                </p>
              )}
              {errorMsg && (
                <p className="text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {errorMsg}
                </p>
              )}

              <form onSubmit={handleSaveVenue} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Venue Name (EN) *</label>
                  <input
                    required
                    value={editForm.name_en}
                    onChange={(e) => setEditForm({ ...editForm, name_en: e.target.value })}
                    className="w-full h-9 px-3 border border-slate-300 rounded-lg"
                    placeholder="e.g., Central Auditorium"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Name (KN)</label>
                    <input
                      value={editForm.name_kn}
                      onChange={(e) => setEditForm({ ...editForm, name_kn: e.target.value })}
                      className="w-full h-9 px-2.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Name (HI)</label>
                    <input
                      value={editForm.name_hi}
                      onChange={(e) => setEditForm({ ...editForm, name_hi: e.target.value })}
                      className="w-full h-9 px-2.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">{t.campusMap.building} *</label>
                    <input
                      required
                      value={editForm.building_name}
                      onChange={(e) => setEditForm({ ...editForm, building_name: e.target.value })}
                      className="w-full h-9 px-2.5 border border-slate-300 rounded-lg"
                      placeholder="e.g., Main Block"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">{t.campusMap.floor}</label>
                    <input
                      value={editForm.floor_number}
                      onChange={(e) => setEditForm({ ...editForm, floor_number: e.target.value })}
                      className="w-full h-9 px-2.5 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">{t.campusMap.room}</label>
                    <input
                      value={editForm.room_number}
                      onChange={(e) => setEditForm({ ...editForm, room_number: e.target.value })}
                      className="w-full h-9 px-2.5 border border-slate-300 rounded-lg"
                      placeholder="Optional (e.g., Hall A-101)"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">{t.campusMap.capacity}</label>
                    <input
                      type="number"
                      min={1}
                      value={editForm.capacity}
                      onChange={(e) => setEditForm({ ...editForm, capacity: Number(e.target.value) })}
                      className="w-full h-9 px-2.5 border border-slate-300 rounded-lg tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">{t.campusMap.type}</label>
                  <select
                    value={editForm.venue_type}
                    onChange={(e) => setEditForm({ ...editForm, venue_type: e.target.value })}
                    className="w-full h-9 px-2.5 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Auditorium">Auditorium</option>
                    <option value="Seminar Hall">Seminar Hall</option>
                    <option value="Laboratory">Laboratory</option>
                    <option value="Classroom">Classroom</option>
                    <option value="Sports Ground">Sports Ground</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Pin X (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      min={2}
                      max={98}
                      value={editForm.map_x}
                      onChange={(e) => {
                        const x = Number(e.target.value);
                        const coords = percentToLatLng(x, editForm.map_y);
                        setEditForm({ ...editForm, map_x: x, lat: coords.lat, lng: coords.lng });
                      }}
                      className="w-full h-8 px-2 border border-slate-300 rounded bg-white font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Pin Y (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      min={2}
                      max={98}
                      value={editForm.map_y}
                      onChange={(e) => {
                        const y = Number(e.target.value);
                        const coords = percentToLatLng(editForm.map_x, y);
                        setEditForm({ ...editForm, map_y: y, lat: coords.lat, lng: coords.lng });
                      }}
                      className="w-full h-8 px-2 border border-slate-300 rounded bg-white font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Latitude</label>
                    <input
                      type="number"
                      step="0.00001"
                      value={editForm.lat}
                      onChange={(e) => {
                        const lat = Number(e.target.value);
                        const pct = latLngToPercent(lat, editForm.lng);
                        setEditForm({ ...editForm, lat, map_x: pct.map_x, map_y: pct.map_y });
                      }}
                      className="w-full h-8 px-2 border border-slate-300 rounded bg-white font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Longitude</label>
                    <input
                      type="number"
                      step="0.00001"
                      value={editForm.lng}
                      onChange={(e) => {
                        const lng = Number(e.target.value);
                        const pct = latLngToPercent(editForm.lat, lng);
                        setEditForm({ ...editForm, lng, map_x: pct.map_x, map_y: pct.map_y });
                      }}
                      className="w-full h-8 px-2 border border-slate-300 rounded bg-white font-mono tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Directions / Notes</label>
                  <textarea
                    rows={2}
                    value={editForm.notes}
                    onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                    className="w-full p-2.5 border border-slate-300 rounded-lg"
                  />
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={savingVenue}
                    className="flex-1 h-9 px-4 rounded-lg bg-[#0B1D3A] hover:bg-[#162E54] text-white font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {t.campusMap.saveVenue}
                  </button>
                  {editForm.id && (
                    <button
                      type="button"
                      disabled={savingVenue}
                      onClick={handleDeleteVenue}
                      className="h-9 px-3 rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 font-semibold inline-flex items-center gap-1"
                      title={t.campusMap.deleteVenue}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </form>
            </div>
          ) : (
            selectedVenue && (
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div>
                  <p className="text-xs font-semibold text-[#B4690E]">{selectedVenue.venue_type}</p>
                  <h2 className="font-display text-xl font-bold text-[#0B1D3A] mt-0.5">
                    {pickLocalized(lang, selectedVenue.name_en, selectedVenue.name_kn, selectedVenue.name_hi)}
                  </h2>
                </div>

                <div className="space-y-2.5 text-sm text-slate-700 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 inline-flex items-center gap-1.5">
                      <Building2 className="w-4 h-4" />
                      {t.campusMap.building}
                    </span>
                    <span className="font-semibold text-right">{selectedVenue.building_name}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 inline-flex items-center gap-1.5">
                      <Layers className="w-4 h-4" />
                      {t.campusMap.floor}
                    </span>
                    <span className="font-semibold text-right">{selectedVenue.floor_number}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">{t.campusMap.room}</span>
                    <span className="font-semibold text-right">{selectedVenue.room_number}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 inline-flex items-center gap-1.5">
                      <Users className="w-4 h-4" />
                      {t.campusMap.capacity}
                    </span>
                    <span className="font-semibold tabular-nums">{selectedVenue.capacity}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500">GPS</span>
                    <span className="font-mono text-slate-600 tabular-nums">
                      {venueToLatLng(selectedVenue).lat}° N, {venueToLatLng(selectedVenue).lng}° E
                    </span>
                  </div>
                </div>

                {selectedVenue.notes && (
                  <p className="text-xs text-slate-500 pt-2 border-t border-slate-100 leading-relaxed">
                    {selectedVenue.notes}
                  </p>
                )}

                {selectedVenueEvents.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <p className="text-xs font-semibold text-[#0B1D3A] inline-flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-[#D98A16]" />
                      {t.campusMap.scheduledEventsHere}
                    </p>
                    <div className="space-y-1.5">
                      {selectedVenueEvents.slice(0, 3).map((ev) => (
                        <div key={ev.id} className="text-xs bg-slate-50 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2">
                          <span className="font-medium text-[#0B1D3A] truncate">
                            {pickLocalized(lang, ev.title_en, ev.title_kn, ev.title_hi)}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500 shrink-0 tabular-nums">
                            {ev.event_date}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          )}

          {/* All Venues Quick Selector */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h3 className="font-display text-base font-bold text-[#0B1D3A]">{t.campusMap.allVenues}</h3>
            {venues.length === 0 ? (
              <p className="text-xs text-slate-500">
                No campus venues added yet. Click {isAdmin ? t.campusMap.editSchematic : t.campusMap.adminLoginToEdit} to add venues directly on the map.
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {venues.map((v) => {
                  const active = selectedVenue?.id === v.id || (editMode && editForm.id === v.id);
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleSelectVenue(v)}
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                        active
                          ? 'border-[#D98A16] bg-amber-50/70'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <p className="text-xs font-bold text-[#0B1D3A]">
                        {pickLocalized(lang, v.name_en, v.name_kn, v.name_hi)}
                      </p>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        {v.building_name} · {v.floor_number} · {v.room_number}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {myRegistrations.length > 0 && !editMode && (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <h3 className="font-display text-base font-bold text-[#0B1D3A]">
                {t.campusMap.myEventVenues}
              </h3>
              <div className="space-y-2.5">
                {myRegistrations
                  .filter((r) => r.status === 'confirmed')
                  .map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        const match = venues.find((v) => v.name_en === r.venue_name_en);
                        if (match) handleSelectVenue(match);
                      }}
                      className="w-full text-left p-3 rounded-lg border border-slate-200 hover:bg-slate-50 transition-colors"
                    >
                      <p className="text-sm font-semibold text-[#0B1D3A]">
                        {pickLocalized(lang, r.title_en, r.title_kn, r.title_hi)}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {pickLocalized(lang, r.venue_name_en, r.venue_name_kn, r.venue_name_hi)} · {r.building_name} ({r.floor_number})
                      </p>
                    </button>
                  ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
