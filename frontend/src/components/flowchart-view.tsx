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
  NodeResizer,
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
  ArrowDownToLine,
  ArrowUpToLine,
  BoxSelect,
  Circle,
  Clock,
  Cloud,
  Columns2,
  Database,
  Diamond,
  Download,
  FileCode2,
  FileText,
  GitBranch,
  Hexagon,
  ListChecks,
  Save,
  Square,
  Trash2,
  User as UserIcon,
  Wand2,
  Zap,
} from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { formatEstimate } from "@/lib/timeline";
import type {
  Flowchart,
  FlowchartEdge,
  FlowchartNode,
  FlowEdgeArrowType,
  FlowEdgeLineStyle,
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

interface FlowEdgeData extends Record<string, unknown> {
  lineStyle: FlowEdgeLineStyle;
  arrowType: FlowEdgeArrowType;
  color: string;
}

type RFNode = Node<FlowNodeData, "flowNode">;
type RFEdge = Edge<FlowEdgeData>;

const COLOR_STYLES: Record<
  string,
  { border: string; bg: string; badge: string; stroke: string; fill: string }
> = {
  slate: {
    border: "border-slate-400",
    bg: "bg-surface",
    badge: "bg-surface-muted text-ink-secondary",
    stroke: "#475569",
    fill: "#FFFFFF",
  },
  blue: {
    border: "border-blue-500",
    bg: "bg-blue-50/80",
    badge: "bg-blue-100 text-blue-800",
    stroke: "#2563EB",
    fill: "#EFF6FF",
  },
  emerald: {
    border: "border-emerald-500",
    bg: "bg-emerald-50/80",
    badge: "bg-emerald-100 text-emerald-800",
    stroke: "#059669",
    fill: "#ECFDF5",
  },
  amber: {
    border: "border-amber-500",
    bg: "bg-amber-50/85",
    badge: "bg-amber-100 text-amber-800",
    stroke: "#D97706",
    fill: "#FFFBEB",
  },
  rose: {
    border: "border-rose-500",
    bg: "bg-rose-50/80",
    badge: "bg-rose-100 text-rose-800",
    stroke: "#E11D48",
    fill: "#FFF1F2",
  },
};

const DEFAULT_DIMS: Record<FlowNodeType, { w: number; h: number }> = {
  start: { w: 140, h: 48 },
  end: { w: 140, h: 48 },
  process: { w: 190, h: 72 },
  decision: { w: 144, h: 96 },
  io: { w: 180, h: 68 },
  document: { w: 180, h: 76 },
  data: { w: 150, h: 86 },
  subprocess: { w: 190, h: 72 },
  preparation: { w: 170, h: 76 },
  delay: { w: 160, h: 64 },
  actor: { w: 120, h: 88 },
  cloud: { w: 180, h: 92 },
  trigger: { w: 180, h: 64 },
  task: { w: 220, h: 96 },
  note: { w: 200, h: 88 },
  group: { w: 360, h: 240 },
};

function buildEdgePresentation(
  lineStyle: FlowEdgeLineStyle,
  arrowType: FlowEdgeArrowType,
  color: string
) {
  const stroke = (COLOR_STYLES[color] ?? COLOR_STYLES.slate).stroke;
  const strokeDasharray =
    lineStyle === "dashed"
      ? "6 4"
      : lineStyle === "dotted"
        ? "2 4"
        : undefined;

  const marker = {
    type: MarkerType.ArrowClosed,
    width: 16,
    height: 16,
    color,
  };
  const coloredMarker = { ...marker, color: stroke };

  return {
    style: { stroke, strokeWidth: 1.6, strokeDasharray },
    markerEnd: arrowType === "end" || arrowType === "both" ? coloredMarker : undefined,
    markerStart: arrowType === "both" ? coloredMarker : undefined,
  };
}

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

  const resizer = (
    <NodeResizer
      isVisible={selected}
      minWidth={90}
      minHeight={40}
      lineStyle={{ borderColor: "#2563EB" }}
      handleStyle={{
        width: 7,
        height: 7,
        backgroundColor: "#FFFFFF",
        border: "1.5px solid #2563EB",
      }}
    />
  );

  // 1. Group / Swimlane Container
  if (data.nodeType === "group") {
    return (
      <div
        className={`h-full w-full border-2 border-dashed ${palette.border} bg-surface-subtle/40 ${ring}`}
      >
        {resizer}
        {handles}
        <div className="border-b border-border bg-surface/90 px-3 py-1.5">
          <div className="text-xs font-semibold text-ink">{data.label}</div>
          {data.info ? (
            <div className="text-[10px] text-ink-muted">{data.info}</div>
          ) : null}
        </div>
      </div>
    );
  }

  // 2. Start / End Oval
  if (data.nodeType === "start" || data.nodeType === "end") {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center rounded-full border-2 px-4 text-center ${palette.border} ${palette.bg} ${ring}`}
      >
        {resizer}
        {handles}
        <div className="text-xs font-semibold text-ink">{data.label}</div>
        {data.info ? (
          <div className="mt-0.5 line-clamp-1 text-[10px] text-ink-muted">
            {data.info}
          </div>
        ) : null}
      </div>
    );
  }

  // 3. Decision Diamond (scalable SVG)
  if (data.nodeType === "decision") {
    return (
      <div className="relative flex h-full w-full items-center justify-center">
        {resizer}
        {handles}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <polygon
            points="50,2 98,50 50,98 2,50"
            fill={palette.fill}
            stroke={selected ? "#2563EB" : palette.stroke}
            strokeWidth="2.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="relative z-10 px-5 text-center">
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

  // 4. Input / Output Parallelogram
  if (data.nodeType === "io") {
    return (
      <div className="relative flex h-full w-full items-center justify-center">
        {resizer}
        {handles}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <polygon
            points="14,2 98,2 86,98 2,98"
            fill={palette.fill}
            stroke={selected ? "#2563EB" : palette.stroke}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="relative z-10 px-6 text-center">
          <div className="text-xs font-semibold text-ink">{data.label}</div>
          {data.info ? (
            <div className="mt-0.5 line-clamp-2 text-[10px] text-ink-muted">
              {data.info}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  // 5. Document (wavy bottom)
  if (data.nodeType === "document") {
    return (
      <div className="relative flex h-full w-full items-center justify-center">
        {resizer}
        {handles}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <path
            d="M 2 2 L 98 2 L 98 84 Q 74 72 50 86 Q 26 98 2 84 Z"
            fill={palette.fill}
            stroke={selected ? "#2563EB" : palette.stroke}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="relative z-10 -mt-2 px-3 text-center">
          <div className="text-xs font-semibold text-ink">{data.label}</div>
          {data.info ? (
            <div className="mt-0.5 line-clamp-2 text-[10px] text-ink-muted">
              {data.info}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  // 6. Database Cylinder
  if (data.nodeType === "data") {
    return (
      <div className="relative flex h-full w-full items-center justify-center">
        {resizer}
        {handles}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <path
            d="M 4 16 C 4 6 96 6 96 16 L 96 84 C 96 94 4 94 4 84 Z"
            fill={palette.fill}
            stroke={selected ? "#2563EB" : palette.stroke}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
          <ellipse
            cx="50"
            cy="16"
            rx="46"
            ry="10"
            fill={palette.fill}
            stroke={selected ? "#2563EB" : palette.stroke}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="relative z-10 mt-3 px-3 text-center">
          <div className="text-xs font-semibold text-ink">{data.label}</div>
          {data.info ? (
            <div className="mt-0.5 line-clamp-2 text-[10px] text-ink-muted">
              {data.info}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  // 7. Subprocess (double vertical bars)
  if (data.nodeType === "subprocess") {
    return (
      <div
        className={`flex h-full w-full items-center border-2 ${palette.border} ${palette.bg} ${ring}`}
      >
        {resizer}
        {handles}
        <div className="h-full w-2.5 shrink-0 border-r border-border-strong" />
        <div className="flex-1 px-2.5 py-1.5 text-center">
          <div className="text-xs font-semibold text-ink">{data.label}</div>
          {data.info ? (
            <div className="mt-0.5 line-clamp-2 text-[10px] text-ink-muted">
              {data.info}
            </div>
          ) : null}
        </div>
        <div className="h-full w-2.5 shrink-0 border-l border-border-strong" />
      </div>
    );
  }

  // 8. Preparation Hexagon
  if (data.nodeType === "preparation") {
    return (
      <div className="relative flex h-full w-full items-center justify-center">
        {resizer}
        {handles}
        <svg
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <polygon
            points="16,2 84,2 98,50 84,98 16,98 2,50"
            fill={palette.fill}
            stroke={selected ? "#2563EB" : palette.stroke}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="relative z-10 px-5 text-center">
          <div className="text-xs font-semibold text-ink">{data.label}</div>
          {data.info ? (
            <div className="mt-0.5 line-clamp-2 text-[10px] text-ink-muted">
              {data.info}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  // 9. Delay (D-shape)
  if (data.nodeType === "delay") {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center rounded-r-full border-2 px-3 text-center ${palette.border} ${palette.bg} ${ring}`}
      >
        {resizer}
        {handles}
        <div className="text-xs font-semibold text-ink">{data.label}</div>
        {data.info ? (
          <div className="mt-0.5 line-clamp-1 text-[10px] text-ink-muted">
            {data.info}
          </div>
        ) : null}
      </div>
    );
  }

  // 10. Actor / User
  if (data.nodeType === "actor") {
    return (
      <div
        className={`flex h-full w-full flex-col items-center justify-center border px-2 py-2 text-center ${palette.border} ${palette.bg} ${ring}`}
      >
        {resizer}
        {handles}
        <UserIcon className="h-6 w-6 text-ink-secondary" />
        <div className="mt-1 text-xs font-semibold text-ink">{data.label}</div>
        {data.info ? (
          <div className="mt-0.5 line-clamp-1 text-[10px] text-ink-muted">
            {data.info}
          </div>
        ) : null}
      </div>
    );
  }

  // 11. Cloud / External API
  if (data.nodeType === "cloud") {
    return (
      <div className="relative flex h-full w-full items-center justify-center">
        {resizer}
        {handles}
        <svg
          viewBox="0 0 120 80"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 h-full w-full"
        >
          <path
            d="M 28 66 C 12 66 4 56 4 44 C 4 33 12 24 23 23 C 27 11 39 4 54 4 C 71 4 85 14 88 27 C 103 28 116 36 116 48 C 116 59 106 66 92 66 Z"
            fill={palette.fill}
            stroke={selected ? "#2563EB" : palette.stroke}
            strokeWidth="2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <div className="relative z-10 px-5 pt-2 text-center">
          <div className="text-xs font-semibold text-ink">{data.label}</div>
          {data.info ? (
            <div className="mt-0.5 line-clamp-2 text-[10px] text-ink-muted">
              {data.info}
            </div>
          ) : null}
        </div>
      </div>
    );
  }

  // 12. Trigger / Event
  if (data.nodeType === "trigger") {
    return (
      <div
        className={`flex h-full w-full flex-col justify-center border-2 px-3 py-2 ${palette.border} ${palette.bg} ${ring}`}
      >
        {resizer}
        {handles}
        <div className="flex items-center gap-1.5">
          <Zap className="h-3.5 w-3.5 shrink-0 text-amber-600" />
          <span className="truncate text-xs font-semibold text-ink">
            {data.label}
          </span>
        </div>
        {data.info ? (
          <p className="mt-1 line-clamp-2 text-[10px] text-ink-secondary">
            {data.info}
          </p>
        ) : null}
      </div>
    );
  }

  // 13. Info Note
  if (data.nodeType === "note") {
    return (
      <div
        className={`h-full w-full overflow-hidden border border-amber-300 bg-amber-50/90 px-3 py-2 ${ring}`}
      >
        {resizer}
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

  // 14 & 15. Process Box or Live WBS Task Card
  const isTask = data.nodeType === "task" || Boolean(data.taskId);
  return (
    <div
      className={`flex h-full w-full flex-col justify-between overflow-hidden border px-3 py-2 ${palette.border} ${palette.bg} ${ring}`}
    >
      {resizer}
      {handles}
      <div>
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
      </div>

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
  return nodes.map((n) => {
    const dim = DEFAULT_DIMS[n.node_type] ?? { w: 180, h: 72 };
    const width = n.width && n.width > 0 ? n.width : dim.w;
    const height = n.height && n.height > 0 ? n.height : dim.h;
    return {
      id: n.id,
      type: "flowNode",
      position: { x: n.pos_x, y: n.pos_y },
      style: { width, height },
      zIndex: n.z_index ?? (n.node_type === "group" ? -1 : 0),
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
    };
  });
}

function toRFEdges(edges: FlowchartEdge[]): RFEdge[] {
  return edges.map((e) => {
    const lineStyle: FlowEdgeLineStyle = e.line_style || "solid";
    const arrowType: FlowEdgeArrowType = e.arrow_type || "end";
    const color = e.color || "slate";
    const pres = buildEdgePresentation(lineStyle, arrowType, color);

    return {
      id: e.id,
      source: e.source_node_id,
      target: e.target_node_id,
      label: e.label || undefined,
      type: e.edge_type || "smoothstep",
      animated: Boolean(e.animated),
      data: { lineStyle, arrowType, color },
      ...pres,
      labelStyle: { fontSize: 11, fill: "#0F172A", fontWeight: 500 },
      labelBgStyle: { fill: "#FFFFFF", stroke: "#E2E8F0" },
    };
  });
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
      const pres = buildEdgePresentation("solid", "end", "slate");
      setEdges((eds) =>
        addEdge(
          {
            ...connection,
            id: `e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            type: defaultEdgeType,
            animated: false,
            data: { lineStyle: "solid", arrowType: "end", color: "slate" },
            ...pres,
            labelStyle: { fontSize: 11, fill: "#0F172A", fontWeight: 500 },
            labelBgStyle: { fill: "#FFFFFF", stroke: "#E2E8F0" },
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
      process: { label: "Process", color: "slate", info: "" },
      decision: { label: "Decision?", color: "amber", info: "" },
      io: { label: "Input / Output", color: "blue", info: "" },
      document: { label: "Document", color: "slate", info: "" },
      data: { label: "Database", color: "blue", info: "" },
      subprocess: { label: "Subprocess", color: "slate", info: "" },
      preparation: { label: "Setup / Init", color: "slate", info: "" },
      delay: { label: "Wait / Delay", color: "amber", info: "" },
      actor: { label: "User", color: "slate", info: "" },
      cloud: { label: "External API", color: "blue", info: "" },
      trigger: { label: "Trigger", color: "amber", info: "" },
      task: { label: "WBS Task", color: "blue", info: "" },
      note: { label: "Info Note", color: "amber", info: "Add detail here" },
      group: { label: "Group / Phase", color: "slate", info: "" },
    };
    const d = defaults[type];
    const dim = DEFAULT_DIMS[type];
    const offset = (nodes.length % 6) * 28;
    const newNode: RFNode = {
      id,
      type: "flowNode",
      position: { x: 100 + offset, y: 60 + offset },
      style: { width: dim.w, height: dim.h },
      zIndex: type === "group" ? -1 : 1,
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
        width: 140,
        height: 48,
        z_index: 1,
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
        pos_y: 120 + i * 136,
        width: 220,
        height: 96,
        z_index: 1,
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
        line_style: "solid",
        arrow_type: "end",
        color: "slate",
        animated: false,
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
      pos_y: 120 + tasks.length * 136,
      width: 140,
      height: 48,
      z_index: 1,
    });
    genEdges.push({
      id: `edge-${prevId}-${endId}`,
      source_node_id: prevId,
      target_node_id: endId,
      label: "",
      edge_type: defaultEdgeType,
      line_style: "solid",
      arrow_type: "end",
      color: "slate",
      animated: false,
    });

    setNodes(toRFNodes(genNodes));
    setEdges(toRFEdges(genEdges));
    setSelectedNodeId(null);
    setSelectedEdgeId(null);
    setDirty(true);
  }

  function handleSave() {
    const payload: Flowchart = {
      nodes: nodes.map((n) => {
        const w =
          typeof n.measured?.width === "number"
            ? n.measured.width
            : typeof n.style?.width === "number"
              ? n.style.width
              : 0;
        const h =
          typeof n.measured?.height === "number"
            ? n.measured.height
            : typeof n.style?.height === "number"
              ? n.style.height
              : 0;
        return {
          id: n.id,
          task_id: n.data.taskId || null,
          node_type: n.data.nodeType,
          label: n.data.label.trim() || "Untitled",
          info: n.data.info || "",
          color: n.data.color || "slate",
          pos_x: Math.round(n.position.x),
          pos_y: Math.round(n.position.y),
          width: Math.round(w),
          height: Math.round(h),
          z_index: n.zIndex ?? 0,
        };
      }),
      edges: edges.map((e) => ({
        id: e.id,
        source_node_id: e.source,
        target_node_id: e.target,
        label: typeof e.label === "string" ? e.label : "",
        edge_type:
          e.type === "straight" || e.type === "default" ? e.type : "smoothstep",
        line_style: e.data?.lineStyle ?? "solid",
        arrow_type: e.data?.arrowType ?? "end",
        color: e.data?.color ?? "slate",
        animated: Boolean(e.animated),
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

  function setNodeLayer(direction: "front" | "back") {
    if (!selectedNodeId) return;
    setNodes((nds) => {
      const zValues = nds.map((n) => n.zIndex ?? 0);
      const maxZ = zValues.length ? Math.max(...zValues) : 0;
      const minZ = zValues.length ? Math.min(...zValues) : 0;
      const nextZ = direction === "front" ? maxZ + 1 : minZ - 1;
      return nds.map((n) =>
        n.id === selectedNodeId ? { ...n, zIndex: nextZ } : n
      );
    });
    setDirty(true);
  }

  function updateSelectedEdge(
    patch: Partial<RFEdge> & {
      lineStyle?: FlowEdgeLineStyle;
      arrowType?: FlowEdgeArrowType;
      color?: string;
    }
  ) {
    if (!selectedEdgeId) return;
    setEdges((eds) =>
      eds.map((e) => {
        if (e.id !== selectedEdgeId) return e;
        const nextLineStyle = patch.lineStyle ?? e.data?.lineStyle ?? "solid";
        const nextArrowType = patch.arrowType ?? e.data?.arrowType ?? "end";
        const nextColor = patch.color ?? e.data?.color ?? "slate";
        const pres = buildEdgePresentation(
          nextLineStyle,
          nextArrowType,
          nextColor
        );
        return {
          ...e,
          label: patch.label !== undefined ? patch.label : e.label,
          type: patch.type ?? e.type,
          animated: patch.animated !== undefined ? patch.animated : e.animated,
          data: {
            lineStyle: nextLineStyle,
            arrowType: nextArrowType,
            color: nextColor,
          },
          ...pres,
        };
      })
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

  const shapeGroups: {
    heading: string;
    items: { type: FlowNodeType; label: string; icon: typeof Square }[];
  }[] = [
    {
      heading: "Flowchart",
      items: [
        { type: "start", label: "Start / End", icon: Circle },
        { type: "process", label: "Process", icon: Square },
        { type: "decision", label: "Decision", icon: Diamond },
        { type: "io", label: "Input / Output", icon: FileCode2 },
        { type: "document", label: "Document", icon: FileText },
        { type: "data", label: "Database", icon: Database },
        { type: "subprocess", label: "Subprocess", icon: Columns2 },
        { type: "preparation", label: "Preparation", icon: Hexagon },
        { type: "delay", label: "Delay / Wait", icon: Clock },
      ],
    },
    {
      heading: "System & Flow",
      items: [
        { type: "actor", label: "Actor / User", icon: UserIcon },
        { type: "cloud", label: "Cloud / API", icon: Cloud },
        { type: "trigger", label: "Trigger", icon: Zap },
      ],
    },
    {
      heading: "Project & Group",
      items: [
        { type: "task", label: "WBS Task", icon: ListChecks },
        { type: "note", label: "Info Note", icon: FileText },
        { type: "group", label: "Group Box", icon: BoxSelect },
      ],
    },
  ];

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
            <span className="text-ink-muted">Line</span>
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

      {/* 3-pane Draw.io layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[185px_1fr_260px]">
        {/* Left Shapes Library */}
        <aside className="max-h-[580px] overflow-y-auto border-b border-border bg-surface-subtle p-2.5 lg:border-b-0 lg:border-r">
          <div className="space-y-3">
            {shapeGroups.map((group) => (
              <div key={group.heading}>
                <div className="mb-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  {group.heading}
                </div>
                <div className="grid grid-cols-3 gap-1 lg:grid-cols-1">
                  {group.items.map(({ type, label, icon: Icon }) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => addShape(type)}
                      className="flex items-center gap-2 border border-border bg-surface px-2 py-1 text-left text-[11px] font-medium text-ink-secondary hover:border-accent hover:text-ink"
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0 text-ink-muted" />
                      <span className="truncate">{label}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Center Interactive Canvas */}
        <div ref={canvasRef} className="h-[580px] w-full bg-surface-subtle">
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
        <aside className="max-h-[580px] overflow-y-auto border-t border-border bg-surface p-3 lg:border-l lg:border-t-0">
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
                  placeholder="Information shown inside shape..."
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
                  <option value="io">Input / Output (Parallelogram)</option>
                  <option value="document">Document</option>
                  <option value="data">Database (Cylinder)</option>
                  <option value="subprocess">Subprocess</option>
                  <option value="preparation">Preparation (Hexagon)</option>
                  <option value="delay">Delay / Wait</option>
                  <option value="actor">Actor / User</option>
                  <option value="cloud">Cloud / API</option>
                  <option value="trigger">Trigger / Event</option>
                  <option value="task">WBS Task Card</option>
                  <option value="note">Info Note</option>
                  <option value="group">Group Container</option>
                </select>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                  Layer (Front / Back)
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setNodeLayer("front")}
                    className="inline-flex items-center justify-center gap-1 border border-border bg-surface-subtle px-2 py-1 text-[11px] font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink"
                  >
                    <ArrowUpToLine className="h-3 w-3" />
                    To Front
                  </button>
                  <button
                    type="button"
                    onClick={() => setNodeLayer("back")}
                    className="inline-flex items-center justify-center gap-1 border border-border bg-surface-subtle px-2 py-1 text-[11px] font-medium text-ink-secondary hover:bg-surface-muted hover:text-ink"
                  >
                    <ArrowDownToLine className="h-3 w-3" />
                    To Back
                  </button>
                </div>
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
                  Line Label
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
                  Routing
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

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                    Line Pattern
                  </label>
                  <select
                    value={selectedEdge.data?.lineStyle ?? "solid"}
                    onChange={(e) =>
                      updateSelectedEdge({
                        lineStyle: e.target.value as FlowEdgeLineStyle,
                      })
                    }
                    className="w-full border border-border bg-surface px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                  >
                    <option value="solid">Solid</option>
                    <option value="dashed">Dashed</option>
                    <option value="dotted">Dotted</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                    Arrows
                  </label>
                  <select
                    value={selectedEdge.data?.arrowType ?? "end"}
                    onChange={(e) =>
                      updateSelectedEdge({
                        arrowType: e.target.value as FlowEdgeArrowType,
                      })
                    }
                    className="w-full border border-border bg-surface px-2 py-1 text-xs text-ink focus:border-accent focus:outline-none"
                  >
                    <option value="end">One-way (→)</option>
                    <option value="both">Two-way (↔)</option>
                    <option value="none">None (—)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-medium text-ink-secondary">
                  Line Color
                </label>
                <div className="flex gap-1.5">
                  {(["slate", "blue", "emerald", "amber", "rose"] as const).map(
                    (c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => updateSelectedEdge({ color: c })}
                        className={`h-5 w-5 border ${COLOR_STYLES[c].border} ${COLOR_STYLES[c].bg} ${
                          (selectedEdge.data?.color ?? "slate") === c
                            ? "ring-2 ring-accent ring-offset-1"
                            : ""
                        }`}
                        title={c}
                      />
                    )
                  )}
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
                <input
                  type="checkbox"
                  checked={Boolean(selectedEdge.animated)}
                  onChange={(e) =>
                    updateSelectedEdge({ animated: e.target.checked })
                  }
                  className="h-3.5 w-3.5 accent-accent"
                />
                Animated flow
              </label>
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-ink-muted">
              <GitBranch className="mx-auto mb-2 h-5 w-5 text-border-strong" />
              Click any shape to resize, layer (Front/Back), or edit details.
              Click any line to customize routing, pattern, and arrows.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
