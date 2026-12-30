"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addEdge,
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { toPng } from "html-to-image";
import {
  Circle,
  Database,
  Diamond,
  Download,
  FileText,
  GitBranch,
  ListChecks,
  Save,
  Square,
  Trash2,
  Wand2,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { formatEstimate } from "@/lib/timeline";
import type {
  Flowchart,
  FlowchartEdge,
  FlowchartNode,
  FlowNodeType,
  Task,
} from "@/lib/types";

interface FlowNodeData extends Record<string, unknown> {
  nodeType: FlowNodeType;
  label: string;
  info: string;
  color: string;
  taskId?: string | null;
  taskStatus?: string;
  taskProgress?: number;
  taskDuration?: string;
  taskAssigneeName?: string;
}

type RFNode = Node<FlowNodeData, "flowNode">;
type RFEdge = Edge;

const COLOR_STYLES: Record<
  string,
  { border: string; bg: string; badge: string }
> = {
  slate: {
    border: "border-border-strong",
    bg: "bg-surface",
    badge: "bg-surface-muted text-ink-secondary",
  },
  blue: {
    border: "border-blue-400",
    bg: "bg-blue-50/70",
    badge: "bg-blue-100 text-blue-800",
  },
  emerald: {
    border: "border-emerald-500",
    bg: "bg-emerald-50/70",
    badge: "bg-emerald-100 text-emerald-800",
  },
  amber: {
    border: "border-amber-400",
    bg: "bg-amber-50/70",
    badge: "bg-amber-100 text-amber-800",
  },
  rose: {
    border: "border-rose-400",
    bg: "bg-rose-50/70",
    badge: "bg-rose-100 text-rose-800",
  },
};

function DrawNode({ data, selected }: NodeProps<RFNode>) {
  const palette = COLOR_STYLES[data.color] ?? COLOR_STYLES.slate;
  const ring = selected ? "ring-2 ring-accent ring-offset-1" : "";

  const handles = (
    <>
      <Handle
        type="target"
        position={Position.Top}
        id="t"
        className="!h-2 !w-2 !border-surface !bg-slate-500"
      />
      <Handle
        type="target"
        position={Position.Left}
        id="l"
        className="!h-2 !w-2 !border-surface !bg-slate-500"
      />
      <Handle
        type="source"
        position={Position.Bottom}
        id="b"
        className="!h-2 !w-2 !border-surface !bg-accent"
      />
      <Handle
        type="source"
        position={Position.Right}
        id="r"
        className="!h-2 !w-2 !border-surface !bg-accent"
      />
    </>
  );

  // Start / End oval pill
  if (data.nodeType === "start" || data.nodeType === "end") {
    return (
      <div
        className={`min-w-[130px] rounded-full border-2 px-5 py-2 text-center ${palette.border} ${palette.bg} ${ring}`}
      >
        {handles}
        <div className="text-xs font-semibold text-ink">{data.label}</div>
        {data.info ? (
          <div className="mt-0.5 text-[10px] text-ink-muted">{data.info}</div>
        ) : null}
      </div>
    );
  }

  // Decision diamond
  if (data.nodeType === "decision") {
    return (
      <div className="relative flex h-24 w-36 items-center justify-center">
        {handles}
        <div
          className={`absolute inset-2 rotate-45 border-2 ${palette.border} ${palette.bg} ${ring}`}
        />
        <div className="relative z-10 max-w-[100px] px-1 text-center">
          <div className="text-[11px] font-semibold leading-tight text-ink">
            {data.label}
          </div>
          {data.info ? (
            <div className="mt-0.5 line-clamp-1 text-[9px] text-ink-muted">
              {data.info}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  // Data / DB node
  if (data.nodeType === "data") {
    return (
      <div
        className={`min-w-[165px] max-w-[230px] rounded-md border-2 border-dashed px-3 py-2 ${palette.border} ${palette.bg} ${ring}`}
      >
        {handles}
        <div className="flex items-center gap-1.5">
          <Database className="h-3 w-3 shrink-0 text-ink-muted" />
          <span className="truncate text-xs font-semibold text-ink">
            {data.label}
          </span>
        </div>
        {data.info ? (
          <p className="mt-1 whitespace-pre-wrap text-[10px] leading-snug text-ink-secondary">
            {data.info}
          </p>
        ) : null}
      </div>
    );
  }

  // Note / Info card
  if (data.nodeType === "note") {
    return (
      <div
        className={`min-w-[180px] max-w-[240px] border border-amber-300 bg-amber-50/90 px-3 py-2 ${ring}`}
      >
        {handles}
        <div className="font-mono text-[9px] font-semibold uppercase tracking-wider text-amber-800">
          Note
        </div>
        <div className="mt-0.5 text-xs font-semibold text-ink">
          {data.label}
        </div>
        {data.info ? (
          <p className="mt-1 whitespace-pre-wrap text-[11px] leading-snug text-ink-secondary">
            {data.info}
          </p>
        ) : null}
      </div>
    );
  }

  // Process or Live Task Card
  const isTask = data.nodeType === "task" || Boolean(data.taskId);
  return (
    <div
      className={`min-w-[190px] max-w-[250px] border px-3 py-2 ${palette.border} ${palette.bg} ${ring}`}
    >
      {handles}
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-xs font-semibold text-ink">
          {data.label}
        </span>
        <span
          className={`shrink-0 px-1 py-0.5 font-mono text-[9px] uppercase ${palette.badge}`}
        >
          {isTask ? "task" : "step"}
        </span>
      </div>

      {data.info ? (
        <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-[11px] leading-snug text-ink-secondary">
          {data.info}
        </p>
      ) : null}

      {isTask && data.taskId ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5 border-t border-border pt-1.5 font-mono text-[10px] text-ink-muted tabular-nums">
          <span>
            {data.taskProgress ?? 0}% · {data.taskDuration || "—"}
          </span>
          {data.taskAssigneeName ? (
            <span className="truncate font-sans text-[10px] text-ink-secondary">
              {data.taskAssigneeName}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const nodeTypes = { flowNode: DrawNode };

function toRFNodes(nodes: FlowchartNode[]): RFNode[] {
  return nodes.map((n) => ({
    id: n.id,
    type: "flowNode",
    position: { x: n.pos_x, y: n.pos_y },
    data: {
      nodeType: n.node_type,
      label: n.label,
      info: n.info,
      color: n.color || "slate",
      taskId: n.task_id ?? null,
      taskStatus: n.task_status,
      taskProgress: n.task_progress,
      taskDuration: n.task_duration,
      taskAssigneeName: n.task_assignee_name,
    },
  }));
}

function toRFEdges(edges: FlowchartEdge[]): RFEdge[] {
  return edges.map((e) => ({
    id: e.id,
    source: e.source_node_id,
    target: e.target_node_id,
    label: e.label || undefined,
    type: e.edge_type || "smoothstep",
    markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
    style: { stroke: "#475569", strokeWidth: 1.5 },
    labelStyle: { fontSize: 11, fill: "#0F172A", fontWeight: 500 },
    labelBgStyle: { fill: "#FFFFFF", stroke: "#E2E8F0" },
  }));
}

interface FlowchartViewProps {
  projectId: string;
  projectName: string;
  tasks: Task[];
}

export function FlowchartView({
  projectId,
  projectName,
  tasks,
}: FlowchartViewProps) {
  const queryClient = useQueryClient();
  const canvasRef = useRef<HTMLDivElement | null>(null);

  const [nodes, setNodes, onNodesChange] = useNodesState<RFNode>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<RFEdge>([]);
  const [dirty, setDirty] = useState(false);
  const [savedToast, setSavedToast] = useState(false);
  const [defaultEdgeType, setDefaultEdgeType] = useState<
    "smoothstep" | "straight" | "default"
  >("smoothstep");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const flowQuery = useQuery({
    queryKey: ["flowchart", projectId],
    queryFn: () => api.getFlowchart(projectId),
  });

  useEffect(() => {
    if (flowQuery.data?.flowchart) {
      setNodes(toRFNodes(flowQuery.data.flowchart.nodes));
      setEdges(toRFEdges(flowQuery.data.flowchart.edges));
      setDirty(false);
    }
  }, [flowQuery.data, setNodes, setEdges]);

  const saveMutation = useMutation({
    mutationFn: (payload: Flowchart) => api.saveFlowchart(projectId, payload),
    onSuccess: (res) => {
      setSaveError(null);
      setDirty(false);
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 1800);
      setNodes(toRFNodes(res.flowchart.nodes));
      setEdges(toRFEdges(res.flowchart.edges));
      queryClient.invalidateQueries({ queryKey: ["activities", projectId] });
    },
    onError: (err) => {
      setSaveError(
        err instanceof ApiError ? err.message : "Failed to save flowchart"
      );
    },
  });

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            id: `e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: defaultEdgeType,
            markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 },
            style: { stroke: "#475569", strokeWidth: 1.5 },
          },
          eds
        )
      );
      setDirty(true);
    },
    [defaultEdgeType, setEdges]
  );

  function addShape(type: FlowNodeType) {
    const id = `n-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const defaults: Record<
      FlowNodeType,
      { label: string; color: string; info: string }
    > = {
      start: { label: "Start", color: "emerald", info: "" },
      end: { label: "End", color: "slate", info: "" },
      process: { label: "Process Step", color: "slate", info: "" },
      decision: { label: "Decision?", color: "amber", info: "" },
      data: { label: "Data / Storage", color: "blue", info: "" },
      note: { label: "Info Note", color: "amber", info: "Add detail here" },
      task: { label: "Linked Task", color: "blue", info: "" },
    };
    const d = defaults[type];
    const offset = (nodes.length % 6) * 32;
    const newNode: RFNode = {
      id,
      type: "flowNode",
      position: { x: 120 + offset, y: 80 + offset },
      data: {
        nodeType: type,
        label: d.label,
        info: d.info,
        color: d.color,
        taskId: null,
      },
    };
    setNodes((nds) => [...nds, newNode]);
    setSelectedNodeId(id);
    setSelectedEdgeId(null);
    setDirty(true);
  }

  function generateFromWBS() {
    if (tasks.length === 0) return;
    if (
      nodes.length > 0 &&
      !window.confirm(
        "Replace current canvas with a flowchart generated from your WBS tasks?"
      )
    ) {
      return;
    }

    const genNodes: FlowchartNode[] = [
      {
        id: "start-1",
        node_type: "start",
        label: "Start",
        info: projectName,
        color: "emerald",
        pos_x: 240,
        pos_y: 20,
      },
    ];
    const genEdges: FlowchartEdge[] = [];

    let prevId = "start-1";
    tasks.forEach((t, i) => {
      const nid = `task-${t.id.slice(0, 8)}`;
      const color =
        t.progress >= 100 ? "emerald" : t.progress > 0 ? "blue" : "slate";
      genNodes.push({
        id: nid,
        task_id: t.id,
        node_type: "task",
        label: t.title,
        info: t.description || "",
        color,
        pos_x: 200,
        pos_y: 120 + i * 130,
        task_status: t.status,
        task_progress: t.progress,
        task_duration: formatEstimate(t.estimate_value, t.estimate_unit),
        task_assignee_name: t.assignee_name,
      });
      genEdges.push({
        id: `edge-${prevId}-${nid}`,
        source_node_id: prevId,
        target_node_id: nid,
        label: "",
        edge_type: defaultEdgeType,
      });
      prevId = nid;
    });

    const endId = "end-1";
    genNodes.push({
      id: endId,
      node_type: "end",
      label: "Finish",
      info: "",
      color: "slate",
      pos_x: 240,
      pos_y: 120 + tasks.length * 130,
    });
    genEdges.push({
      id: `edge-${prevId}-${endId}`,
      source_node_id: prevId,
      target_node_id: endId,
      label: "",
      edge_type: defaultEdgeType,
    });

    setNodes(toRFNodes(genNodes));
    setEdges(toRFEdges(genEdges));
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setDirty(true);
  }

  function handleSave() {
    const payload: Flowchart = {
      nodes: nodes.map((n) => ({
        id: n.id,
        task_id: n.data.taskId || null,
        node_type: n.data.nodeType,
        label: n.data.label.trim() || "Untitled",
        info: n.data.info || "",
        color: n.data.color || "slate",
        pos_x: Math.round(n.position.x),
        pos_y: Math.round(n.position.y),
      })),
      edges: edges.map((e) => ({
        id: e.id,
        source_node_id: e.source,
        target_node_id: e.target,
        label: typeof e.label === "string" ? e.label : "",
        edge_type:
          e.type === "straight" || e.type === "default" ? e.type : "smoothstep",
      })),
    };
    saveMutation.mutate(payload);
  }

  async function handleExportPNG() {
    if (!canvasRef.current) return;
    try {
      const dataUrl = await toPng(canvasRef.current, {
        backgroundColor: "#F8FAFC",
        pixelRatio: 2,
      });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `flowchart-${projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
      a.click();
    } catch {
      setSaveError("Could not export PNG from canvas");
    }
  }

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId]
  );
  const selectedEdge = useMemo(
    () => edges.find((e) => e.id === selectedEdgeId) ?? null,
    [edges, selectedEdgeId]
  );

  function updateSelectedNode(patch: Partial<FlowNodeData>) {
    if (!selectedNodeId) return;
    setNodes((nds) =>
      nds.map((n) =>
        n.id === selectedNodeId ? { ...n, data: { ...n.data, ...patch } } : n
      )
    );
    setDirty(true);
  }

  function updateSelectedEdge(patch: Partial<RFEdge>) {
    if (!selectedEdgeId) return;
    setEdges((eds) =>
      eds.map((e) => (e.id === selectedEdgeId ? { ...e, ...patch } : e))
    );
    setDirty(true);
  }

  function deleteSelected() {
    if (selectedNodeId) {
      setNodes((nds) => nds.filter((n) => n.id !== selectedNodeId));
      setEdges((eds) =>
        eds.filter(
          (e) => e.source !== selectedNodeId && e.target !== selectedNodeId
        )
      );
      setSelectedNodeId(null);
      setDirty(true);
    } else if (selectedEdgeId) {
      setEdges((eds) => eds.filter((e) => e.id !== selectedEdgeId));
      setSelectedEdgeId(null);
      setDirty(true);
    }
  }

  return (
    <div className="border border-border bg-surface">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-subtle px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={generateFromWBS}
            disabled={tasks.length === 0}
            className="inline-flex items-center gap-1.5 border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink disabled:opacity-40"
          >
            <Wand2 className="h-3.5 w-3.5" />
            Generate from WBS
          </button>

          <div className="flex items-center gap-1.5">
            <span className="text-ink-muted">Connector</span>
            <select
              value={defaultEdgeType}
              onChange={(e) =>
                setDefaultEdgeType(
                  e.target.value as "smoothstep" | "straight" | "default"
                )
              }
              className="border border-border bg-surface px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none"
            >
              <option value="smoothstep">Orthogonal (Draw.io)</option>
              <option value="straight">Straight</option>
              <option value="default">Curved</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportPNG}
            className="inline-flex items-center gap-1.5 border border-border bg-surface px-2.5 py-1 text-xs font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink"
          >
            <Download className="h-3.5 w-3.5" />
            Export PNG
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saveMutation.isPending}
            className="inline-flex items-center gap-1.5 bg-accent px-3 py-1 text-xs font-medium text-white hover:bg-accent-hover disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saveMutation.isPending
              ? "Saving..."
              : savedToast
                ? "Saved"
                : dirty
                  ? "Save Flow *"
                  : "Save Flow"}
          </button>
        </div>
      </div>

      {saveError ? (
        <div className="border-b border-red-200 bg-red-50 px-4 py-1.5 text-xs text-red-700">
          {saveError}
        </div>
      ) : null}

      {/* 3-pane Draw.io layout: Left Shapes | Center Canvas | Right Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-[170px_1fr_250px]">
        {/* Left Shapes Palette */}
        <aside className="border-b border-border bg-surface-subtle p-2.5 lg:border-b-0 lg:border-r">
          <div className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Shapes
          </div>
          <div className="grid grid-cols-3 gap-1.5 lg:grid-cols-1">
            {(
              [
                { type: "start", label: "Start / End", icon: Circle },
                { type: "process", label: "Process", icon: Square },
                { type: "decision", label: "Decision", icon: Diamond },
                { type: "data", label: "Data / DB", icon: Database },
                { type: "task", label: "WBS Task", icon: ListChecks },
                { type: "note", label: "Info Note", icon: FileText },
              ] as const
            ).map(({ type, label, icon: Icon }) => (
              <button
                key={type}
                type="button"
                onClick={() => addShape(type)}
                className="flex items-center gap-2 border border-border bg-surface px-2.5 py-1.5 text-left text-xs font-medium text-ink-secondary hover:border-accent hover:text-ink"
              >
                <Icon className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
          <p className="mt-3 hidden text-[10px] leading-relaxed text-ink-muted lg:block">
            Drag handles between shapes to draw arrows. Click any node or arrow
            to edit details on the right.
          </p>
        </aside>

        {/* Center Interactive Canvas */}
        <div
          ref={canvasRef}
          className="h-[540px] w-full bg-surface-subtle"
        >
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onNodeDragStop={() => setDirty(true)}
            onNodesDelete={() => setDirty(true)}
            onEdgesDelete={() => setDirty(true)}
            onConnect={onConnect}
            onNodeClick={(_, n) => {
              setSelectedNodeId(n.id);
              setSelectedEdgeId(null);
            }}
            onEdgeClick={(_, e) => {
              setSelectedEdgeId(e.id);
              setSelectedNodeId(null);
            }}
            onPaneClick={() => {
              setSelectedNodeId(null);
              setSelectedEdgeId(null);
            }}
            snapToGrid
            snapGrid={[16, 16]}
            fitView
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={16}
              size={1}
              color="#CBD5E1"
            />
            <Controls />
            <MiniMap
              nodeStrokeWidth={2}
              pannable
              zoomable
              className="!border !border-border !bg-surface"
            />
          </ReactFlow>
        </div>

        {/* Right Inspector Panel */}
        <aside className="border-t border-border bg-surface p-3 lg:border-l lg:border-t-0">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              Inspector
            </span>
            {selectedNode || selectedEdge ? (
              <button
                type="button"
                onClick={deleteSelected}
                className="inline-flex items-center gap-1 text-[11px] text-red-600 hover:underline"
              >
                <Trash2 className="h-3 w-3" />
                Delete
              </button>
            ) : null}
          </div>

          {selectedNode ? (
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                  Label
                </label>
                <input
                  type="text"
                  value={selectedNode.data.label}
                  onChange={(e) => updateSelectedNode({ label: e.target.value })}
                  className="w-full border border-border bg-surface px-2.5 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                  Info / Details
                </label>
                <textarea
                  rows={3}
                  value={selectedNode.data.info}
                  onChange={(e) => updateSelectedNode({ info: e.target.value })}
                  placeholder="Information shown inside node..."
                  className="w-full border border-border bg-surface px-2.5 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                  Shape
                </label>
                <select
                  value={selectedNode.data.nodeType}
                  onChange={(e) =>
                    updateSelectedNode({
                      nodeType: e.target.value as FlowNodeType,
                    })
                  }
                  className="w-full border border-border bg-surface px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                >
                  <option value="start">Start (Oval)</option>
                  <option value="end">End (Oval)</option>
                  <option value="process">Process (Box)</option>
                  <option value="decision">Decision (Diamond)</option>
                  <option value="data">Data / DB</option>
                  <option value="task">WBS Task Card</option>
                  <option value="note">Info Note</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                  Link to WBS Task
                </label>
                <select
                  value={selectedNode.data.taskId ?? ""}
                  onChange={(e) => {
                    const tid = e.target.value || null;
                    const t = tasks.find((x) => x.id === tid);
                    updateSelectedNode({
                      taskId: tid,
                      nodeType: tid ? "task" : selectedNode.data.nodeType,
                      label: t ? t.title : selectedNode.data.label,
                      taskStatus: t?.status,
                      taskProgress: t?.progress,
                      taskDuration: t
                        ? formatEstimate(t.estimate_value, t.estimate_unit)
                        : undefined,
                      taskAssigneeName: t?.assignee_name,
                    });
                  }}
                  className="w-full border border-border bg-surface px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                >
                  <option value="">None (Standalone)</option>
                  {tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} ({t.progress}%)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                  Color
                </label>
                <div className="flex gap-1.5">
                  {(["slate", "blue", "emerald", "amber", "rose"] as const).map(
                    (c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => updateSelectedNode({ color: c })}
                        className={`h-5 w-5 border ${COLOR_STYLES[c].border} ${COLOR_STYLES[c].bg} ${
                          selectedNode.data.color === c
                            ? "ring-2 ring-accent ring-offset-1"
                            : ""
                        }`}
                        title={c}
                      />
                    )
                  )}
                </div>
              </div>
            </div>
          ) : selectedEdge ? (
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                  Arrow Label
                </label>
                <input
                  type="text"
                  value={
                    typeof selectedEdge.label === "string"
                      ? selectedEdge.label
                      : ""
                  }
                  onChange={(e) =>
                    updateSelectedEdge({ label: e.target.value })
                  }
                  placeholder="e.g. Yes / No / Approved"
                  className="w-full border border-border bg-surface px-2.5 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                  Line Style
                </label>
                <select
                  value={selectedEdge.type || "smoothstep"}
                  onChange={(e) => updateSelectedEdge({ type: e.target.value })}
                  className="w-full border border-border bg-surface px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                >
                  <option value="smoothstep">Orthogonal (Draw.io)</option>
                  <option value="straight">Straight</option>
                  <option value="default">Curved</option>
                </select>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-ink-muted">
              <GitBranch className="mx-auto mb-2 h-5 w-5 text-border-strong" />
              Select a shape or arrow on the canvas to edit its properties.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
