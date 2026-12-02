import { Fragment, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, Tooltip } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  CalendarDays,
  Car,
  Clock3,
  ExternalLink,
  MapPin,
  Navigation,
  Route as RouteIcon,
  UserRound,
} from 'lucide-react';
import { api, qs } from '../lib/api';
import { useToast } from '../lib/toast';
import { Avatar, Badge, Button, Card, EmptyState, Input, Loading, PageHeader, Select } from '../components/ui';
import { date, label, num, time, today } from '../lib/format';

export function RoutesPage() {
  const navigate = useNavigate();
  const { error } = useToast();
  const [day, setDay] = useState(today());
  const [technicianId, setTechnicianId] = useState('');
  const [technicians, setTechnicians] = useState<any[]>([]);
  const [data, setData] = useState<{ date: string; routes: any[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeRoute, setActiveRoute] = useState<number | null>(null);

  useEffect(() => {
    api<{ items: any[] }>('/api/technicians')
      .then((res) => setTechnicians(res.items.filter((tech) => tech.active)))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setLoading(true);
    api<{ date: string; routes: any[] }>(`/api/work-orders/routes${qs({ date: day, technicianId })}`)
      .then((res) => {
        setData(res);
        setActiveRoute(res.routes[0]?.technicianId ?? null);
      })
      .catch((err) => error(err.message))
      .finally(() => setLoading(false));
  }, [day, technicianId]);

  const routes = data?.routes ?? [];
  const allStops = routes.flatMap((route) => route.stops.filter((stop: any) => stop.lat != null && stop.lng != null));
  const totalKm = routes.reduce((sum, route) => sum + Number(route.totalKm ?? 0), 0);
  const totalStops = routes.reduce((sum, route) => sum + route.stops.length, 0);

  const center = useMemo<[number, number]>(() => {
    if (allStops.length === 0) return [44.0165, 21.0059];
    const lat = allStops.reduce((sum: number, stop: any) => sum + Number(stop.lat), 0) / allStops.length;
    const lng = allStops.reduce((sum: number, stop: any) => sum + Number(stop.lng), 0) / allStops.length;
    return [lat, lng];
  }, [allStops]);

  return (
    <div className="page routes-page">
      <PageHeader
        eyebrow="Logistika"
        title="Rute i mapa"
        description={`${totalStops} zaustavljanja · ${num(totalKm, 1)} km planirano za ${date(day)}`}
        actions={
          <>
            <Input type="date" value={day} onChange={(event) => setDay(event.target.value)} className="date-input" />
            <Select value={technicianId} onChange={(event) => setTechnicianId(event.target.value)}>
              <option value="">Svi tehničari</option>
              {technicians.map((tech) => <option key={tech.id} value={tech.id}>{tech.fullName}</option>)}
            </Select>
          </>
        }
      />

      {loading && !data ? (
        <Loading text="Računam rute…" />
      ) : routes.length === 0 ? (
        <EmptyState
          icon={<RouteIcon size={24} />}
          title="Nema zakazanih ruta"
          message={`Za ${date(day)} nema intervencija sa dodeljenim tehničarom.`}
        />
      ) : (
        <div className="routes-layout">
          <Card padded={false} className="map-card">
            <MapContainer center={center} zoom={allStops.length ? 9 : 7} scrollWheelZoom className="route-map">
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {routes.map((route) => {
                const points = route.stops
                  .filter((stop: any) => stop.lat != null && stop.lng != null)
                  .map((stop: any) => [Number(stop.lat), Number(stop.lng)] as [number, number]);
                const techPoint = route.techLat != null && route.techLng != null
                  ? [[Number(route.techLat), Number(route.techLng)] as [number, number], ...points]
                  : points;
                return (
                  <Fragment key={route.technicianId}>
                    {points.length > 1 && (
                      <Polyline positions={points} pathOptions={{ color: route.color, weight: 3.5, opacity: 0.8, dashArray: '7 6' }} />
                    )}
                    {points.map((position: [number, number], index: number) => (
                      <CircleMarker
                        key={`${route.technicianId}-${index}`}
                        center={position}
                        radius={12}
                        pathOptions={{ color: '#ffffff', weight: 3, fillColor: route.color, fillOpacity: 1 }}
                        eventHandlers={{ click: () => setActiveRoute(route.technicianId) }}
                      >
                        <Tooltip permanent direction="center" className="route-marker-label">{index + 1}</Tooltip>
                        <Popup>
                          <strong>{route.stops[index].title}</strong>
                          <br />
                          {route.stops[index].clientName}
                          <br />
                          {time(route.stops[index].time)} · {route.stops[index].address}
                          <a href={`https://www.google.com/maps/dir/?api=1&destination=${position[0]},${position[1]}`} target="_blank" rel="noreferrer">
                            Navigacija →
                          </a>
                        </Popup>
                      </CircleMarker>
                    ))}
                    {route.techLat != null && route.techLng != null && (
                      <CircleMarker center={[Number(route.techLat), Number(route.techLng)]} radius={8} pathOptions={{ color: '#0b2239', weight: 2, fillColor: '#0b2239', fillOpacity: 1 }}>
                        <Popup>Početna lokacija · {route.technicianName}</Popup>
                      </CircleMarker>
                    )}
                  </Fragment>
                );
              })}
            </MapContainer>
            <div className="map-legend">
              {routes.map((route) => (
                <button
                  type="button"
                  key={route.technicianId}
                  className={activeRoute === route.technicianId ? 'active' : ''}
                  onClick={() => setActiveRoute(route.technicianId)}
                >
                  <i style={{ background: route.color }} />
                  <span>{route.technicianName}</span>
                  <strong>{route.stops.length}</strong>
                </button>
              ))}
            </div>
          </Card>

          <div className="route-list">
            {routes.map((route) => (
              <Card
                key={route.technicianId}
                className={`route-card ${activeRoute === route.technicianId ? 'active' : ''}`}
                padded={false}
              >
                <div className="route-card-head" onClick={() => setActiveRoute(route.technicianId)}>
                  <Avatar name={route.technicianName} color={route.color} size={38} />
                  <div>
                    <strong>{route.technicianName}</strong>
                    <span>{route.stops.length} zaustavljanja · {num(route.totalKm, 1)} km</span>
                  </div>
                  <span className="route-card-icon"><Car size={17} /></span>
                </div>
                <div className="route-stops">
                  {route.stops.map((stop: any, index: number) => (
                    <button type="button" key={stop.orderId} onClick={() => navigate(`/app/nalozi/${stop.orderId}`)} className="route-stop">
                      <span className="route-stop-index" style={{ background: route.color }}>{index + 1}</span>
                      <span className="route-stop-line" />
                      <div className="route-stop-body">
                        <span className="route-stop-time"><Clock3 size={12} /> {time(stop.time)}</span>
                        <strong>{stop.title}</strong>
                        <span>{stop.clientName} · {stop.locationName ?? stop.city ?? 'Bez lokacije'}</span>
                        {stop.address && <small><MapPin size={11} /> {stop.address}, {stop.city}</small>}
                      </div>
                      <span className={`priority-dot ${stop.priority?.toLowerCase()}`} />
                    </button>
                  ))}
                  {route.stops.length === 0 && <p className="muted pad">Nema zaustavljanja.</p>}
                </div>
                <div className="route-card-foot">
                  <Button
                    size="sm"
                    variant="secondary"
                    icon={<Navigation size={14} />}
                    onClick={() => {
                      const first = route.stops.find((stop: any) => stop.lat != null && stop.lng != null);
                      if (first) window.open(`https://www.google.com/maps/dir/?api=1&destination=${first.lat},${first.lng}`, '_blank');
                    }}
                  >
                    Pokreni navigaciju
                  </Button>
                  <span><RouteIcon size={13} /> {num(route.totalKm, 1)} km</span>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
