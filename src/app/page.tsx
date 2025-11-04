"use client";
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Play, Plus, Trash2, Save, MapPin, Route, Zap } from 'lucide-react';

// Mock data structures to simulate the database models
interface Node {
  id: string;
  label: string;
  x: number;
  y: number;
  mapId: string;
  createdAt: Date;
}

interface Edge {
  id: string;
  fromId: string;
  toId: string;
  weight: number;
  mapId: string;
}

// Props for GraphCanvas
interface GraphCanvasProps {
  nodes: Node[];
  edges: Edge[];
  selectedNodes: string[];
  shortestPath: string[];
  onNodeClick: (id: string) => void;
  onNodeDrag: (id: string, x: number, y: number) => void;
  // optional: parent can accept click coords or ignore them
  onCanvasClick?: (x: number, y: number) => void;
}

type Toast = { id: number; message: string; type: 'success' | 'error' };

// Dijkstra algorithm implementation
class MinPriorityQueue {
  private heap: Array<{ element: string; priority: number }> = [];

  enqueue(element: string, priority: number) {
    this.heap.push({ element, priority });
    this.heapifyUp();
  }

  dequeue() {
    if (this.heap.length === 1) return this.heap.pop();

    const min = this.heap[0];
    this.heap[0] = this.heap.pop()!;
    this.heapifyDown();
    return min;
  }

  isEmpty() {
    return this.heap.length === 0;
  }

  private heapifyUp() {
    let index = this.heap.length - 1;
    while (index > 0) {
      const parentIndex = Math.floor((index - 1) / 2);
      if (this.heap[parentIndex].priority <= this.heap[index].priority) break;

      [this.heap[parentIndex], this.heap[index]] = [this.heap[index], this.heap[parentIndex]];
      index = parentIndex;
    }
  }

  private heapifyDown() {
    let index = 0;
    while (this.getLeftChildIndex(index) < this.heap.length) {
      const smallerChildIndex = this.getSmallerChildIndex(index);
      if (this.heap[index].priority <= this.heap[smallerChildIndex].priority) break;

      [this.heap[index], this.heap[smallerChildIndex]] = [this.heap[smallerChildIndex], this.heap[index]];
      index = smallerChildIndex;
    }
  }

  private getLeftChildIndex(parentIndex: number) {
    return 2 * parentIndex + 1;
  }

  private getRightChildIndex(parentIndex: number) {
    return 2 * parentIndex + 2;
  }

  private getSmallerChildIndex(parentIndex: number) {
    const leftIndex = this.getLeftChildIndex(parentIndex);
    const rightIndex = this.getRightChildIndex(parentIndex);

    if (rightIndex >= this.heap.length) return leftIndex;

    return this.heap[leftIndex].priority <= this.heap[rightIndex].priority
      ? leftIndex
      : rightIndex;
  }
}

function dijkstra(graph: { [key: string]: { [key: string]: number } }, start: string, end: string) {
  const distances: { [key: string]: number } = {};
  const previous: { [key: string]: string | null } = {};
  const visited: string[] = [];
  const pq = new MinPriorityQueue();

  for (const node in graph) {
    distances[node] = node === start ? 0 : Infinity;
    previous[node] = null;
    pq.enqueue(node, distances[node]);
  }

  while (!pq.isEmpty()) {
    const current = pq.dequeue()?.element;
    if (!current || distances[current] === Infinity) break;
    if (current === end) break;

    visited.push(current);

    for (const neighbor in graph[current]) {
      const alt = distances[current] + graph[current][neighbor];

      if (alt < distances[neighbor]) {
        distances[neighbor] = alt;
        previous[neighbor] = current;
        pq.enqueue(neighbor, alt);
      }
    }
  }

  const path: string[] = [];
  let currentNode: string | null = end;

  while (currentNode !== null) {
    path.unshift(currentNode);
    currentNode = previous[currentNode];
  }

  return {
    path: path[0] === start ? path : [],
    distance: distances[end] === Infinity ? -1 : distances[end],
    visited
  };
}

// GraphCanvas Component with Neon Effects
function GraphCanvas({ nodes, edges, selectedNodes, shortestPath, onNodeClick, onNodeDrag, onCanvasClick }: GraphCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [draggedNode, setDraggedNode] = useState<string | null>(null);

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Responsive canvas sizing: base design was 700x500
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    // set internal pixel size for crisp rendering
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const baseW = 700;
    const baseH = 500;
    const sx = rect.width / baseW;
    const sy = rect.height / baseH;

    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, rect.width, rect.height);

    ctx.strokeStyle = 'rgba(0, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let i = 0; i < rect.width; i += 40) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, rect.height);
      ctx.stroke();
    }
    for (let i = 0; i < rect.height; i += 40) {
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(rect.width, i);
      ctx.stroke();
    }

    edges.forEach(edge => {
      const fromNode = nodes.find(n => n.id === edge.fromId);
      const toNode = nodes.find(n => n.id === edge.toId);

      if (!fromNode || !toNode) return;

      const isInPath = shortestPath.includes(edge.fromId) && shortestPath.includes(edge.toId) &&
        Math.abs(shortestPath.indexOf(edge.fromId) - shortestPath.indexOf(edge.toId)) === 1;

      ctx.shadowBlur = isInPath ? 20 : 10;
      ctx.shadowColor = isInPath ? '#ff00ff' : '#00ffff';

      const fx = fromNode.x * sx;
      const fy = fromNode.y * sy;
      const tx = toNode.x * sx;
      const ty = toNode.y * sy;

      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(tx, ty);
      ctx.strokeStyle = isInPath ? '#ff00ff' : '#00ffff';
      ctx.lineWidth = isInPath ? 3 : 2;
      ctx.stroke();

      const midX = ((fromNode.x + toNode.x) / 2) * sx;
      const midY = ((fromNode.y + toNode.y) / 2) * sy;

      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(20, 20, 30, 0.8)';
      ctx.fillRect(midX - 18, midY - 12, 36, 24);

      ctx.strokeStyle = isInPath ? '#ff00ff' : '#00ffff';
      ctx.lineWidth = 1;
      ctx.strokeRect(midX - 18, midY - 12, 36, 24);

      ctx.fillStyle = isInPath ? '#ff00ff' : '#00ffff';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(edge.weight.toString(), midX, midY + 4);
    });

    nodes.forEach(node => {
      const isSelected = selectedNodes.includes(node.id);
      const isInPath = shortestPath.includes(node.id);
      const isStart = shortestPath[0] === node.id;
      const isEnd = shortestPath[shortestPath.length - 1] === node.id;

      ctx.shadowBlur = 30;
      if (isStart) {
        ctx.shadowColor = '#00ff00';
        ctx.fillStyle = '#00ff00';
      } else if (isEnd) {
        ctx.shadowColor = '#ff0066';
        ctx.fillStyle = '#ff0066';
      } else if (isInPath) {
        ctx.shadowColor = '#ffff00';
        ctx.fillStyle = '#ffff00';
      } else if (isSelected) {
        ctx.shadowColor = '#00ffff';
        ctx.fillStyle = '#00ffff';
      } else {
        ctx.shadowColor = '#8800ff';
        ctx.fillStyle = '#8800ff';
      }

      const nx = node.x * sx;
      const ny = node.y * sy;

      ctx.beginPath();
      ctx.arc(nx, ny, 24 * Math.min(sx, sy), 0, 2 * Math.PI);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(10, 10, 20, 0.9)';
      ctx.beginPath();
      ctx.arc(nx, ny, 18 * Math.min(sx, sy), 0, 2 * Math.PI);
      ctx.fill();

      ctx.shadowBlur = 10;
      ctx.strokeStyle = isStart ? '#00ff00' : isEnd ? '#ff0066' : isInPath ? '#ffff00' : isSelected ? '#00ffff' : '#8800ff';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.shadowBlur = 5;
      ctx.fillStyle = isStart ? '#00ff00' : isEnd ? '#ff0066' : isInPath ? '#ffff00' : isSelected ? '#00ffff' : '#8800ff';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(node.label, nx, ny + 6 * Math.min(sx, sy));
    });
  }, [nodes, edges, selectedNodes, shortestPath]);

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const onResize = () => draw();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, [draw]);

  const handleMouseDown = (e: React.MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const baseW = 700;
    const baseH = 500;
    const sx = rect.width / baseW;
    const sy = rect.height / baseH;

    const clickedNode = nodes.find(node => {
      const nx = node.x * sx;
      const ny = node.y * sy;
      const distance = Math.sqrt((nx - x) ** 2 + (ny - y) ** 2);
      return distance <= 24 * Math.min(sx, sy);
    });

    if (clickedNode) {
      setDraggedNode(clickedNode.id);
      onNodeClick(clickedNode.id);
    } else {
      // provide base coordinates back to parent if it accepts them
      const baseX = x / sx;
      const baseY = y / sy;
      if (onCanvasClick) onCanvasClick(baseX, baseY);
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas || !draggedNode) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const baseW = 700;
    const baseH = 500;
    const sx = rect.width / baseW;
    const sy = rect.height / baseH;

    const baseX = x / sx;
    const baseY = y / sy;

    onNodeDrag(draggedNode, baseX, baseY);
  };

  const handleMouseUp = () => {
    setDraggedNode(null);
  };

  return (
    <div className="relative w-full h-full rounded-2xl overflow-hidden border border-cyan-500/30 shadow-2xl shadow-cyan-500/20">
      <canvas
        ref={canvasRef}
        className="w-full h-full cursor-crosshair"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      />
      <div className="absolute top-4 left-4 bg-black/40 backdrop-blur-xl rounded-xl p-4 border border-cyan-500/30 shadow-lg shadow-cyan-500/20">
        <div className="flex items-center space-x-4 text-sm font-mono">
          <div className="flex items-center space-x-2">
            <div className="w-3 h-3 rounded-full bg-green-500 shadow-lg shadow-green-500/50 animate-pulse"></div>
            <span className="text-green-400">Start</span>
          </div>
          <div className="flex items-center space-x-2">
            <div className="w-3 h-3 rounded-full bg-pink-500 shadow-lg shadow-pink-500/50 animate-pulse"></div>
            <span className="text-pink-400">End</span>
          </div>
          <div className="flex items-center space-x-2">
            <div className="w-3 h-3 rounded-full bg-yellow-500 shadow-lg shadow-yellow-500/50 animate-pulse"></div>
            <span className="text-yellow-400">Path</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// Real world map component (uses Leaflet from CDN to avoid adding npm deps)
function RealWorldMap() {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const [distanceKm, setDistanceKm] = useState<number | null>(null);
  const [routeInfo, setRouteInfo] = useState<{ distance?: number; duration?: number } | null>(null);
  const [profile, setProfile] = useState<'driving' | 'walking' | 'cycling'>('driving');

  // load leaflet css/js from unpkg if not present
  const loadLeaflet = () => {
    if ((window as any).L) return Promise.resolve();

    return new Promise<void>((resolve, reject) => {
      const cssHref = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      const jsSrc = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';

      if (!document.querySelector(`link[href="${cssHref}"]`)) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = cssHref;
        document.head.appendChild(link);
      }

      if (document.querySelector(`script[src="${jsSrc}"]`)) {
        // script already present but global might not be ready
        const check = () => (window as any).L ? resolve() : setTimeout(check, 50);
        check();
        return;
      }

      const script = document.createElement('script');
      script.src = jsSrc;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = (e) => reject(e);
      document.body.appendChild(script);
    });
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await loadLeaflet();
        if (cancelled) return;

        const L = (window as any).L;
        if (!mapRef.current) return;

        // initialize map
        leafletMapRef.current = L.map(mapRef.current, {
          center: [20, 0],
          zoom: 2,
          zoomControl: true,
        });

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; OpenStreetMap contributors'
        }).addTo(leafletMapRef.current);

        // click handler to place markers
        leafletMapRef.current.on('click', (e: any) => {
          const latlng = e.latlng;
          addMarker(latlng.lat, latlng.lng);
        });
      } catch (err) {
        console.error('Failed to load Leaflet', err);
      }
    })();

    return () => { cancelled = true; if (leafletMapRef.current) { leafletMapRef.current.remove(); leafletMapRef.current = null; } };
  }, []);

  const haversineKm = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const toRad = (v: number) => v * Math.PI / 180;
    const R = 6371; // km
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const addMarker = (lat: number, lng: number) => {
    const L = (window as any).L;
    if (!leafletMapRef.current || !L) return;

    // if already two markers, clear
    if (markersRef.current.length >= 2) {
      markersRef.current.forEach(m => leafletMapRef.current.removeLayer(m));
      markersRef.current = [];
      setDistanceKm(null);
      // also remove any polyline
      if ((leafletMapRef.current as any)._routeLine) {
        leafletMapRef.current.removeLayer((leafletMapRef.current as any)._routeLine);
        (leafletMapRef.current as any)._routeLine = null;
      }
    }

    const marker = L.marker([lat, lng]).addTo(leafletMapRef.current);
    markersRef.current.push(marker);

    if (markersRef.current.length === 2) {
      const a = markersRef.current[0].getLatLng();
      const b = markersRef.current[1].getLatLng();

      // try routing via OSRM (driving/walking/cycling) - fallback to great-circle if routing fails
      const tryOSRM = async () => {
        try {
          const lon1 = a.lng;
          const lat1 = a.lat;
          const lon2 = b.lng;
          const lat2 = b.lat;
          const prof = profile; // 'driving' | 'walking' | 'cycling'

          const url = `https://router.project-osrm.org/route/v1/${prof}/${lon1},${lat1};${lon2},${lat2}?overview=full&geometries=geojson&steps=false`;
          const res = await fetch(url);
          if (!res.ok) throw new Error('OSRM request failed');
          const data = await res.json();
          if (data && data.routes && data.routes.length > 0) {
            const r = data.routes[0];
            setRouteInfo({ distance: r.distance, duration: r.duration });

            // convert geojson coords [lon,lat] -> [lat,lon]
            const coords = r.geometry.coordinates.map((c: any) => [c[1], c[0]]);

            if ((leafletMapRef.current as any)._routeLine) {
              leafletMapRef.current.removeLayer((leafletMapRef.current as any)._routeLine);
            }
            const poly = L.polyline(coords, { color: 'cyan' }).addTo(leafletMapRef.current);
            (leafletMapRef.current as any)._routeLine = poly;
            const bounds = L.latLngBounds(coords).pad(0.2);
            leafletMapRef.current.fitBounds(bounds);

            // distance in km
            setDistanceKm(Number((r.distance / 1000).toFixed(3)));
            return;
          }
          throw new Error('No route');
        } catch (err) {
          // fallback to straight-line
          const km = haversineKm(a.lat, a.lng, b.lat, b.lng);
          setDistanceKm(Number(km.toFixed(3)));
          setRouteInfo(null);
          if ((leafletMapRef.current as any)._routeLine) {
            leafletMapRef.current.removeLayer((leafletMapRef.current as any)._routeLine);
            (leafletMapRef.current as any)._routeLine = null;
          }
          const poly = L.polyline([[a.lat, a.lng], [b.lat, b.lng]], { color: 'cyan', dashArray: '6 6' }).addTo(leafletMapRef.current);
          (leafletMapRef.current as any)._routeLine = poly;
          const bounds = L.latLngBounds([[a.lat, a.lng], [b.lat, b.lng]]).pad(0.5);
          leafletMapRef.current.fitBounds(bounds);
        }
      };

      tryOSRM();
    }
  };

  const clearMarkers = () => {
    if (!leafletMapRef.current) return;
    markersRef.current.forEach(m => leafletMapRef.current.removeLayer(m));
    markersRef.current = [];
    setDistanceKm(null);
    if ((leafletMapRef.current as any)._routeLine) {
      leafletMapRef.current.removeLayer((leafletMapRef.current as any)._routeLine);
      (leafletMapRef.current as any)._routeLine = null;
    }
  };

  return (
    <div className="h-full flex flex-col bg-gray-900/40 rounded-2xl border border-cyan-500/20 p-4">
      <div className="flex items-center justify-between">
        <h3 className="text-cyan-300 font-semibold mb-2">REAL LIFE APPLICATION</h3>
        <div className="flex items-center space-x-2">
          <label htmlFor="route-mode" className="text-xs text-cyan-300/70">Mode</label>
          <select id="route-mode" aria-label="Routing mode" value={profile} onChange={(e) => setProfile(e.target.value as any)} className="bg-black/60 text-cyan-200 px-2 py-1 rounded">
            <option value="driving">Driving</option>
            <option value="walking">Walking</option>
            <option value="cycling">Cycling</option>
          </select>
        </div>
      </div>
      <div className="flex-1 mt-2 rounded-md overflow-hidden">
        <div ref={mapRef} className="w-full h-full" />
      </div>
      <div className="mt-3 flex items-center justify-between">
        <div className="text-sm text-cyan-200">
          {distanceKm === null ? 'Click two points on the map to get routing (OSRM) distance.' : (
            <>
              Distance: <span className="font-bold">{distanceKm} km</span>
              {routeInfo && routeInfo.duration ? <span className="ml-2 text-xs text-cyan-300">({Math.round(routeInfo.duration / 60)} min)</span> : null}
            </>
          )}
        </div>
        <div>
          <button onClick={clearMarkers} className="px-3 py-1 bg-cyan-600/20 text-cyan-200 rounded hover:bg-cyan-600/30">Clear</button>
        </div>
      </div>
      <p className="mt-2 text-xs text-cyan-400/60">Note: routes come from OSRM public server. For production use, host your own OSRM or use a commercial routing API.</p>
    </div>
  );
}

function useToast() {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    const id = Date.now();
    const toast = { id, message, type };
    setToasts(prev => [...prev, toast]);

    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 3000);
  };

  const ToastContainer = () => (
    <div className="fixed top-4 right-4 z-50 space-y-2">
      {toasts.map(toast => (
        <div
          key={toast.id}
          className={`px-6 py-3 rounded-xl shadow-2xl text-white text-sm font-medium backdrop-blur-xl border ${toast.type === 'success'
            ? 'bg-green-500/20 border-green-500/50 shadow-green-500/50'
            : 'bg-red-500/20 border-red-500/50 shadow-red-500/50'
            } animate-pulse`}
        >
          {toast.message}
        </div>
      ))}
    </div>
  );

  return { showToast, ToastContainer };
}

export default function RouteOptimizer() {
  const [showControls, setShowControls] = useState(false);
  const [nodes, setNodes] = useState<Node[]>([
    { id: 'A', label: 'A', x: 150, y: 100, mapId: 'temp', createdAt: new Date() },
    { id: 'B', label: 'B', x: 350, y: 100, mapId: 'temp', createdAt: new Date() },
    { id: 'C', label: 'C', x: 250, y: 200, mapId: 'temp', createdAt: new Date() },
    { id: 'D', label: 'D', x: 450, y: 200, mapId: 'temp', createdAt: new Date() },
    { id: 'E', label: 'E', x: 350, y: 300, mapId: 'temp', createdAt: new Date() }
  ]);

  const [edges, setEdges] = useState<Edge[]>([
    { id: 'AB', fromId: 'A', toId: 'B', weight: 4, mapId: 'temp' },
    { id: 'AC', fromId: 'A', toId: 'C', weight: 2, mapId: 'temp' },
    { id: 'BC', fromId: 'B', toId: 'C', weight: 1, mapId: 'temp' },
    { id: 'BD', fromId: 'B', toId: 'D', weight: 5, mapId: 'temp' },
    { id: 'CD', fromId: 'C', toId: 'D', weight: 8, mapId: 'temp' },
    { id: 'CE', fromId: 'C', toId: 'E', weight: 10, mapId: 'temp' },
    { id: 'DE', fromId: 'D', toId: 'E', weight: 2, mapId: 'temp' }
  ]);

  const [selectedNodes, setSelectedNodes] = useState<string[]>([]);
  const [shortestPath, setShortestPath] = useState<string[]>([]);
  const [pathDistance, setPathDistance] = useState<number>(0);
  const [newNodeLabel, setNewNodeLabel] = useState('');
  const [newEdgeWeight, setNewEdgeWeight] = useState<number>(1);
  const [mapName, setMapName] = useState('');

  const { showToast, ToastContainer } = useToast();

  const handleNodeClick = (nodeId: string) => {
    setSelectedNodes(prev => {
      if (prev.includes(nodeId)) {
        return prev.filter(id => id !== nodeId);
      } else if (prev.length < 2) {
        return [...prev, nodeId];
      } else {
        return [prev[1], nodeId];
      }
    });
  };

  const handleNodeDrag = (nodeId: string, x: number, y: number) => {
    setNodes(prev => prev.map(node =>
      node.id === nodeId ? { ...node, x, y } : node
    ));
  };

  const handleCanvasClick = () => {
    setSelectedNodes([]);
  };

  const handleAddNode = () => {
    if (!newNodeLabel.trim()) {
      showToast('Please enter a node label', 'error');
      return;
    }

    const newNode: Node = {
      id: `node-${Date.now()}`,
      label: newNodeLabel.trim(),
      x: Math.random() * 600 + 50,
      y: Math.random() * 400 + 50,
      mapId: 'temp',
      createdAt: new Date()
    };

    setNodes(prev => [...prev, newNode]);
    setNewNodeLabel('');
    showToast('Node added successfully!');
  };

  const handleDeleteNode = (nodeId: string) => {
    setNodes(prev => prev.filter(node => node.id !== nodeId));
    setEdges(prev => prev.filter(edge => edge.fromId !== nodeId && edge.toId !== nodeId));
    setSelectedNodes(prev => prev.filter(id => id !== nodeId));
    showToast('Node deleted');
  };

  const handleAddEdge = () => {
    if (selectedNodes.length !== 2) {
      showToast('Please select exactly 2 nodes to create an edge', 'error');
      return;
    }
    if (newEdgeWeight <= 0) {
      showToast('Edge weight must be positive', 'error');
      return;
    }

    const existingEdge = edges.find(edge =>
      (edge.fromId === selectedNodes[0] && edge.toId === selectedNodes[1]) ||
      (edge.fromId === selectedNodes[1] && edge.toId === selectedNodes[0])
    );

    if (existingEdge) {
      showToast('Edge already exists between these nodes', 'error');
      return;
    }

    const newEdge: Edge = {
      id: `edge-${Date.now()}`,
      fromId: selectedNodes[0],
      toId: selectedNodes[1],
      weight: newEdgeWeight,
      mapId: 'temp'
    };

    setEdges(prev => [...prev, newEdge]);
    showToast('Edge added successfully!');
  };

  const buildGraph = () => {
    const graph: { [key: string]: { [key: string]: number } } = {};

    nodes.forEach(node => {
      graph[node.id] = {};
    });

    edges.forEach(edge => {
      graph[edge.fromId][edge.toId] = edge.weight;
      graph[edge.toId][edge.fromId] = edge.weight;
    });

    return graph;
  };

  const handleFindPath = () => {
    if (selectedNodes.length !== 2) {
      showToast('Please select exactly 2 nodes', 'error');
      return;
    }

    const graph = buildGraph();
    const [start, end] = selectedNodes;
    const result = dijkstra(graph, start, end);

    if (result.path && result.path.length > 0) {
      setShortestPath(result.path);
      setPathDistance(result.distance);
      showToast('Shortest path found!');
    } else {
      showToast('No path found between selected nodes', 'error');
      setShortestPath([]);
      setPathDistance(0);
    }
  };

  const handleSaveMap = () => {
    if (!mapName.trim()) {
      showToast('Please enter a map name', 'error');
      return;
    }
    showToast(`Map "${mapName.trim()}" saved successfully!`);
    setMapName('');
  };

  return (
    <div className="min-h-screen bg-black p-4">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Orbitron:wght@400;500;600;700;800;900&display=swap');
        * { font-family: 'Orbitron', monospace; }
      `}</style>

      <ToastContainer />

      <h1 className="text-4xl md:text-5xl font-extrabold text-cyan-400 text-center mb-6">DIJKSTRA ALGO — WORKING</h1>

      <div className="relative md:hidden mb-4">
        <button
          className="absolute right-4 top-0 bg-cyan-600/20 text-cyan-200 px-3 py-2 rounded"
          aria-label="Toggle controls"
          onClick={() => setShowControls(prev => !prev)}
        >
          Controls
        </button>
      </div>

      <div className="flex flex-col md:flex-row h-[calc(100vh-2rem)] max-w-full mx-auto gap-4">

        {/* Main area: graph and map */}
        <div className="flex-1 flex flex-col md:flex-row gap-4 h-full">
          <div className="flex-1 min-h-[40vh] h-full">
            <GraphCanvas
              nodes={nodes}
              edges={edges}
              selectedNodes={selectedNodes}
              shortestPath={shortestPath}
              onNodeClick={handleNodeClick}
              onNodeDrag={handleNodeDrag}
              onCanvasClick={handleCanvasClick}
            />
          </div>
          <div className="flex-1 min-h-[40vh] h-full">
            <RealWorldMap />
          </div>
        </div>

        {/* Sidebar overlay backdrop for small screens */}
        {showControls && (
          <div className="fixed inset-0 bg-black/60 z-40 md:hidden" onClick={() => setShowControls(false)} />
        )}

        {/* Sidebar */}
        <aside className={`${showControls ? 'fixed right-0 top-0 z-50 w-full max-w-sm h-full p-6' : 'hidden'} md:block md:w-80 bg-gray-900/40 backdrop-blur-xl rounded-2xl border border-cyan-500/30 shadow-2xl shadow-cyan-500/20 flex flex-col`}>
          <div className="p-6 space-y-6 flex-1 overflow-y-auto">
            <div className="md:hidden flex justify-end">
              <button className="px-3 py-1 bg-red-600/20 text-red-300 rounded" onClick={() => setShowControls(false)}>Close</button>
            </div>

            <div className="w-full md:w-80 bg-gray-900/40 backdrop-blur-xl rounded-2xl border border-cyan-500/30 h-full shadow-2xl shadow-cyan-500/20 flex flex-col">
              <div className="p-6 space-y-6 flex-1 overflow-y-auto">
                <div className="text-center pb-4 border-b border-cyan-500/30">
                  <div className="flex items-center justify-center mb-3">
                    <Zap className="w-8 h-8 text-cyan-400 animate-pulse" />
                  </div>
                  <h2 className="text-3xl font-bold text-cyan-400 mb-2">ROUTE OPTIMIZER</h2>
                  <p className="text-cyan-300/60 text-xs tracking-wider">DIJKSTRA ALGORITHM</p>
                </div>

                {/* Add Node */}
                <div className="bg-gray-900/40 backdrop-blur-xl rounded-xl p-4 space-y-3 border border-cyan-500/30">
                  <h3 className="font-semibold text-cyan-400 flex items-center text-sm">
                    <MapPin className="w-4 h-4 mr-2" />
                    ADD NODE
                  </h3>
                  <div className="flex space-x-2">
                    <input
                      type="text"
                      value={newNodeLabel}
                      onChange={(e) => setNewNodeLabel(e.target.value)}
                      placeholder="Label (A, B, C...)"
                      className="flex-1 px-3 py-2 bg-black/50 border border-cyan-500/30 rounded-l-lg focus:outline-none focus:ring-2 focus:ring-cyan-500 focus:border-transparent text-cyan-300 placeholder-cyan-700 text-sm"
                      onKeyPress={(e) => e.key === 'Enter' && handleAddNode()}
                    />
                    <button
                      onClick={handleAddNode}
                      aria-label="Add node"
                      className="w-10 h-10 flex items-center justify-center bg-cyan-500/20 text-cyan-400 rounded-r-lg hover:bg-cyan-500/30 transition-all border border-cyan-500/50 shadow-lg shadow-cyan-500/20"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Add Edge */}
                <div className="bg-gray-900/40 backdrop-blur-xl rounded-xl p-4 space-y-3 border border-purple-500/30">
                  <h3 className="font-semibold text-purple-400 flex items-center text-sm">
                    <Route className="w-4 h-4 mr-2" />
                    ADD EDGE
                  </h3>
                  <p className="text-xs text-purple-300/60">Selected: {selectedNodes.length > 0 ? selectedNodes.join(', ') : 'None'}</p>
                  <div className="flex space-x-2">
                    <input
                      type="number"
                      value={newEdgeWeight}
                      onChange={(e) => setNewEdgeWeight(Number(e.target.value))}
                      placeholder="Weight"
                      min="0.1"
                      step="0.1"
                      className="w-20 px-3 py-2 bg-black/50 border border-purple-500/30 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 text-purple-300 text-sm"
                    />
                    <button
                      onClick={handleAddEdge}
                      disabled={selectedNodes.length !== 2}
                      className="flex-1 px-3 py-2 bg-purple-500/20 text-purple-400 rounded-lg hover:bg-purple-500/30 disabled:bg-gray-800/20 disabled:text-gray-600 disabled:cursor-not-allowed transition-all border border-purple-500/50 shadow-lg shadow-purple-500/20 text-sm"
                    >
                      Add Edge
                    </button>
                  </div>
                </div>

                {/* Find shortest path */}
                <div className="bg-gray-900/40 backdrop-blur-xl rounded-xl p-4 space-y-3 border border-pink-500/30">
                  <h3 className="font-semibold text-pink-400 text-sm">FIND SHORTEST PATH</h3>
                  <button
                    onClick={handleFindPath}
                    disabled={selectedNodes.length !== 2}
                    className="w-full px-4 py-3 bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-pink-400 rounded-lg hover:from-pink-500/30 hover:to-purple-500/30 disabled:from-gray-800/20 disabled:to-gray-800/20 disabled:text-gray-600 disabled:cursor-not-allowed transition-all duration-200 flex items-center justify-center space-x-2 border border-pink-500/50 shadow-lg shadow-pink-500/20 font-bold"
                  >
                    <Play className="w-5 h-5" />
                    <span>EXECUTE</span>
                  </button>

                  {shortestPath.length > 0 && (
                    <div className="mt-4 p-4 bg-black/50 rounded-lg border border-pink-500/30 shadow-lg shadow-pink-500/10">
                      <p className="text-xs font-medium text-pink-300 mb-2">OPTIMAL PATH:</p>
                      <p className="text-pink-400 font-mono text-sm mb-3">{shortestPath.join(' → ')}</p>
                      <div className="flex justify-between items-center pt-2 border-t border-pink-500/20">
                        <span className="text-xs text-pink-300/60">DISTANCE:</span>
                        <span className="font-bold text-pink-400 text-lg">{pathDistance}</span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Save map */}
                <div className="bg-gray-900/40 backdrop-blur-xl rounded-xl p-4 space-y-3 border border-green-500/30">
                  <h3 className="font-semibold text-green-400 flex items-center text-sm">
                    <Save className="w-4 h-4 mr-2" />
                    SAVE MAP
                  </h3>
                  <div className="flex space-x-2">
                    <input
                      type="text"
                      value={mapName}
                      onChange={(e) => setMapName(e.target.value)}
                      placeholder="Map name"
                      className="flex-1 px-3 py-2 bg-black/50 border border-green-500/30 rounded-l-lg focus:outline-none focus:ring-2 focus:ring-green-500 text-green-300 placeholder-green-700 text-sm"
                      onKeyPress={(e) => e.key === 'Enter' && handleSaveMap()}
                    />
                    <button
                      onClick={handleSaveMap}
                      aria-label="Save map"
                      className="w-10 h-10 flex items-center justify-center bg-green-500/20 text-green-400 rounded-r-lg hover:bg-green-500/30 transition-all border border-green-500/50 shadow-lg shadow-green-500/20"
                    >
                      <Save className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Graph stats and nodes list */}
                <div className="bg-gray-900/40 backdrop-blur-xl rounded-xl p-4 border border-yellow-500/30">
                  <h3 className="font-semibold text-yellow-400 mb-3 text-sm">GRAPH STATS</h3>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between items-center p-2 bg-black/30 rounded border border-yellow-500/20">
                      <span className="text-yellow-300/60">NODES:</span>
                      <span className="font-bold text-yellow-400 text-lg">{nodes.length}</span>
                    </div>
                    <div className="flex justify-between items-center p-2 bg-black/30 rounded border border-yellow-500/20">
                      <span className="text-yellow-300/60">EDGES:</span>
                      <span className="font-bold text-yellow-400 text-lg">{edges.length}</span>
                    </div>
                    <div className="flex justify-between items-center p-2 bg-black/30 rounded border border-yellow-500/20">
                      <span className="text-yellow-300/60">SELECTED:</span>
                      <span className="font-bold text-yellow-400 text-lg">{selectedNodes.length}</span>
                    </div>
                  </div>
                </div>

                {nodes.length > 0 && (
                  <div className="bg-gray-900/40 backdrop-blur-xl rounded-xl p-4 border border-cyan-500/30">
                    <h3 className="font-semibold text-cyan-400 mb-3 text-sm">NODES</h3>
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {nodes.map(node => (
                        <div key={node.id} className="flex items-center justify-between p-2 bg-black/30 rounded border border-cyan-500/20 hover:border-cyan-500/40 transition-all">
                          <span className="font-mono text-sm text-cyan-300">{node.label}</span>
                          <button
                            onClick={() => handleDeleteNode(node.id)}
                            aria-label={`Delete ${node.label}`}
                            className="text-red-400 hover:text-red-300 transition-colors p-1 rounded hover:bg-red-500/10"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
