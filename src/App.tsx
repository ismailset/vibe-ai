import React, { useState, useEffect, useRef } from 'react';
import { 
  Sparkles, 
  Plus, 
  Search, 
  ArrowRight, 
  Network, 
  ZoomIn, 
  ZoomOut, 
  Maximize, 
  Trash2, 
  ChevronRight, 
  ChevronDown, 
  Download, 
  RefreshCw, 
  User, 
  Bot, 
  FileText, 
  HelpCircle, 
  FolderOpen, 
  X,
  MapPin,
  Flame,
  Layout,
  Layers,
  ChevronLeft
} from 'lucide-react';

interface MindNode {
  id: string;
  parentId: string | null;
  title: string;
  description: string;
  facts: string[];
  questions: string[];
  depth: number;
  expanded: boolean;
  colorTheme: string;
}

interface SavedMap {
  id: string;
  name: string;
  nodes: MindNode[];
  createdAt: string;
}

interface ChatMessage {
  role: 'user' | 'model';
  content: string;
  timestamp: string;
}

// Layout coordinate node interface
interface NodePosition {
  x: number;
  y: number;
}

// Preset seeds for immediate experiences
const SAMPLE_SEEDS = [
  { label: "⚛️ Quantum Computing", topic: "Quantum Computing" },
  { label: "🧬 CRISPR Gene Editing", topic: "CRISPR Gene Editing" },
  { label: "🎭 Japanese Noh Theatre", topic: "Japanese Noh Theatre" },
  { label: "🍝 Chemistry of Sourdough", topic: "Chemistry of Sourdough Bread" }
];

export default function App() {
  // State managers
  const [nodes, setNodes] = useState<MindNode[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [generatingNodeId, setGeneratingNodeId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSeeding, setIsSeeding] = useState(false);
  const [savedMaps, setSavedMaps] = useState<Record<string, SavedMap>>({});
  const [activeMapId, setActiveMapId] = useState<string | null>(null);

  // Canvas zoom/pan state
  const [translateX, setTranslateX] = useState(100);
  const [translateY, setTranslateY] = useState(150);
  const [zoom, setZoom] = useState(0.85);
  const [isDraggingCanvas, setIsDraggingCanvas] = useState(false);
  const dragStart = useRef({ x: 0, y: 0 });
  const workspaceRef = useRef<HTMLDivElement>(null);

  // Chat/tutor state
  const [chatHistory, setChatHistory] = useState<Record<string, ChatMessage[]>>({});
  const [chatInput, setChatInput] = useState('');
  const [isTutorLoading, setIsTutorLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  // UI state
  const [showSavedList, setShowSavedList] = useState(false);

  // Load saved maps on mount
  useEffect(() => {
    const loadedSaves = localStorage.getItem('auramaps_saves');
    const loadedActiveId = localStorage.getItem('auramaps_active_id');
    if (loadedSaves) {
      try {
        const parsed = JSON.parse(loadedSaves);
        setSavedMaps(parsed);
        if (loadedActiveId && parsed[loadedActiveId]) {
          setActiveMapId(loadedActiveId);
          setNodes(parsed[loadedActiveId].nodes);
        }
      } catch (e) {
        console.error('Error parsing loaded maps', e);
      }
    }
  }, []);

  // Save map whenever nodes list updates
  useEffect(() => {
    if (nodes.length > 0) {
      const root = nodes.find(n => !n.parentId);
      if (!root) return;

      const mapId = activeMapId || 'map_' + Math.random().toString(36).substring(2, 9);
      const mapName = root.title;

      const updatedSaves = {
        ...savedMaps,
        [mapId]: {
          id: mapId,
          name: mapName,
          nodes,
          createdAt: savedMaps[mapId]?.createdAt || new Date().toLocaleString()
        }
      };

      setSavedMaps(updatedSaves);
      if (!activeMapId) {
        setActiveMapId(mapId);
      }
      localStorage.setItem('auramaps_saves', JSON.stringify(updatedSaves));
      localStorage.setItem('auramaps_active_id', mapId);
    }
  }, [nodes]);

  // Scroll to chat bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory, selectedNodeId, isTutorLoading]);

  // Compute positions of nodes dynamically using vertical centering tree strategy
  const nodePositions: Record<string, NodePosition> = {};
  if (nodes.length > 0) {
    const rootNode = nodes.find(n => !n.parentId);
    if (rootNode) {
      const nodeMap = new Map<string, MindNode>();
      const parentToChildren = new Map<string, string[]>();

      nodes.forEach(n => {
        nodeMap.set(n.id, n);
        if (n.parentId) {
          if (!parentToChildren.has(n.parentId)) {
            parentToChildren.set(n.parentId, []);
          }
          parentToChildren.get(n.parentId)!.push(n.id);
        }
      });

      const heights: Record<string, number> = {};
      const CARD_HEIGHT = 150;
      const CARD_WIDTH = 280; // approximate measurements
      const GAP_Y = 32;

      // Vertical sizing heuristic
      const calcHeight = (id: string): number => {
        const node = nodeMap.get(id);
        const children = parentToChildren.get(id) || [];
        const isExpanded = node?.expanded === true;

        if (children.length === 0 || !isExpanded) {
          heights[id] = CARD_HEIGHT;
          return CARD_HEIGHT;
        }

        let childSum = 0;
        children.forEach(cid => {
          childSum += calcHeight(cid);
        });
        childSum += (children.length - 1) * GAP_Y;

        heights[id] = Math.max(CARD_HEIGHT, childSum);
        return heights[id];
      };

      // Coordinate plotter
      const assignCoords = (id: string, currentX: number, centerY: number) => {
        nodePositions[id] = { x: currentX, y: centerY };

        const node = nodeMap.get(id);
        const children = parentToChildren.get(id) || [];
        const isExpanded = node?.expanded === true;

        if (children.length > 0 && isExpanded) {
          const nextX = currentX + CARD_WIDTH + 140; // horizontal stepping
          const subtreeHeight = heights[id];
          let startY = centerY - (subtreeHeight / 2);

          children.forEach(cid => {
            const childHeight = heights[cid];
            const childCenterY = startY + (childHeight / 2);
            assignCoords(cid, nextX, childCenterY);
            startY += childHeight + GAP_Y;
          });
        }
      };

      calcHeight(rootNode.id);
      // Anchor root at visual center left
      assignCoords(rootNode.id, 60, heights[rootNode.id] / 2 + 60);
    }
  }

  // Seeding/Starting a pristine map
  const handleSeedMap = async (topic: string) => {
    if (!topic.trim()) return;
    setIsSeeding(true);
    setSelectedNodeId(null);
    setNodes([]);
    setChatHistory({});
    
    try {
      const response = await fetch('/api/expand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ concept: topic })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Server error occurred');
      }

      const data = await response.json();

      const rootId = 'root_' + Math.random().toString(36).substring(2, 9);
      
      const subtopicThemes = [
        'bg-emerald-50 border-emerald-200 text-emerald-950 focus-within:ring-emerald-400',
        'bg-amber-50 border-amber-200 text-amber-950 focus-within:ring-amber-400',
        'bg-sky-50 border-sky-300 text-sky-950 focus-within:ring-sky-400',
        'bg-rose-50 border-rose-200 text-rose-950 focus-within:ring-rose-400',
      ];

      const rootNode: MindNode = {
        id: rootId,
        parentId: null,
        title: topic,
        description: data.description,
        facts: [],
        questions: [],
        depth: 0,
        expanded: true,
        colorTheme: 'bg-indigo-50 border-indigo-200 text-indigo-950 focus-within:ring-indigo-400'
      };

      const directChildren: MindNode[] = (data.subtopics || []).map((st: any, idx: number) => ({
        id: 'node_' + Math.random().toString(36).substring(2, 9),
        parentId: rootId,
        title: st.title,
        description: st.description,
        facts: st.facts || [],
        questions: st.questions || [],
        depth: 1,
        expanded: false,
        colorTheme: subtopicThemes[idx % subtopicThemes.length]
      }));

      // Generate pristine map
      const newMapId = 'map_' + Math.random().toString(36).substring(2, 9);
      setActiveMapId(newMapId);
      setNodes([rootNode, ...directChildren]);
      
      // Auto-select root Node
      setSelectedNodeId(rootId);
      
      // Reset navigation center
      setTranslateX(140);
      setTranslateY(180);
      setZoom(0.85);

    } catch (e: any) {
      console.error(e);
      alert('Failed to construct Map seed: ' + e.message);
    } finally {
      setIsSeeding(false);
    }
  };

  // Expand node dynamic branches
  const handleToggleExpandBranch = async (nodeId: string) => {
    const node = nodes.find(n => n.id === nodeId);
    if (!node) return;

    const childNodes = nodes.filter(n => n.parentId === nodeId);
    if (childNodes.length > 0) {
      // Toggle client state directly
      setNodes(prev => prev.map(n => n.id === nodeId ? { ...n, expanded: !n.expanded } : n));
      return;
    }

    // Call server to generate child branches
    setGeneratingNodeId(nodeId);
    try {
      // Trace lineage Context Path for better AI relevance
      const contextPath: string[] = [];
      let nextParent: MindNode | undefined = node;
      while (nextParent) {
        contextPath.unshift(nextParent.title);
        nextParent = nodes.find(n => n.id === nextParent?.parentId);
      }

      const response = await fetch('/api/expand', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          concept: node.title,
          contextHistory: contextPath
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Server call failed');
      }

      const data = await response.json();

      const subtopicThemes = [
        'bg-emerald-50 border-emerald-200 text-emerald-950 focus-within:ring-emerald-400',
        'bg-amber-50 border-amber-200 text-amber-950 focus-within:ring-amber-400',
        'bg-sky-50 border-sky-300 text-sky-950 focus-within:ring-sky-400',
        'bg-rose-50 border-rose-200 text-rose-950 focus-within:ring-rose-400',
      ];

      const newChildren: MindNode[] = (data.subtopics || []).map((st: any, idx: number) => ({
        id: 'node_' + Math.random().toString(36).substring(2, 9),
        parentId: nodeId,
        title: st.title,
        description: st.description,
        facts: st.facts || [],
        questions: st.questions || [],
        depth: node.depth + 1,
        expanded: false,
        colorTheme: subtopicThemes[idx % subtopicThemes.length]
      }));

      setNodes(prev => {
        const updated = prev.map(n => {
          if (n.id === nodeId) {
            return {
              ...n,
              description: data.description || n.description,
              expanded: true
            };
          }
          return n;
        });
        return [...updated, ...newChildren];
      });

      setSelectedNodeId(nodeId);

    } catch (e: any) {
      console.error(e);
      alert('Unable to expand concept branch: ' + e.message);
    } finally {
      setGeneratingNodeId(null);
    }
  };

  // Drag and drop / slide Canvas handler
  const handleCanvasMouseDown = (e: React.MouseEvent) => {
    // Escape action on clicking child panels
    if ((e.target as HTMLElement).closest('.interactive-card') || (e.target as HTMLElement).closest('.panel-no-drag')) return;
    setIsDraggingCanvas(true);
    dragStart.current = { x: e.clientX - translateX, y: e.clientY - translateY };
  };

  const handleCanvasMouseMove = (e: React.MouseEvent) => {
    if (!isDraggingCanvas) return;
    setTranslateX(e.clientX - dragStart.current.x);
    setTranslateY(e.clientY - dragStart.current.y);
  };

  const handleCanvasMouseUp = () => {
    setIsDraggingCanvas(false);
  };

  // Refit viewport coordinates
  const handleRefitViewport = () => {
    if (nodes.length === 0) return;
    const root = nodes.find(n => !n.parentId);
    if (root && nodePositions[root.id]) {
      setTranslateX(160);
      setTranslateY(180);
      setZoom(0.85);
    }
  };

  // Delete node branch cleanly (Recursive prune)
  const handleDeleteNodeBranch = (nodeId: string) => {
    const confirmPrune = confirm("Prune this concept branch from the mindmap?");
    if (!confirmPrune) return;

    const childrenIdsToPrune = new Set<string>();
    const findChildrenKeys = (id: string) => {
      nodes.filter(n => n.parentId === id).forEach(child => {
        childrenIdsToPrune.add(child.id);
        findChildrenKeys(child.id);
      });
    };

    findChildrenKeys(nodeId);
    
    // Also include target ID
    childrenIdsToPrune.add(nodeId);

    const isRoot = !nodes.find(n => n.id === nodeId)?.parentId;

    if (isRoot) {
      // Wipe map completely
      setNodes([]);
      setSelectedNodeId(null);
      if (activeMapId) {
        const updated = { ...savedMaps };
        delete updated[activeMapId];
        setSavedMaps(updated);
        localStorage.setItem('auramaps_saves', JSON.stringify(updated));
        localStorage.removeItem('auramaps_active_id');
        setActiveMapId(null);
      }
    } else {
      // Modify parent's expand status
      const targetNode = nodes.find(n => n.id === nodeId);
      setNodes(prev => {
        const filtered = prev.filter(n => !childrenIdsToPrune.has(n.id));
        return filtered.map(n => {
          if (n.id === targetNode?.parentId) {
            const siblingsOfDeleted = filtered.filter(sib => sib.parentId === n.id);
            return {
              ...n,
              expanded: siblingsOfDeleted.length > 0 ? n.expanded : false
            };
          }
          return n;
        });
      });
      if (selectedNodeId && childrenIdsToPrune.has(selectedNodeId)) {
        setSelectedNodeId(targetNode?.parentId || null);
      }
    }
  };

  // AI Learning Tutor conversational proxy
  const handleSendTutorMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !selectedNodeId) return;

    const activeNode = nodes.find(n => n.id === selectedNodeId);
    if (!activeNode) return;

    const userMsg: ChatMessage = {
      role: 'user',
      content: chatInput,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    const nodeChatHistory = chatHistory[selectedNodeId] || [];
    const updatedHistory = [...nodeChatHistory, userMsg];

    setChatHistory(prev => ({
      ...prev,
      [selectedNodeId]: updatedHistory
    }));
    setChatInput('');
    setIsTutorLoading(true);

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userMsg.content,
          selectedNode: {
            title: activeNode.title,
            description: activeNode.description
          },
          history: nodeChatHistory
        })
      });

      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.error || 'Server failed to reply');
      }

      const data = await response.json();

      const modelMsg: ChatMessage = {
        role: 'model',
        content: data.text || 'No explanation retrieved.',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };

      setChatHistory(prev => ({
        ...prev,
        [selectedNodeId]: [...updatedHistory, modelMsg]
      }));

    } catch (e: any) {
      console.error(e);
      const errorMsg: ChatMessage = {
        role: 'model',
        content: '🚨 AI Tutor Connection Error: ' + e.message,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setChatHistory(prev => ({
        ...prev,
        [selectedNodeId]: [...updatedHistory, errorMsg]
      }));
    } finally {
      setIsTutorLoading(false);
    }
  };

  // Load a Saved Map
  const handleLoadSavedMap = (mapId: string) => {
    const map = savedMaps[mapId];
    if (map) {
      setActiveMapId(mapId);
      setNodes(map.nodes);
      setSelectedNodeId(map.nodes.find(n => !n.parentId)?.id || null);
      setShowSavedList(false);
      handleRefitViewport();
    }
  };

  // Delete saved map
  const handleDeleteSavedMap = (mapId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const confirmDelete = confirm("Permanently delete this saved mindmap layout?");
    if (!confirmDelete) return;

    const updated = { ...savedMaps };
    delete updated[mapId];
    setSavedMaps(updated);
    localStorage.setItem('auramaps_saves', JSON.stringify(updated));

    if (activeMapId === mapId) {
      setNodes([]);
      setSelectedNodeId(null);
      setActiveMapId(null);
      localStorage.removeItem('auramaps_active_id');
    }
  };

  // Start pristine brand-new empty canvas
  const handleResetToDashboard = () => {
    setNodes([]);
    setSelectedNodeId(null);
    setSearchQuery('');
    setActiveMapId(null);
    localStorage.removeItem('auramaps_active_id');
  };

  // Export path tree to elegant notebook MD file
  const handleExportToMarkdown = () => {
    if (nodes.length === 0) return;
    const root = nodes.find(n => !n.parentId);
    if (!root) return;

    let md = `# Concept Mapping Notebook: ${root.title}\n`;
    md += `*Generated dynamic learning paths powered by AI Mind Mapper*\n`;
    md += `*Created: ${new Date().toLocaleDateString()}*\n\n`;
    md += `-------\n\n`;

    const exportBranch = (currId: string, depthPrefix: string) => {
      const node = nodes.find(n => n.id === currId);
      if (!node) return;

      md += `${depthPrefix}## ${node.title}\n`;
      md += `*Description*: ${node.description}\n\n`;

      if (node.facts && node.facts.length > 0) {
        md += `#### Key Real-World Facts & Insights\n`;
        node.facts.forEach(f => {
          md += `- ${f}\n`;
        });
        md += `\n`;
      }

      if (node.questions && node.questions.length > 0) {
        md += `#### Thought Stimulation Questions\n`;
        node.questions.forEach(q => {
          md += `- *${q}*\n`;
        });
        md += `\n`;
      }

      // Check for chat session transcripts
      const chats = chatHistory[node.id];
      if (chats && chats.length > 0) {
        md += `#### AI Tutor Consultations\n`;
        chats.forEach(c => {
          md += `**[${c.role === 'user' ? 'Student' : 'AI Tutor'}]**: ${c.content}\n\n`;
        });
      }

      md += `-------\n\n`;

      // Export recursively
      const children = nodes.filter(n => n.parentId === currId);
      children.forEach(c => {
        exportBranch(c.id, depthPrefix + "#");
      });
    };

    exportBranch(root.id, "#");

    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${root.title.replace(/\s+/g, '_')}_Study_Notebook.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const selectedNode = nodes.find(n => n.id === selectedNodeId);

  return (
    <div className="flex flex-col h-screen overflow-hidden bg-slate-50 font-sans text-slate-800">
      
      {/* Dynamic Header Overlay Panel */}
      <header className="flex items-center justify-between px-5 py-3 border-b border-slate-200 bg-white/95 backdrop-blur-md z-20 shrink-0 select-none">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-indigo-600 text-white shadow-md shadow-indigo-100">
            <Network className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 leading-tight">AI Mind Mapper</h1>
            <p className="text-xs text-slate-500 font-medium">Infinite Conceptual Explorations • Powered by Gemini</p>
          </div>
        </div>

        {/* Saved Map Selector and Utilities */}
        <div className="flex items-center gap-3">
          {nodes.length > 0 && (
            <button 
              onClick={handleExportToMarkdown}
              className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg transition-colors cursor-pointer"
              title="Download structured markdown notebook study guide"
              id="export-md-btn"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export Study Notebook</span>
            </button>
          )}

          <div className="relative">
            <button
              onClick={() => setShowSavedList(!showSavedList)}
              className="flex items-center gap-2 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-100 rounded-lg transition-colors cursor-pointer"
              id="saved-maps-dropdown-btn"
            >
              <FolderOpen className="w-4 h-4" />
              <span>Saved Maps ({Object.keys(savedMaps).length})</span>
              <ChevronDown className="w-3 h-3" />
            </button>

            {showSavedList && (
              <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-y-auto bg-white rounded-xl shadow-xl border border-slate-200 z-50 p-2 py-4 panel-no-drag">
                <div className="flex justify-between items-center px-3 pb-3 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-800">Your Mindmaps</h3>
                  <button 
                    onClick={() => setShowSavedList(false)}
                    className="p-1 text-slate-400 hover:text-slate-600 rounded-full"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                
                <div className="mt-2 space-y-1">
                  {Object.keys(savedMaps).length === 0 ? (
                    <p className="text-center text-xs text-slate-400 py-6">No saved conceptual maps yet.</p>
                  ) : (
                    (Object.values(savedMaps) as SavedMap[]).map(m => (
                      <div
                        key={m.id}
                        onClick={() => handleLoadSavedMap(m.id)}
                        className={`flex items-center justify-between p-2.5 rounded-lg group text-left cursor-pointer transition-colors ${
                          activeMapId === m.id ? 'bg-indigo-50/60 text-indigo-950 font-medium' : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="min-w-0 pr-3">
                          <p className="text-xs font-semibold truncate leading-normal">{m.name}</p>
                          <p className="text-[10px] text-slate-400 mt-0.5">{m.createdAt}</p>
                        </div>
                        <button
                          onClick={(e) => handleDeleteSavedMap(m.id, e)}
                          className="opacity-0 group-hover:opacity-100 p-1.5 text-slate-400 hover:text-rose-600 rounded-md transition-all hover:bg-rose-50"
                          title="Delete saved layout"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          {nodes.length > 0 && (
            <button
              onClick={handleResetToDashboard}
              className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer"
              id="new-map-btn"
            >
              New Concept
            </button>
          )}
        </div>
      </header>

      {/* Main Workspace Frame container */}
      <div className="flex flex-1 relative overflow-hidden bg-slate-50 select-none">
        
        {/* LANDING / EMPTY SEEDING STATE */}
        {nodes.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 z-10 bg-slate-50 select-text">
            {/* Soft decorative background visuals */}
            <div className="absolute inset-x-0 top-1/4 h-80 bg-radial from-indigo-500/5 to-transparent blur-3xl rounded-full" />
            
            <div className="relative w-full max-w-xl text-center space-y-8 animate-fade-in px-4">
              <div className="space-y-3">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-100 rounded-full">
                  <Sparkles className="w-3 h-3 text-indigo-500" />
                  <span>Unlimited Architectural Branches</span>
                </div>
                <h2 className="text-4xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
                  Explore Any Topic <span className="text-indigo-600">Infinitely</span>
                </h2>
                <p className="text-sm text-slate-500 max-w-md mx-auto leading-relaxed">
                  Type any concept, historical event, skill path, or philosophical idea. Gemini will spark a visual knowledge-tree breakdown. Select, expand, or chat with branches recursively.
                </p>
              </div>

              {/* Seeding Input form */}
              <form 
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSeedMap(searchQuery);
                }}
                className="flex flex-col sm:flex-row gap-2.5 p-1.5 bg-white border border-slate-200 shadow-lg shadow-slate-100 rounded-2xl w-full"
                id="seed-search-form"
              >
                <div className="flex-1 flex items-center gap-3 px-3">
                  <Search className="w-5 h-5 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    placeholder="Enter concept (e.g. Sourdough chemistry, CRISPR gene-editing)..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    disabled={isSeeding}
                    className="w-full text-sm outline-none text-slate-900 placeholder:text-slate-400 bg-transparent py-2.5"
                    maxLength={120}
                    id="seed-input-field"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSeeding || !searchQuery.trim()}
                  className="flex items-center justify-center gap-2 px-6 py-2.5 font-bold text-sm text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-xl shrink-0 transition-colors cursor-pointer"
                  id="seed-submit-btn"
                >
                  {isSeeding ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>Conceptualizing...</span>
                    </>
                  ) : (
                    <>
                      <span>Generate Map</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              {/* Preset Sample Cards */}
              <div className="space-y-3.5">
                <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Or try one of these suggestions</p>
                <div className="flex flex-wrap justify-center gap-2 max-w-lg mx-auto">
                  {SAMPLE_SEEDS.map((sample, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setSearchQuery(sample.topic);
                        handleSeedMap(sample.topic);
                      }}
                      disabled={isSeeding}
                      className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-indigo-950 bg-white hover:bg-indigo-50/50 hover:border-indigo-200 border border-slate-200 hover:shadow-sm rounded-xl transition-all duration-200 cursor-pointer"
                    >
                      {sample.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* CANVAS WORKSPACE STAGE */}
        {nodes.length > 0 && (
          <div 
            ref={workspaceRef}
            onMouseDown={handleCanvasMouseDown}
            onMouseMove={handleCanvasMouseMove}
            onMouseUp={handleCanvasMouseUp}
            onMouseLeave={handleCanvasMouseUp}
            className={`flex-1 absolute inset-0 overflow-hidden relative select-none ${
              isDraggingCanvas ? 'cursor-grabbing' : 'cursor-grab'
            }`}
            style={{
              backgroundImage: 'radial-gradient(#cbd5e1 1.2px, transparent 1.2px)',
              backgroundSize: '24px 24px'
            }}
          >
            {/* Sliding Scale Canvas Div */}
            <div 
              className="absolute pointer-events-auto"
              style={{
                transform: `translate(${translateX}px, ${translateY}px) scale(${zoom})`,
                transformOrigin: '0 0',
                width: '8000px',
                height: '6000px'
              }}
            >
              
              {/* CANVAS OVERLAY SVG FOR CONNECTION PATH LINES */}
              <svg 
                className="absolute inset-0 pointer-events-none"
                style={{ width: '100%', height: '100%' }}
              >
                <defs>
                  {/* Glowing dynamic pulse gradient */}
                  <linearGradient id="curveGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#6366f1" stopOpacity="0.8" />
                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.8" />
                  </linearGradient>
                </defs>
                {nodes.map(node => {
                  if (!node.parentId || !nodePositions[node.id] || !nodePositions[node.parentId]) return null;
                  
                  const childPos = nodePositions[node.id];
                  const parentPos = nodePositions[node.parentId];

                  // Left/Right center edges calculated mathematically
                  const startX = parentPos.x + 280; // card width
                  const startY = parentPos.y + 70;  // half card height
                  const endX = childPos.x;
                  const endY = childPos.y + 70;     // half child height

                  // Cubic Bezier curve offsets configuration
                  const controlOffset = Math.abs(endX - startX) * 0.45;
                  const d = `M ${startX} ${startY} C ${startX + controlOffset} ${startY}, ${endX - controlOffset} ${endY}, ${endX} ${endY}`;

                  const isConnectingToSelected = selectedNodeId === node.id || selectedNodeId === node.parentId;

                  return (
                    <g key={`path-${node.id}`}>
                      {/* Interactive background shadow curve */}
                      <path
                        d={d}
                        fill="none"
                        stroke={isConnectingToSelected ? '#e0e7ff' : '#f1f5f9'}
                        strokeWidth={isConnectingToSelected ? 8 : 4}
                        className="transition-all duration-300"
                      />
                      {/* Active foreground colored curve */}
                      <path
                        d={d}
                        fill="none"
                        stroke={isConnectingToSelected ? 'url(#curveGradient)' : '#cbd5e1'}
                        strokeWidth={isConnectingToSelected ? 3 : 2}
                        strokeDasharray={isConnectingToSelected ? "none" : "none"}
                        className="transition-all duration-300"
                      />
                      {/* Moving pulse dot animation for highlighted paths */}
                      {isConnectingToSelected && (
                        <circle r="4" fill="#10b981">
                          <animateMotion dur="3s" repeatCount="indefinite" path={d} />
                        </circle>
                      )}
                    </g>
                  );
                })}
              </svg>

              {/* PLOTTED TREE CARDS */}
              {nodes.map(node => {
                const pos = nodePositions[node.id];
                if (!pos) return null;

                const isSelected = selectedNodeId === node.id;
                const siblingsCount = nodes.filter(n => n.parentId === node.id).length;
                const isGenerating = generatingNodeId === node.id;

                return (
                  <div
                    key={node.id}
                    className="absolute select-text interactive-card"
                    style={{ 
                      left: `${pos.x}px`, 
                      top: `${pos.y}px`,
                      width: '280px',
                      height: '140px'
                    }}
                  >
                    <div 
                      onClick={() => setSelectedNodeId(node.id)}
                      className={`h-full flex flex-col justify-between p-3.5 rounded-2xl border-2 text-left cursor-pointer shadow-sm group select-none transition-all duration-300 ${
                        isSelected 
                          ? 'border-indigo-600 bg-white ring-4 ring-indigo-100 shadow-md translate-y-[-2px]' 
                          : 'border-slate-200/90 hover:border-slate-300 bg-white hover:shadow-md hover:translate-y-[-1px]'
                      }`}
                      id={`node-card-${node.id}`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between min-w-0">
                          {/* Level classification badge */}
                          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 text-slate-500 font-mono text-[9px] font-bold uppercase tracking-wider">
                            Level {node.depth}
                          </div>
                          {siblingsCount > 0 && (
                            <span className="text-[10px] text-slate-400 font-semibold">{siblingsCount} branches</span>
                          )}
                        </div>
                        <h3 className="font-bold text-sm text-slate-800 leading-snug tracking-tight truncate group-hover:text-indigo-700 transition-colors">
                          {node.title}
                        </h3>
                        <p className="text-xs text-slate-400 leading-normal line-clamp-2 select-text font-medium select-none">
                          {node.description}
                        </p>
                      </div>

                      {/* Expand / Collapse Button Pill */}
                      <div 
                        className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100/60"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          onClick={() => handleToggleExpandBranch(node.id)}
                          disabled={isGenerating}
                          className={`flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold rounded-lg cursor-pointer transition-all ${
                            siblingsCount > 0 
                              ? node.expanded 
                                ? 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                                : 'bg-indigo-50 hover:bg-indigo-100 text-indigo-700'
                              : 'bg-indigo-50 hover:bg-indigo-100 border border-indigo-100/30 text-indigo-700 shadow-sm'
                          }`}
                          id={`node-expand-btn-${node.id}`}
                        >
                          {isGenerating ? (
                            <>
                              <RefreshCw className="w-3 h-3 animate-spin text-indigo-500" />
                              <span>Thinking...</span>
                            </>
                          ) : siblingsCount > 0 ? (
                            <>
                              {node.expanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                              <span>{node.expanded ? "Collapse" : "Show branches"}</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3 h-3 text-indigo-500" />
                              <span>Expand Concept</span>
                            </>
                          )}
                        </button>

                        <button
                          onClick={() => setSelectedNodeId(node.id)}
                          className="text-[11px] font-bold text-slate-500 hover:text-slate-800 hover:underline px-1.5 py-1 cursor-pointer"
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

            </div>

            {/* FLOATING ZOOM AND HELP CONTROLLER BOARD */}
            <div className="absolute bottom-5 left-5 flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl shadow-lg z-20 panel-no-drag select-none">
              <button
                onClick={() => setZoom(z => Math.max(0.4, z - 0.15))}
                className="p-2 text-slate-600 hover:text-indigo-600 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                title="Zoom Out"
                id="zoom-out-btn"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <div className="px-2 font-mono text-[11px] font-bold text-slate-500 select-none min-w-[50px] text-center">
                {Math.round(zoom * 100)}%
              </div>
              <button
                onClick={() => setZoom(z => Math.min(2.0, z + 0.15))}
                className="p-2 text-slate-600 hover:text-indigo-600 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                title="Zoom In"
                id="zoom-in-btn"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <div className="w-px h-5 bg-slate-200 mx-1" />
              <button
                onClick={handleRefitViewport}
                className="p-2 text-slate-600 hover:text-indigo-600 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1 cursor-pointer"
                title="Fit root to viewport"
                id="fit-view-btn"
              >
                <Maximize className="w-4 h-4" />
                <span className="text-[10px] font-bold pr-1">Fit</span>
              </button>
            </div>

            {/* Quick Map Seeder Bar */}
            <div className="absolute top-5 left-5 hidden md:flex items-center gap-1 p-1.5 bg-white border border-slate-200 shadow-md rounded-xl z-20 panel-no-drag select-none">
              <form 
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSeedMap(searchQuery);
                }}
                className="flex items-center gap-2"
              >
                <div className="flex items-center gap-2 px-1 text-slate-400">
                  <Search className="w-3.5 h-3.5" />
                  <input
                    type="text"
                    placeholder="Wipe & study new concept..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="outline-none bg-transparent text-xs text-slate-800 placeholder:text-slate-400 w-44 font-semibold"
                    maxLength={100}
                    disabled={isSeeding}
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSeeding || !searchQuery.trim()}
                  className="px-2 py-1 bg-indigo-600 hover:bg-indigo-700 text-[10px] font-extrabold text-white rounded-lg transition-colors disabled:bg-slate-200 cursor-pointer"
                >
                  {isSeeding ? 'Seeding...' : 'Seed'}
                </button>
              </form>
            </div>
            
          </div>
        )}

        {/* DETAILS DRAWER & AI LEARNING TUTOR SIDEBAR */}
        {selectedNode && (
          <aside 
            className="w-full md:w-96 border-l border-slate-200 bg-white h-full flex flex-col shadow-xl z-20 shrink-0 relative animate-slide-in panel-no-drag select-text"
            id="details-sidebar"
          >
            {/* Header Details Panel Info */}
            <div className="p-4 border-b border-slate-100 shrink-0">
              <div className="flex justify-between items-start gap-2">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] uppercase font-mono font-bold bg-indigo-50 text-indigo-700 tracking-wider">
                      Selected Node • Depth {selectedNode.depth}
                    </span>
                  </div>
                  <h2 className="text-base font-extrabold text-slate-900 tracking-tight leading-tight select-all truncate">
                    {selectedNode.title}
                  </h2>
                </div>
                <button 
                  onClick={() => setSelectedNodeId(null)}
                  className="p-1 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
                  title="Close sidebar"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable details deck content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-5 bg-slate-50/50">
              
              {/* Concept breakdown Pitch */}
              <div className="bg-white p-3.5 border border-slate-200/60 rounded-xl space-y-1.5 shadow-sm">
                <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                  <Layers className="w-3 h-3 text-slate-400" />
                  Conceptual Breakdown
                </span>
                <p className="text-xs leading-relaxed text-slate-600 select-all font-medium">
                  {selectedNode.description}
                </p>
              </div>

              {/* FACTS & INSIGHTS SEGMENT */}
              {selectedNode.facts && selectedNode.facts.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-orange-500 fill-orange-50" />
                    Key Facts & Examples
                  </p>
                  <div className="grid gap-2">
                    {selectedNode.facts.map((fact, fIdx) => (
                      <div 
                        key={fIdx} 
                        className="bg-orange-50/50 border border-orange-100/60 p-3 rounded-xl text-xs text-orange-950 font-medium leading-relaxed shadow-sm transition-all hover:bg-orange-50"
                      >
                        {fact}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* STUDY QUESTIONS SEGMENT */}
              {selectedNode.questions && selectedNode.questions.length > 0 && (
                <div className="space-y-2">
                  <p className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5 text-indigo-500" />
                    Stimulating Questions
                  </p>
                  <div className="space-y-2">
                    {selectedNode.questions.map((quest, qIdx) => (
                      <div 
                        key={qIdx} 
                        className="bg-indigo-50/25 border border-indigo-100/40 p-3 rounded-xl text-xs text-indigo-950 font-medium italic leading-normal shadow-sm"
                      >
                        "{quest}"
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ACTION / BRANCH UTILITIES */}
              <div className="pt-2 border-t border-slate-200/60 flex items-center gap-2">
                <button
                  onClick={() => handleToggleExpandBranch(selectedNode.id)}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-bold bg-white text-indigo-700 hover:bg-indigo-50 border border-slate-200 hover:border-indigo-200 shadow-sm rounded-xl transition-all cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Expand Offspring</span>
                </button>
                <button
                  onClick={() => handleDeleteNodeBranch(selectedNode.id)}
                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 border border-slate-200 hover:border-rose-200 shadow-sm rounded-xl transition-all cursor-pointer"
                  title="Wipe node branch"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              {/* AI LEARNING TUTOR SECTION */}
              <div className="pt-4 border-t border-slate-200">
                <div className="flex items-center gap-2 pb-2">
                  <Bot className="w-4.5 h-4.5 text-indigo-600" />
                  <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-widest">
                    Ask AI Learning Tutor
                  </span>
                </div>

                {/* Chat window contents mapping */}
                <div className="mt-2 bg-slate-100 border border-slate-200/80 rounded-2xl flex flex-col h-72 overflow-hidden shadow-inner">
                  <div className="flex-1 overflow-y-auto p-3 space-y-3">
                    
                    {/* Welcome message bubble */}
                    <div className="flex gap-2.5 items-start">
                      <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0 font-sans select-none">
                        T
                      </div>
                      <div className="max-w-[80%] bg-white border border-slate-100 p-2.5 rounded-2xl rounded-tl-sm text-xs leading-relaxed text-slate-700 font-semibold shadow-sm">
                        Hello! Am your contextual study companion for **{selectedNode.title}**. What parts of this concept should we walk through, or would you like me to write an example?
                      </div>
                    </div>

                    {/* Appended messages history list */}
                    {(chatHistory[selectedNode.id] || []).map((msg, mIdx) => (
                      <div 
                        key={mIdx}
                        className={`flex gap-2.5 items-start ${
                          msg.role === 'user' ? 'justify-end' : ''
                        }`}
                      >
                        {msg.role === 'model' && (
                          <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0 font-sans select-none">
                            T
                          </div>
                        )}
                        <div 
                          className={`max-w-[80%] p-2.5 rounded-2xl text-xs leading-relaxed shadow-sm ${
                            msg.role === 'user'
                              ? 'bg-indigo-600 text-white rounded-tr-sm font-semibold'
                              : 'bg-white border border-slate-100 text-slate-700 rounded-tl-sm'
                          }`}
                        >
                          {msg.role === 'user' ? (
                            <p>{msg.content}</p>
                          ) : (
                            <TutorMarkdown text={msg.content} />
                          )}
                          <span className={`block text-[9px] mt-1 text-[10px] text-right font-medium ${
                            msg.role === 'user' ? 'text-indigo-200' : 'text-slate-400'
                          }`}>
                            {msg.timestamp}
                          </span>
                        </div>
                      </div>
                    ))}

                    {/* Thinking status loading state */}
                    {isTutorLoading && (
                      <div className="flex gap-2.5 items-start animate-pulse">
                        <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-[10px] shrink-0 select-none">
                          T
                        </div>
                        <div className="max-w-[80%] bg-white border border-slate-100 p-2.5 rounded-2xl rounded-tl-xs text-xs font-semibold text-slate-400 italic">
                          Tutor is preparing response...
                        </div>
                      </div>
                    )}
                    <div ref={chatEndRef} />
                  </div>

                  {/* Form input messaging interface */}
                  <form 
                    onSubmit={handleSendTutorMessage}
                    className="p-1 px-1.5 bg-white border-t border-slate-200 flex gap-1 items-center shrink-0"
                  >
                    <input
                      type="text"
                      placeholder="Ask tutor something about this..."
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      disabled={isTutorLoading}
                      className="flex-1 text-xs outline-none bg-transparent px-2.5 py-1.5 font-semibold text-slate-800"
                      maxLength={180}
                    />
                    <button
                      type="submit"
                      disabled={isTutorLoading || !chatInput.trim()}
                      className="p-1.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-200 text-white disabled:text-slate-400 rounded-xl transition-colors cursor-pointer"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </form>
                </div>
              </div>

            </div>
          </aside>
        )}

      </div>
    </div>
  );
}

// Simple dynamic inline Markdown parser component for Tutor explanations
function TutorMarkdown({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-xs leading-relaxed text-slate-700">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          return (
            <li key={i} className="ml-3.5 list-disc pl-0.5 mt-1 font-semibold text-slate-700">
              {formatInlineStyles(trimmed.slice(2))}
            </li>
          );
        }
        if (trimmed.match(/^\d+\.\s/)) {
          const content = trimmed.replace(/^\d+\.\s/, '');
          return (
            <li key={i} className="ml-3.5 list-decimal pl-0.5 mt-1 font-semibold text-slate-700">
              {formatInlineStyles(content)}
            </li>
          );
        }
        if (trimmed === '') return <div key={i} className="h-1.5" />;
        return <p key={i} className="font-semibold text-slate-700">{formatInlineStyles(trimmed)}</p>;
      })}
    </div>
  );
}

// Format double asterisk bold patterns dynamically
function formatInlineStyles(str: string) {
  const parts = str.split(/(\*\*.*?\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={index} className="font-bold text-slate-900 bg-indigo-50/40 px-1 rounded">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return part;
  });
}
