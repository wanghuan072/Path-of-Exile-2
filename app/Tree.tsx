"use client";
import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import {
  allocationPath,
  defaultDraft,
  earnedLimits,
  laneNames,
  planTotals,
  readDraft,
  sets,
  validateDraft,
  type Lane,
  type PassiveDraft,
} from "./passive-planner";
import type { TreeReference } from "./tree-reference";
import { Loadout, readKit, saveKit, type Picked } from "./Loadout";
import PortraitImage from "next/image";
import { Ask } from "./Chat";
import type { Point, config } from "./db";
import {
  Search,
  ArrowLeft,
  Maximize,
  Minimize,
  LocateFixed,
  Minus,
  Plus,
  X,
} from "lucide-react";
import {
  Changes,
  Stats,
  useComparison,
  tones,
  type Change,
} from "./TreeInsights";
import layout from "./tree.module.css";
import s from "./site.module.css";
type Plan = {
  url: string;
  classId: number;
  ascendancy: number;
  nodes: { hash: number; weaponSet?: number; overrideHash?: number }[];
};
function gameText(text: string) {
  return text.replace(
    /\[([^\]]+)\]/g,
    (_, label: string) => label.split("|").at(-1) ?? label,
  );
}
function PassiveIcon({
  reference,
  id,
}: {
  reference?: TreeReference;
  id: number;
}) {
  const frame = reference?.icons[id];
  if (!frame || !reference?.artwork) return null;
  return (
    <span
      aria-hidden="true"
      className={layout.nodeIcon}
      style={{
        width: frame.w,
        height: frame.h,
        backgroundImage: 'url("' + reference.artwork + '")',
        backgroundPosition: -frame.x + "px " + -frame.y + "px",
      }}
    />
  );
}
const initialTreeZoom = 0.205;

function fitTree(
  camera: { x: number; y: number; z: number },
  points: Point[],
  el: HTMLCanvasElement,
) {
  const main = points.filter((p) => !p.branch);
  const scope = main.length ? main : points;
  const left = Math.min(...scope.map((p) => p.x)),
    right = Math.max(...scope.map((p) => p.x));
  const top = Math.min(...scope.map((p) => p.y)),
    bottom = Math.max(...scope.map((p) => p.y));
  Object.assign(camera, {
    x: (left + right) / 2,
    y: (top + bottom) / 2,
    z: Math.max(
      0.005,
      Math.min(
        el.clientWidth / (right - left + 2600),
        el.clientHeight / (bottom - top + 2100),
      ),
    ),
  });
}
export function Tree({
  settings,
  commit,
  start = 50459,
  small = false,
  overview = false,
  version,
  classes = [],
}: {
  settings?: ReturnType<typeof config>;
  commit: string;
  start?: number;
  small?: boolean;
  overview?: boolean;
  version?: string;
  classes?: {
    id: number;
    name: string;
    portrait?: string;
    attributes?: number[];
  }[];
}) {
  const [rawPoints, set] = useState<Point[]>([]),
    [id, focus] = useState(start),
    [q, search] = useState(""),
    [error, warn] = useState(""),
    [code, edit] = useState(""),
    [plan, apply] = useState<Plan>(),
    [preview, ask] = useState<Plan>(),
    [old, undo] = useState<Plan | null>(),
    [open, toggle] = useState(false);
  const [reference, setReference] = useState<TreeReference>();
  const [sheet, setSheet] = useState<HTMLImageElement>();
  const [details, showDetails] = useState(!overview);
  const [hover, setHover] = useState<{
    point: Point;
    x: number;
    y: number;
    above: boolean;
    pathSize?: number;
    path?: number[];
  }>();
  const [expanded, expand] = useState(false);
  const picker = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [pickError, setPickError] = useState("");
  const [classStart, chooseClass] = useState("");
  const [planning, setPlanning] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, PassiveDraft>>({});
  const [lane, chooseLane] = useState<Lane>("shared");
  const [incoming, setIncoming] = useState<{
    name: string;
    draft: PassiveDraft;
    kit?: Picked[];
  }>();
  const upload = useRef<HTMLInputElement>(null);
  const [future, setFuture] = useState<PassiveDraft[]>([]);
  const [portrait, setPortrait] = useState<HTMLImageElement>();
  const [past, setPast] = useState<PassiveDraft[]>([]);
  const [allocationMessage, setAllocationMessage] = useState("");
  const plannerStorage = "exile.tree.planner." + commit;
  const branch = drafts[classStart]?.ascendancy;
  const hero = classes.find((c) => c.name === classStart);
  const artwork =
    planning && branch && /^[a-z]+[0-9]+$/i.test(branch)
      ? "/images/branches/" + branch + ".webp"
      : hero?.portrait
        ? "/images/" + hero.portrait + ".webp"
        : "";
  const transform = useMemo(() => {
    if (!branch || !planning) return;
    const part = rawPoints.filter((p) => p.branch === branch);
    if (!part.length) return;
    const mid = (key: "x" | "y") => {
      const v = part.map((p) => p[key]);
      return (Math.min(...v) + Math.max(...v)) / 2;
    };
    const x = mid("x"),
      y = mid("y"),
      scale = Math.min(
        1,
        1100 / Math.max(...part.map((p) => Math.hypot(p.x - x, p.y - y))),
      );
    return { x, y, scale };
  }, [rawPoints, branch, planning]);
  const points = useMemo(() => {
    if (!transform) return rawPoints;
    const { x, y, scale } = transform;
    return rawPoints.map((p) =>
      p.branch === branch
        ? { ...p, x: (p.x - x) * scale, y: (p.y - y) * scale }
        : p,
    );
  }, [rawPoints, branch, transform]);
  useEffect(() => {
    if (!artwork) return;
    const img = new Image();
    img.onload = () => setPortrait(img);
    img.src = artwork;
    return () => {
      img.onload = null;
    };
  }, [artwork]);
  const nodeMap = useMemo(
    () => new Map(points.map((p) => [p.id, p])),
    [points],
  );
  const draft = drafts[classStart] ?? defaultDraft;
  const allocated = useMemo(
    () => new Set(Object.keys(draft.nodes).map(Number)),
    [draft],
  );
  const branches = reference?.ascendancies[classStart] ?? [];
  const selectedAsc = branches.find((a) => a.id === draft.ascendancy);
  const totals = planTotals(draft, reference);
  const root = classes.find((c) => c.name === classStart)?.id;
  useEffect(() => {
    if (small) return;
    let restore = false;
    try {
      const stored = JSON.parse(localStorage.getItem(plannerStorage) ?? "null");
      if (!stored || typeof stored.drafts !== "object" || !stored.drafts)
        return;
      const restored: Record<string, PassiveDraft> = Object.create(null);
      for (const [name, value] of Object.entries(stored.drafts)) {
        const parsed = readDraft(value);
        if (parsed) restored[name] = parsed;
      }
      const savedClass = classes.find(
        (c) => c.name === stored.className && restored[c.name],
      );
      restore = !!savedClass;
      queueMicrotask(() => {
        setDrafts(restored);
        if (savedClass && overview) {
          chooseClass(savedClass.name);
          focus(savedClass.id);
          setPlanning(true);
        }
      });
    } catch {
      /* Invalid stored planner data can be ignored. */
    } finally {
      if (!restore && overview && classes.length && !picker.current?.open)
        picker.current?.showModal();
    }
  }, [plannerStorage, small, overview, classes]);
  const saveDraft = useCallback(
    (name: string, value: PassiveDraft) => {
      const next = { ...drafts, [name]: value };
      setDrafts(next);
      try {
        localStorage.setItem(
          plannerStorage,
          JSON.stringify({ className: name, drafts: next }),
        );
        return true;
      } catch {
        return false;
      }
    },
    [drafts, plannerStorage],
  );
  const updateDraft = useCallback(
    (next: PassiveDraft, success: string, disconnectError?: string) => {
      if (root == null || !reference) {
        setAllocationMessage(
          "Choose a class and wait for the tree data to load.",
        );
        return false;
      }
      const issue = validateDraft(next, root, classStart, nodeMap, reference);
      if (issue) {
        setAllocationMessage(
          disconnectError && issue.startsWith("Keep") ? disconnectError : issue,
        );
        return false;
      }
      setFuture([]);
      setPast((prev) => [...prev.slice(-49), draft]);
      if (lane === "set3" && !planTotals(next, reference).thirdSet)
        chooseLane("shared");
      const saved = saveDraft(classStart, next);
      setAllocationMessage(
        success + (saved ? "" : " Browser storage is unavailable."),
      );
      return true;
    },
    [root, reference, classStart, nodeMap, draft, saveDraft, lane],
  );

  function historyStep(forward: boolean) {
    const source = forward ? future : past;
    const next = source.at(-1);
    if (!next || root == null || !reference) return;
    const issue = validateDraft(next, root, classStart, nodeMap, reference);
    if (issue) {
      setAllocationMessage(issue);
      return;
    }
    if (forward) {
      setFuture(source.slice(0, -1));
      setPast([...past, draft]);
    } else {
      setPast(source.slice(0, -1));
      setFuture([...future, draft]);
    }
    const saved = saveDraft(classStart, next);
    chooseLane("shared");
    setAllocationMessage(
      (forward ? "Change restored." : "Last change undone.") +
        (saved ? "" : " Browser storage is unavailable."),
    );
  }
  const laneFor = useCallback(
    (p: Point): Lane =>
      p.branch && p.branch === branch
        ? "ascendancy"
        : !p.branch && lane === "ascendancy"
          ? "shared"
          : lane,
    [branch, lane],
  );
  const routeTo = useCallback(
    (point: Point) => {
      if (root == null || !reference || draft.nodes[point.id]) return undefined;
      return allocationPath(
        point.id,
        laneFor(point),
        draft,
        root,
        classStart,
        nodeMap,
        reference,
      );
    },
    [root, reference, draft, laneFor, classStart, nodeMap],
  );
  const allocate = useCallback(
    (point: Point) => {
      const lane = laneFor(point);
      const assigned = draft.nodes[point.id];
      const removing = assigned === lane;
      const route = routeTo(point);
      if (route?.issue) {
        setAllocationMessage(route.issue);
        return;
      }
      const nodes = { ...draft.nodes };
      if (removing) delete nodes[point.id];
      else
        for (const id of route?.path?.slice(1) ?? [point.id]) nodes[id] = lane;
      const variants = { ...draft.variants };
      if (removing) delete variants[point.id];
      const message = removing
        ? "Removed "
        : assigned
          ? "Moved "
          : "Allocated ";
      updateDraft(
        { ...draft, nodes, variants },
        route?.path && route.path.length > 2
          ? "Allocated " +
              (route.path.length - 1) +
              " nodes to " +
              point.name +
              " · " +
              laneNames[lane] +
              "."
          : message +
              point.name +
              (removing ? "." : " · " + laneNames[lane] + "."),
        removing
          ? "Remove the dependent passives first to keep your path connected."
          : undefined,
      );
    },
    [draft, laneFor, updateDraft, routeTo],
  );

  function exportDraft() {
    if (root == null || !reference) return;
    const issue = validateDraft(draft, root, classStart, nodeMap, reference);
    if (issue) {
      setAllocationMessage(issue);
      return;
    }
    const file = new Blob(
      [
        JSON.stringify(
          {
            format: "exile-ai-passives",
            version: 1,
            snapshot: commit,
            kit: readKit(),
            className: classStart,
            draft,
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(file);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = classStart.toLowerCase() + "-passives.json";
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setAllocationMessage("Passive build exported.");
  }

  async function previewDraft(file?: File) {
    if (!file) return;
    try {
      if (file.size > 250_000) throw Error("This build file is too large.");
      const content = JSON.parse(await file.text());
      if (content.format !== "exile-ai-passives" || content.version !== 1)
        throw Error("Choose a Path of Exile 2 passive build JSON file.");
      if (content.snapshot !== commit)
        throw Error("This build uses a different version of the passive tree.");
      const parsed = readDraft(content.draft);
      const entry = classes.find((c) => c.name === content.className);
      if (!parsed || !entry || !reference)
        throw Error("This build cannot be read for the current tree.");
      const issue = validateDraft(
        parsed,
        entry.id,
        entry.name,
        nodeMap,
        reference,
      );
      if (issue) throw Error(issue);
      const kit = content.kit;
      if (
        kit !== undefined &&
        (!Array.isArray(kit) ||
          kit.length > 60 ||
          kit.some(
            (x) =>
              !x ||
              !["items", "support-gems", "skill-gems"].includes(x.kind) ||
              ![x.id, x.name, x.type].every(
                (t) => typeof t === "string" && t.length < 500,
              ),
          ))
      )
        throw Error("Invalid gear or skills.");
      setIncoming({ name: entry.name, draft: parsed, kit });
      setAllocationMessage("");
    } catch (error) {
      setIncoming(undefined);
      setAllocationMessage(
        error instanceof Error
          ? error.message
          : "Could not open the build file.",
      );
    }
  }
  const firstDraw = useRef(true);
  const lastCenter = useRef<number>(undefined);
  const canvas = useRef<HTMLCanvasElement>(null),
    view = useRef({ x: 0, y: 0, z: small ? 0.145 : initialTreeZoom }),
    redraw = useRef(() => {});
  const storage = "exile.tree." + commit;
  useEffect(() => {
    if (small) return;
    let saved;
    try {
      saved = localStorage.getItem(storage);
    } catch {
      return;
    }
    if (saved)
      queueMicrotask(() => {
        try {
          apply(JSON.parse(saved));
        } catch {
          warn("Stored selection unavailable.");
        }
      });
  }, [small, storage]);
  function change(next?: Plan) {
    undo(plan || null);
    apply(next);
    if (next) localStorage.setItem(storage, JSON.stringify(next));
    else localStorage.removeItem(storage);
  }
  const active = points.find((p) => p.id === id);
  const info = reference?.details[id];
  const branchName = (key: string) => reference?.branches[key] ?? key;
  const term = q.trim().toLowerCase();
  const matches = useMemo(
    () =>
      term
        ? points
            .filter((p) =>
              [p.name, p.type, p.body, p.branch, p.id]
                .join(" ")
                .toLowerCase()
                .includes(term),
            )
            .sort(
              (a, b) =>
                Number(b.name.toLowerCase().startsWith(term)) -
                Number(a.name.toLowerCase().startsWith(term)),
            )
        : points.filter((p) => p.type === "Keystone").slice(0, 40),
    [term, points],
  );
  const [panel, openPanel] = useState<"stats" | "changes" | null>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const comparing = panel === "changes";
  const comparison = useComparison(comparing, commit, nodeMap, allocated);
  const { marks } = comparison;
  const side = useRef<HTMLElement>(null);
  const [pinned, pinChange] = useState<{ row: Change; fromCanvas: boolean }>();
  const pin =
    pinned && marks.get(pinned.row.id) === pinned.row
      ? pinned.row.id
      : undefined;
  useEffect(() => {
    if (!panel || !side.current) return;
    const box = side.current;
    box.scrollTop = 0;
    if (window.matchMedia("(max-width:820px)").matches)
      box.scrollIntoView({ block: "nearest" });
  }, [panel, classStart, expanded]);
  useEffect(() => {
    if (pin == null || !pinned?.fromCanvas) return;
    const box = side.current;
    const target = box?.querySelector<HTMLElement>(
      'article[data-selected="true"]',
    );
    if (box && target)
      box.scrollTop +=
        target.getBoundingClientRect().top -
        box.getBoundingClientRect().top -
        58;
  }, [pin, pinned]);
  function locateChange(row: Change) {
    const target = nodeMap.get(row.id) ?? row.before;
    if (!target) return;
    pinChange({ row, fromCanvas: false });
    Object.assign(view.current, { x: target.x, y: target.y, z: 0.17 });
    redraw.current();
  }
  function togglePanel(next: typeof panel) {
    search("");
    showDetails(false);
    setHover(undefined);
    pinChange(undefined);
    openPanel(panel === next ? null : next);
  }
  const hits = useMemo(
    () => new Set(term ? matches.map((p) => p.id) : []),
    [matches, term],
  );
  useEffect(() => {
    fetch("/api/tree/" + commit)
      .then((r) => r.json())
      .then((v) => {
        if (v.snapshot !== commit) throw Error();
        set(v.nodes);
      })
      .catch(() => warn("Tree unavailable. Reload to retry."));
  }, [commit]);
  useEffect(() => {
    if (small) return;
    const controller = new AbortController();
    fetch("/api/tree/" + commit + "?view=reference", {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) return;
        const data: TreeReference = await response.json();
        if (controller.signal.aborted) return;
        setReference(data);
        if (data.artwork) {
          const image = new Image();
          image.onload = () => {
            if (!controller.signal.aborted) setSheet(image);
          };
          image.src = data.artwork;
        }
      })
      .catch(() => {
        if (!controller.signal.aborted)
          warn("Class data unavailable. Browse the tree or reload to retry.");
      });
    return () => controller.abort();
  }, [commit, small]);
  useEffect(() => {
    if (small) return;
    function collapse(e: KeyboardEvent) {
      if (e.defaultPrevented || picker.current?.open) return;
      if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !(
          e.target instanceof HTMLElement &&
          e.target.closest("input,textarea,select,[contenteditable]")
        )
      ) {
        e.preventDefault();
        searchInput.current?.focus();
        searchInput.current?.select();
      }
      if (e.key === "Escape" && expanded) expand(false);
    }
    window.addEventListener("keydown", collapse);
    return () => window.removeEventListener("keydown", collapse);
  }, [expanded, small]);
  function fit() {
    if (!canvas.current || !points.length) return;
    fitTree(view.current, points, canvas.current);
    redraw.current();
  }
  useEffect(() => {
    const el = canvas.current,
      ctx = el?.getContext("2d");
    if (!active || !el || !ctx) return;
    const v = view.current,
      dict = new Map(points.map((p) => [p.id, p])),
      marked = new Set(plan?.nodes.map((p) => p.hash));
    const hidden = new Set(reference?.hidden);
    let inspectedId: number | undefined;
    let inspectedPath = new Map<number, number>();
    function traceHover(point?: Point) {
      if (inspectedId === point?.id) return;
      inspectedId = point?.id;
      const path =
        point && planning && !comparing ? routeTo(point)?.path : undefined;
      const hadPath = inspectedPath.size > 0;
      inspectedPath = new Map(path?.map((id, index) => [id, index]));
      if (hadPath || inspectedPath.size) draw();
    }
    function plannedEdge(a: Point, b: Point) {
      const first = draft.nodes[a.id],
        second = draft.nodes[b.id];
      if (a.id === root) return second !== "ascendancy" ? second : undefined;
      if (b.id === root) return first !== "ascendancy" ? first : undefined;
      if (a.id === selectedAsc?.root)
        return second === "ascendancy" ? second : undefined;
      if (b.id === selectedAsc?.root)
        return first === "ascendancy" ? first : undefined;
      if (!first || !second) return;
      if (first === second) return first;
      if (first === "shared" && second !== "ascendancy") return second;
      if (second === "shared" && first !== "ascendancy") return first;
    }
    const colors: Record<Lane, string> = {
      shared: "#f5cf56",
      ascendancy: "#f4c968",
      set1: "#ff986b",
      set2: "#80cfff",
      set3: "#d2a7ff",
    };
    if (lastCenter.current !== active.id) {
      v.x = active.branch && active.branch === branch ? 0 : active.x;
      v.y = active.branch && active.branch === branch ? 0 : active.y;
      lastCenter.current = active.id;
    }
    if (firstDraw.current) {
      firstDraw.current = false;
      if (planning && el.clientWidth < 620) v.z = 0.135;
      if (overview && !planning && !small) {
        v.z = 0.082;
        v.x = 0;
        v.y = 0;
      }
    }
    let frameId = 0;
    function draw() {
      if (!frameId) frameId = requestAnimationFrame(paint);
    }
    function paint() {
      frameId = 0;
      const c = ctx!,
        w = el!.clientWidth,
        h = el!.clientHeight,
        d = Math.min(2, devicePixelRatio);
      if (!w || !h) return;
      if (el!.width !== Math.round(w * d)) el!.width = Math.round(w * d);
      if (el!.height !== Math.round(h * d)) el!.height = Math.round(h * d);
      c.setTransform(d, 0, 0, d, 0, 0);
      c.clearRect(0, 0, w, h);
      const x = (p: Point) => w / 2 + (p.x - v.x) * v.z,
        y = (p: Point) => h / 2 + (p.y - v.y) * v.z;
      if (artwork && portrait?.src.endsWith(artwork)) {
        const cx = w / 2 - v.x * v.z,
          cy = h / 2 - v.y * v.z,
          r = (branch && planning ? 1260 : 1410) * v.z;
        c.save();
        c.beginPath();
        c.arc(cx, cy, r, 0, Math.PI * 2);
        c.clip();
        c.globalAlpha = 0.87;
        const side = Math.min(portrait.width, portrait.height);
        c.drawImage(
          portrait,
          (portrait.width - side) / 2,
          (portrait.height - side) / 2,
          side,
          side,
          cx - r,
          cy - r,
          2 * r,
          2 * r,
        );
        const shade = c.createRadialGradient(cx, cy, 0, cx, cy, r);
        shade.addColorStop(0, "#00000008");
        shade.addColorStop(1, "#06070abb");
        c.fillStyle = shade;
        c.fillRect(cx - r, cy - r, 2 * r, 2 * r);
        c.restore();
        for (const delta of [0, 3, 6]) {
          c.beginPath();
          c.arc(cx, cy, r + delta, 0, Math.PI * 2);
          c.lineWidth = delta ? 1 : 2;
          c.strokeStyle = delta ? "#5f4932" : "#ab8350";
          c.stroke();
        }
        c.save();
        c.translate(cx, cy);
        for (let j = 0; j < 32; j++) {
          c.rotate(Math.PI / 16);
          const major = j % 8 === 0;
          c.save();
          c.translate(0, r + 4);
          c.rotate(Math.PI / 4);
          const size = major ? Math.min(16, r * 0.08) : Math.min(4, r * 0.026);
          c.fillStyle = major ? "#423022" : "#141416";
          c.strokeStyle = major ? "#b18b55" : "#705533";
          c.fillRect(-size / 2, -size / 2, size, size);
          c.strokeRect(-size / 2, -size / 2, size, size);
          c.restore();
        }
        c.restore();
      }
      const shown = points.filter(
        (p) => x(p) > -80 && x(p) < w + 80 && y(p) > -80 && y(p) < h + 80,
      );
      const shownIds = new Set(shown.map((p) => p.id));
      for (const p of shown)
        for (const k of p.edges) {
          const b = dict.get(k);
          if (
            !b ||
            !!p.branch !== !!b.branch ||
            hidden.has(p.id) ||
            hidden.has(k) ||
            (k < p.id && shownIds.has(k))
          )
            continue;
          c.beginPath();
          c.moveTo(x(p), y(p));
          const center =
            reference?.arcs[Math.min(k, p.id) + ":" + Math.max(k, p.id)];
          if (center) {
            const t = p.branch === branch ? transform : undefined;
            const cx = t ? (center[0] - t.x) * t.scale : center[0],
              cy = t ? (center[1] - t.y) * t.scale : center[1];
            const radius = Math.hypot(p.x - cx, p.y - cy);
            const from = Math.atan2(p.y - cy, p.x - cx);
            const to = Math.atan2(b.y - cy, b.x - cx);
            const turn = Math.atan2(Math.sin(to - from), Math.cos(to - from));
            if (Math.abs(radius - Math.hypot(b.x - cx, b.y - cy)) < 2)
              c.arc(
                w / 2 + (cx - v.x) * v.z,
                h / 2 + (cy - v.y) * v.z,
                radius * v.z,
                from,
                from + turn,
                turn < 0,
              );
            else c.lineTo(x(b), y(b));
          } else c.lineTo(x(b), y(b));
          const edgeLane = planning ? plannedEdge(p, b) : undefined;
          const preview =
            Math.abs(
              (inspectedPath.get(p.id) ?? -100) -
                (inspectedPath.get(k) ?? -200),
            ) === 1;
          c.lineWidth = edgeLane
            ? Math.max(2, Math.min(3, v.z * 22))
            : preview
              ? 2
              : Math.min(1.25, v.z * 15);
          c.strokeStyle = edgeLane
            ? colors[edgeLane]
            : preview
              ? "#f9e5ad"
              : "#504b42";
          if (edgeLane) {
            c.shadowColor = colors[edgeLane];
            c.shadowBlur = 8;
            c.stroke();
            c.lineWidth = Math.max(1, c.lineWidth - 1);
            c.strokeStyle =
              edgeLane === "shared" || edgeLane === "ascendancy"
                ? "#ffe693"
                : colors[edgeLane];
          }
          c.stroke();
          c.shadowBlur = 0;
        }
      for (const p of shown) {
        const planned = planning ? draft.nodes[p.id] : undefined;
        const kind = marks.get(p.id)?.kind;
        const hit = hits.has(p.id) || !!kind,
          main = p.id === id || p.id === root,
          large = ["Keystone", "Notable", "Start"].includes(p.type),
          r = Math.max(
            main ? 5 : 1.15,
            Math.min(
              main ? 36 : large ? 31 : 18,
              v.z * (main ? 135 : large ? 100 : 58),
            ),
          );
        c.save();
        c.translate(x(p), y(p));
        if (
          !hit &&
          !main &&
          !planned &&
          !marked.has(p.id) &&
          !inspectedPath.has(p.id)
        ) {
          if (hits.size) c.globalAlpha = 0.32;
          else if (planning && !dict.get(root!)?.edges.includes(p.id))
            c.globalAlpha = 0.67;
        }
        if (comparing && !hit) c.globalAlpha *= 0.33;
        if (hit || p.id === root || (large && r > 8)) {
          c.beginPath();
          c.arc(0, 0, hit ? Math.max(6, r + 4) : r + 2, 0, Math.PI * 2);
          c.lineWidth = hit ? 2 : 1;
          c.strokeStyle = hit
            ? kind
              ? tones[kind]
              : "#6ef7ed"
            : p.id === root
              ? "#ffdc79"
              : "#947348";
          if (hit || p.id === root) {
            c.shadowColor = c.strokeStyle;
            c.shadowBlur = 10;
          }
          c.stroke();
          c.shadowBlur = 0;
        }
        c.beginPath();
        if (p.type === "Jewel") {
          c.rotate(0.785);
          c.rect(-r, -r, 2 * r, 2 * r);
        } else c.arc(0, 0, r, 0, 7);
        const g = c.createRadialGradient(-r / 3, -r / 3, 0, 0, 0, r);
        g.addColorStop(
          0,
          main
            ? "#fff3a6"
            : marked.has(p.id)
              ? "#fc6726"
              : p.branch
                ? "#d48c61"
                : large
                  ? "#7eac9e"
                  : "#71614c",
        );
        g.addColorStop(1, "#120f0e");
        c.fillStyle = g;
        c.fill();
        c.lineWidth = main ? 2 : Math.min(1.4, r / 3);
        if (planned || inspectedPath.has(p.id))
          c.lineWidth = Math.max(c.lineWidth, planned ? 2.25 : 1.9);
        c.strokeStyle = planned
          ? colors[planned]
          : inspectedPath.has(p.id)
            ? "#f9e5ad"
            : main
              ? "#ffda70"
              : "#82745b";
        c.stroke();
        const frame = reference?.icons[p.id];
        if (p.type === "Start" && r >= 4) {
          c.fillStyle = p.id === root ? "#332112" : "#14161b";
          c.fill();
          c.fillStyle = p.id === root ? "#ffda82" : "#a38d68";
          c.font = Math.round(r * 1.55) + "px Georgia";
          c.textAlign = "center";
          c.textBaseline = "middle";
          c.fillText("✦", 0, 0);
        } else if (sheet && frame && r >= 4) {
          c.save();
          c.clip();
          c.globalAlpha *=
            hit ||
            main ||
            planned ||
            marked.has(p.id) ||
            inspectedPath.has(p.id)
              ? 1
              : planning
                ? 0.57
                : 0.85;
          c.drawImage(
            sheet,
            frame.x,
            frame.y,
            frame.w,
            frame.h,
            -r,
            -r,
            2 * r,
            2 * r,
          );
          c.restore();
          c.stroke();
        } else if (r > 8) {
          c.fillStyle = "#ffe1a6";
          c.font = r + "px Georgia";
          c.textAlign = "center";
          c.fillText(
            p.type === "Keystone" ? "♛" : large ? "✦" : "◇",
            0,
            r * 0.32,
          );
        }
        c.restore();
      }
      if (comparing) {
        for (const row of marks.values()) {
          const p = dict.get(row.id) ?? row.before;
          if (!p || (row.kind !== "Removed" && row.id !== pin)) continue;
          const cx = w / 2 + (p.x - v.x) * v.z,
            cy = h / 2 + (p.y - v.y) * v.z;
          if (cx < -40 || cx > w + 40 || cy < -40 || cy > h + 40) continue;
          const size = Math.max(4, Math.min(14, v.z * 70));
          c.strokeStyle = tones[row.kind];
          c.lineWidth = 2;
          if (row.kind === "Removed") {
            c.beginPath();
            c.moveTo(cx - size, cy - size);
            c.lineTo(cx + size, cy + size);
            c.moveTo(cx - size, cy + size);
            c.lineTo(cx + size, cy - size);
            c.stroke();
          }
          if (row.id === pin) {
            c.beginPath();
            c.arc(cx, cy, 34, 0, Math.PI * 2);
            c.stroke();
          }
        }
      }
      if (!small) {
        c.fillStyle = "#0a0d11db";
        c.fillRect(10, h - 100, 95, 90);
        c.fillStyle = "#a68d65";
        for (const p of points)
          c.fillRect(57 + p.x / 570, h - 55 + p.y / 570, 1, 1);
        c.strokeStyle = "#ffe08b";
        c.strokeRect(
          57 + (v.x - w / 2 / v.z) / 570,
          h - 55 + (v.y - h / 2 / v.z) / 570,
          w / v.z / 570,
          h / v.z / 570,
        );
      }
    }
    redraw.current = draw;
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(el);
    const pointers = new Map<number, [number, number]>();
    let moved = false;
    const distance = () => {
      const [a, b] = [...pointers.values()];
      return Math.hypot(a[0] - b[0], a[1] - b[1]);
    };
    function zoom(f: number, dx = 0, dy = 0) {
      const scale = v.z;
      v.z = Math.min(0.85, Math.max(0.005, v.z * f));
      v.x += dx * (1 / scale - 1 / v.z);
      v.y += dy * (1 / scale - 1 / v.z);
      draw();
    }
    function nearest(x: number, y: number) {
      let closest: Point | undefined;
      let threshold = Math.max(7, Math.min(20, v.z * 115));
      for (const point of points) {
        const distance = Math.hypot(
          (point.x - v.x) * v.z + el!.clientWidth / 2 - x,
          (point.y - v.y) * v.z + el!.clientHeight / 2 - y,
        );
        if (distance >= threshold) continue;
        closest = point;
        threshold = distance;
      }
      return closest;
    }
    el.onwheel = (e) => {
      e.preventDefault();
      setHover(undefined);
      traceHover();
      const dx = e.offsetX - el.clientWidth / 2,
        dy = e.offsetY - el.clientHeight / 2;
      zoom(e.deltaY > 0 ? 0.83 : 1.2, dx, dy);
    };
    el.onpointerdown = (e) => {
      setHover(undefined);
      traceHover();
      el.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      moved = pointers.size > 1;
    };
    el.onpointermove = (e) => {
      const a = pointers.get(e.pointerId);
      if (!a) {
        if (!small && e.pointerType === "mouse") {
          const point = nearest(e.offsetX, e.offsetY);
          traceHover(point);
          setHover(
            point
              ? {
                  point,
                  above: e.offsetY > el.clientHeight / 2,
                  path:
                    inspectedPath.size > 1
                      ? [...inspectedPath.keys()].slice(1)
                      : undefined,
                  pathSize: inspectedPath.size
                    ? inspectedPath.size - 1
                    : undefined,
                  x: Math.max(
                    5,
                    e.offsetX + 270 < el.clientWidth
                      ? e.offsetX + 16
                      : e.offsetX - 266,
                  ),
                  y: Math.max(
                    4,
                    e.offsetY > el.clientHeight / 2
                      ? e.offsetY - 12
                      : e.offsetY + 14,
                  ),
                }
              : undefined,
          );
        }
        return;
      }
      if (!moved && Math.hypot(e.clientX - a[0], e.clientY - a[1]) < 5) return;
      moved = true;
      const d = pointers.size === 2 ? distance() : 0;
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      if (d) {
        const [one, two] = [...pointers.values()];
        const rect = el.getBoundingClientRect();
        v.x -= (e.clientX - a[0]) / (2 * v.z);
        v.y -= (e.clientY - a[1]) / (2 * v.z);
        zoom(
          distance() / d,
          (one[0] + two[0] - rect.left - rect.right) / 2,
          (one[1] + two[1] - rect.top - rect.bottom) / 2,
        );
      } else {
        v.x -= (e.clientX - a[0]) / v.z;
        v.y -= (e.clientY - a[1]) / v.z;
        draw();
      }
    };
    el.onpointercancel = (e) => pointers.delete(e.pointerId);
    el.onpointerup = (e) => {
      if (!pointers.delete(e.pointerId)) return;
      if (!moved && !small && e.button === 0) {
        if (
          e.offsetX >= 10 &&
          e.offsetX <= 105 &&
          e.offsetY >= el.clientHeight - 100 &&
          e.offsetY <= el.clientHeight - 10
        ) {
          v.x = (e.offsetX - 57) * 570;
          v.y = (e.offsetY - el.clientHeight + 55) * 570;
          draw();
          return;
        }
        const point = nearest(e.offsetX, e.offsetY);
        if (comparing) {
          let best: Change | undefined;
          let closest = Math.max(7, Math.min(21, v.z * 115));
          for (const row of marks.values()) {
            const p = dict.get(row.id) ?? row.before;
            if (!p) continue;
            const d = Math.hypot(
              (p.x - v.x) * v.z + el.clientWidth / 2 - e.offsetX,
              (p.y - v.y) * v.z + el.clientHeight / 2 - e.offsetY,
            );
            if (d < closest) {
              best = row;
              closest = d;
            }
          }
          if (best) pinChange({ row: best, fromCanvas: true });
          return;
        }
        if (point) {
          if (planning && point.id === root) {
            setAllocationMessage(
              classStart + " starting point. Choose a connected passive.",
            );
            return;
          }
          if (planning) {
            lastCenter.current = point.id;
            chooseLane(laneFor(point));
            allocate(point);
          }
          focus(point.id);
          showDetails(!planning);
        }
      }
    };
    el.onpointerleave = () => {
      traceHover();
      setHover(undefined);
    };
    return () => {
      cancelAnimationFrame(frameId);
      ro.disconnect();
      el.onwheel =
        el.onpointerdown =
        el.onpointermove =
        el.onpointerup =
        el.onpointercancel =
        el.onpointerleave =
          null;
    };
  }, [
    active,
    points,
    id,
    plan,
    small,
    overview,
    reference,
    sheet,
    planning,
    draft,
    selectedAsc,
    transform,
    branch,
    portrait,
    artwork,
    marks,
    comparing,

    pin,
    classStart,
    hits,
    root,
    allocate,
    laneFor,
    routeTo,
  ]);
  function startPlan(
    choice: (typeof classes)[number],
    asc?: NonNullable<typeof selectedAsc>,
  ) {
    const previous = drafts[choice.name] ?? defaultDraft;
    const next = asc ? { ...previous, ascendancy: asc.id } : previous;
    if (!reference || !nodeMap.has(choice.id)) return;
    const issue = validateDraft(
      next,
      choice.id,
      choice.name,
      nodeMap,
      reference,
    );
    if (issue) {
      setPickError(issue + " Open your class first to adjust the saved plan.");
      return;
    }
    const saved = saveDraft(choice.name, next);
    search("");
    selectClass(choice);
    if (asc && previous.ascendancy !== asc.id) {
      setPast((prev) => [
        ...(choice.name === classStart ? prev.slice(-49) : []),
        previous,
      ]);
      setFuture([]);
    }
    if (asc) {
      chooseLane("ascendancy");
      focus(asc.root);
    }
    if (!saved)
      setAllocationMessage(
        "Browser storage unavailable. Export your build before leaving.",
      );
    picker.current?.close();
  }
  function selectClass(startingPoint?: { name: string; id: number }) {
    const name = startingPoint?.name ?? "";
    if (name !== classStart) {
      setPast([]);
      setFuture([]);
    }
    chooseClass(name);
    chooseLane("shared");
    setAllocationMessage("");
    setPlanning(Boolean(startingPoint));
    showDetails(false);
    if (!startingPoint) {
      fit();
      return;
    }
    view.current.z =
      canvas.current && canvas.current.clientWidth < 620
        ? 0.135
        : initialTreeZoom;
    locate(startingPoint.id, false);
  }

  function locate(n: number, inspect = true) {
    showDetails(inspect);
    setHover(undefined);
    if (inspect && !small)
      view.current.z = Math.max(view.current.z, initialTreeZoom);
    if (n === id && active) {
      view.current.x = active.x;
      view.current.y = active.y;
      redraw.current();
    } else focus(n);
  }
  async function decode() {
    try {
      const r = await fetch("/api/tree", {
        method: "POST",
        body: JSON.stringify({ code }),
      });
      if (!r.ok) throw Error();
      ask(await r.json());
      warn("");
    } catch {
      warn("Unsupported or incomplete V7 code. Your selection is unchanged.");
    }
  }
  const selection = (v: Plan) => (
    <>
      <small>
        Class {v.classId} · Ascendancy {v.ascendancy} · {v.nodes.length} records
      </small>
      {v.nodes.map((x, i) => {
        const p = points.find((n) => n.id === x.hash);
        return (
          <button key={i} disabled={!p} onClick={() => focus(x.hash)}>
            {p?.name || "Unmatched " + x.hash}{" "}
            {x.weaponSet != null && "Set " + x.weaponSet}{" "}
            {x.overrideHash != null && "Override " + x.overrideHash}
          </button>
        );
      })}
    </>
  );
  return (
    <div
      className={small ? undefined : layout.workspace}
      data-expanded={expanded || undefined}
    >
      {!small && (
        <>
          <div className={layout.toolbar}>
            <div className={layout.identity}>
              <a aria-label="Back to Path of Exile 2" href="/">
                <ArrowLeft size={17} aria-hidden="true" />
              </a>
              <h1>PoE 2 Passive Skill Tree</h1>
            </div>
            <div className={layout.search}>
              <Search size={17} aria-hidden="true" />
              <input
                ref={searchInput}
                aria-label="Search nodes"
                placeholder="Search passives or effects  /"
                value={q}
                onChange={(e) => search(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.preventDefault();
                    search("");
                    e.currentTarget.blur();
                  }
                  if (e.key === "Enter" && term && matches.length) {
                    locate(matches[0].id);
                    search("");
                  }
                }}
              />
              {term && (
                <div className={layout.matches}>
                  <small>
                    {matches.length
                      ? matches.length + " matches · Enter to locate"
                      : "No matching passives"}
                  </small>
                  {matches.slice(0, 6).map((p) => (
                    <button
                      key={p.id}
                      onClick={() => {
                        locate(p.id);
                        search("");
                      }}
                    >
                      <PassiveIcon reference={reference} id={p.id} />
                      {p.name} #{p.id}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <small className={layout.version}>
              Tree version {version ?? commit.slice(0, 8)}
            </small>
            <button
              type="button"
              aria-label={expanded ? "Exit expanded view" : "Expand tree"}
              onClick={() => expand(!expanded)}
            >
              {expanded ? <Minimize size={17} /> : <Maximize size={17} />}
            </button>
            <button
              type="button"
              disabled={root == null}
              className={layout.planToggle}
              aria-pressed={planning}
              onClick={() => {
                setPlanning(!planning);
                setAllocationMessage("");
                if (!planning && root != null) locate(root);
              }}
            >
              {planning ? "Browse only" : "Plan passives"}
            </button>
            <button onClick={() => toggle(!open)}>Import V7</button>
            {plan && (
              <>
                <button onClick={() => navigator.clipboard.writeText(plan.url)}>
                  Copy link
                </button>
                <button
                  onClick={() => {
                    change();
                  }}
                >
                  Reset
                </button>
              </>
            )}
            {old !== undefined && (
              <button
                onClick={() => {
                  change(old || undefined);
                }}
              >
                Undo
              </button>
            )}
            {classes.length > 0 && (
              <>
                <button
                  className={layout.classTrigger}
                  onClick={() => {
                    setPickError("");
                    picker.current?.showModal();
                  }}
                >
                  {hero?.portrait && (
                    <PortraitImage
                      width={26}
                      height={26}
                      unoptimized
                      src={"/images/" + hero.portrait + ".webp"}
                      alt=""
                    />
                  )}
                  {classStart || "Choose a class"} ▾
                </button>
                <dialog
                  className={layout.picker}
                  ref={picker}
                  aria-labelledby="tree-classes"
                  onClick={(e) => {
                    if (e.target === e.currentTarget) picker.current?.close();
                  }}
                >
                  <div>
                    <header>
                      <div>
                        <h2 id="tree-classes">Choose a class</h2>
                        <p>
                          Pick a starting point or jump directly to an
                          ascendancy. Each class keeps its own plan.
                        </p>
                      </div>
                      <button
                        aria-label="Close class selection"
                        onClick={() => picker.current?.close()}
                      >
                        <X size={18} />
                      </button>
                    </header>
                    <div className={layout.classGrid}>
                      {classes.map((c) => (
                        <article
                          key={c.name}
                          data-current={classStart === c.name}
                          data-attr={c.attributes?.indexOf(
                            Math.max(...c.attributes),
                          )}
                        >
                          <button
                            aria-label={c.name}
                            disabled={!nodeMap.has(c.id) || !reference}
                            onClick={() => startPlan(c)}
                          >
                            {c.portrait && (
                              <PortraitImage
                                width={54}
                                height={54}
                                unoptimized
                                src={"/images/" + c.portrait + ".webp"}
                                alt=""
                              />
                            )}
                            <span>
                              <strong>{c.name}</strong>
                              {c.attributes?.every(Number.isFinite) && (
                                <small>
                                  {c.attributes.map((n, i) => (
                                    <span key={i}>
                                      {n + " " + ["Str", "Dex", "Int"][i]}
                                    </span>
                                  ))}
                                </small>
                              )}
                            </span>
                          </button>
                          <div>
                            {reference?.ascendancies[c.name]?.map((a) => (
                              <button
                                key={a.id}
                                disabled={!nodeMap.has(a.root)}
                                aria-pressed={
                                  drafts[c.name]?.ascendancy === a.id
                                }
                                onClick={() => startPlan(c, a)}
                              >
                                {a.name}
                              </button>
                            ))}
                          </div>
                        </article>
                      ))}
                    </div>
                    <footer>
                      <span role="status">
                        {pickError ||
                          error ||
                          (!reference || !points.length
                            ? "Loading class data…"
                            : "Select a class to follow connected paths.")}
                      </span>
                      <button
                        onClick={() => {
                          picker.current?.close();
                          selectClass();
                        }}
                      >
                        Browse full tree
                      </button>
                    </footer>
                  </div>
                </dialog>
              </>
            )}
            {!small && (
              <>
                <button
                  className={layout.panelToggle}
                  aria-pressed={comparing}
                  onClick={() => togglePanel("changes")}
                >
                  Compare patches
                </button>
                <button
                  className={layout.panelToggle}
                  aria-pressed={panel === "stats"}
                  onClick={() => togglePanel("stats")}
                >
                  Build stats
                </button>
                <details ref={menu} className={layout.buildMenu}>
                  <summary>Build</summary>
                  <Loadout
                    hero={classStart}
                    commit={commit}
                    points={nodeMap}
                    draft={draft}
                    onLoad={(b) => {
                      const c = classes.find((c) => c.name === b.className),
                        d = readDraft(b.draft);
                      if (
                        !d ||
                        !reference ||
                        !c ||
                        validateDraft(d, c.id, c.name, nodeMap, reference)
                      ) {
                        setAllocationMessage(
                          "Cannot load this plan for this tree.",
                        );
                        return;
                      }
                      saveDraft(c.name, d);
                      saveKit(b.kit);
                      selectClass(c);
                      setFuture([]);
                      setPast([]);
                    }}
                  />
                </details>
              </>
            )}
          </div>
          {!planning && (
            <div className={layout.planHint}>
              {root == null
                ? "Choose a class above to start allocating passives."
                : "Browsing the tree. Select Plan passives to resume allocating nodes."}
            </div>
          )}
          {planning && (
            <div className={layout.planBar}>
              <select
                aria-label="Ascendancy"
                value={draft.ascendancy}
                disabled={!branches.length}
                onChange={(e) => {
                  const picked = branches.find(
                    (branch) => branch.id === e.target.value,
                  );
                  if (
                    updateDraft(
                      { ...draft, ascendancy: e.target.value },
                      picked
                        ? "Selected " + picked.name + "."
                        : "Ascendancy cleared.",
                    )
                  ) {
                    chooseLane(picked ? "ascendancy" : "shared");
                    if (picked) locate(picked.root, false);
                  }
                }}
              >
                <option value="">Choose ascendancy</option>
                {branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
              </select>
              <div
                role="group"
                aria-label="Allocation type"
                className={layout.lanes}
              >
                {(["shared", "ascendancy", ...sets] as Lane[])
                  .filter((m) => m !== "set3" || totals.thirdSet)
                  .map((mode) => (
                    <button
                      key={mode}
                      aria-pressed={mode === lane}
                      disabled={mode === "ascendancy" && !selectedAsc}
                      onClick={() => {
                        chooseLane(mode);
                        if (mode === "ascendancy" && selectedAsc)
                          locate(selectedAsc.root, false);
                      }}
                    >
                      {laneNames[mode]} · {totals.count[mode]}
                      {mode === "shared"
                        ? ""
                        : "/" +
                          (mode === "ascendancy"
                            ? draft.earned.ascendancy
                            : totals.weapon)}
                    </button>
                  ))}
              </div>
              <button
                type="button"
                disabled={!past.length}
                onClick={() => historyStep(false)}
              >
                Undo allocation
              </button>
              <button
                disabled={!future.length}
                onClick={() => historyStep(true)}
              >
                Redo
              </button>
              <details className={layout.actions}>
                <summary>Manage plan</summary>
                <div>
                  <button
                    disabled={!allocated.size && !branch}
                    onClick={() => {
                      if (
                        confirm("Clear all allocated passives and ascendancy?")
                      )
                        updateDraft(
                          { ...defaultDraft, earned: draft.earned },
                          "Plan reset.",
                        );
                    }}
                  >
                    Reset points
                  </button>
                  <button
                    type="button"
                    disabled={root == null || !reference}
                    onClick={exportDraft}
                  >
                    Export build
                  </button>
                  <button
                    type="button"
                    disabled={!reference}
                    onClick={() => upload.current?.click()}
                  >
                    Import build
                  </button>
                  <input
                    hidden
                    type="file"
                    accept=".json,application/json"
                    ref={upload}
                    onChange={(e) => {
                      void previewDraft(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </div>
              </details>
              <div className={layout.planCounts}>
                <strong>{allocated.size} allocated</strong>
                <small>
                  Passive {totals.effective}/{totals.passive}
                </small>
                <progress
                  aria-label="Passive points"
                  max={Math.max(1, totals.passive)}
                  value={totals.effective}
                />
                <small>
                  Ascendancy {totals.count.ascendancy}/{draft.earned.ascendancy}
                </small>
                <progress
                  aria-label="Ascendancy points"
                  max={Math.max(1, draft.earned.ascendancy)}
                  value={totals.count.ascendancy}
                />
              </div>
              {totals.thirdSet && (
                <details className={layout.budget}>
                  <summary>Weapon Masteries</summary>
                  {sets.map((set) => (
                    <label key={set}>
                      {laneNames[set]}
                      <select
                        aria-label={laneNames[set] + " mastery"}
                        value={draft.masteries?.[set] ?? ""}
                        onChange={(e) => {
                          const masteries = { ...draft.masteries };
                          if (e.target.value)
                            masteries[set] = Number(e.target.value);
                          else delete masteries[set];
                          updateDraft(
                            { ...draft, masteries },
                            "Weapon Mastery updated.",
                          );
                        }}
                      >
                        <option value="">No mastery</option>
                        {points
                          .filter(
                            (p) => reference?.allocation[p.id]?.weaponMastery,
                          )
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name.replace("Weapon Mastery: ", "")}
                            </option>
                          ))}
                      </select>
                    </label>
                  ))}
                </details>
              )}
              <details className={layout.budget}>
                <summary>Point budget</summary>
                <small>
                  Defaults include level 100 and 24 quest points. Adjust to the
                  points available to your character, before ascendancy bonuses.
                </small>
                {(["passive", "weapon", "ascendancy"] as const).map((key) => (
                  <label key={key}>
                    {key === "passive"
                      ? "Total passive points"
                      : key === "weapon"
                        ? "Weapon specialization allowance"
                        : "Ascendancy points"}
                    <input
                      type="number"
                      min="0"
                      max={earnedLimits[key]}
                      step="1"
                      key={draft.earned[key]}
                      defaultValue={draft.earned[key]}
                      disabled={root == null}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                      }}
                      onBlur={(e) => {
                        if (e.target.valueAsNumber === draft.earned[key])
                          return;
                        const value = e.target.valueAsNumber;
                        if (
                          !Number.isInteger(value) ||
                          value < 0 ||
                          value > earnedLimits[key] ||
                          !updateDraft(
                            {
                              ...draft,
                              earned: { ...draft.earned, [key]: value },
                            },
                            "Point budget updated.",
                          )
                        )
                          e.target.value = String(draft.earned[key]);
                      }}
                    />
                  </label>
                ))}
              </details>
              <small
                role="status"
                className={layout.planStatus}
                data-message={!!allocationMessage}
              >
                {allocationMessage ||
                  (root == null
                    ? "Choose a class to start planning."
                    : "Click a target passive to allocate its path. Hover to preview the route.")}
              </small>
              {incoming && (
                <div className={layout.importReview}>
                  <strong>
                    Import {incoming.name} ·{" "}
                    {Object.keys(incoming.draft.nodes).length} nodes
                  </strong>
                  <small>
                    This replaces the saved plan for {incoming.name}.
                  </small>
                  <button
                    type="button"
                    onClick={() => {
                      const saved = saveDraft(incoming.name, incoming.draft);
                      if (incoming.kit) saveKit(incoming.kit);
                      setFuture([]);
                      setPlanning(true);
                      chooseClass(incoming.name);
                      chooseLane("shared");
                      setPast([drafts[incoming.name] ?? defaultDraft]);
                      setIncoming(undefined);
                      const entry = classes.find(
                        (c) => c.name === incoming.name,
                      );
                      if (entry) locate(entry.id);
                      setAllocationMessage(
                        saved
                          ? "Passive build imported."
                          : "Passive build opened. Browser storage is unavailable.",
                      );
                    }}
                  >
                    Apply imported build
                  </button>
                  <button type="button" onClick={() => setIncoming(undefined)}>
                    Cancel import
                  </button>
                </div>
              )}
            </div>
          )}
          {open && (
            <div className={layout.importPanel}>
              <input
                placeholder="Official URL or code"
                value={code}
                onChange={(e) => {
                  edit(e.target.value);
                  ask(undefined);
                }}
              />
              <button onClick={decode}>Preview</button>
              {preview && (
                <div>
                  <p>
                    GGG {commit.slice(0, 8)} · Preview only. Matching IDs do not
                    prove a legal allocation.
                  </p>
                  {selection(preview)}
                  <button
                    onClick={() => {
                      change(preview);
                      ask(undefined);
                      toggle(false);
                    }}
                  >
                    Confirm replacement
                  </button>
                  <button onClick={() => ask(undefined)}>Cancel</button>
                </div>
              )}
            </div>
          )}
        </>
      )}
      {error && (
        <p role="status" className={layout.error}>
          {error}
        </p>
      )}
      <div
        className={small ? "" : layout.viewport}
        data-panel={panel ?? undefined}
      >
        {panel && (
          <aside
            key={panel}
            ref={side}
            className={layout.insights}
            aria-label={comparing ? "Patch changes" : "Character stats"}
          >
            <header>
              <strong>{comparing ? "Patch changes" : "Build stats"}</strong>
              <button
                onClick={() => togglePanel(null)}
                aria-label="Close side panel"
              >
                <X size={16} />
              </button>
            </header>
            {comparing ? (
              <Changes
                points={nodeMap}
                comparison={comparison}
                pin={pin}
                fromCanvas={!!pinned?.fromCanvas}
                current={version ?? commit.slice(0, 8)}
                locate={locateChange}
              />
            ) : (
              <Stats
                key={classStart}
                hero={classStart}
                preview={
                  planning && hover?.path
                    ? {
                        name: hover.point.name,
                        count: hover.path.length,
                        lane: laneFor(hover.point),
                        nodes: {
                          ...draft.nodes,
                          ...Object.fromEntries(
                            hover.path.map((id) => [id, laneFor(hover.point)]),
                          ),
                        },
                      }
                    : undefined
                }
                draft={draft}
                points={nodeMap}
                initial={hero?.attributes ?? []}
                reference={reference}
                version={version}
                commit={commit}
                lane={lane}
                third={totals.thirdSet}
                locate={(id) => locate(id, false)}
                openBuild={() => {
                  if (menu.current) {
                    menu.current.open = true;
                    menu.current.scrollIntoView({ block: "nearest" });
                  }
                }}
              />
            )}
          </aside>
        )}
        <div className={small ? s.sky : layout.canvas}>
          <canvas
            style={small ? { height: 250 } : undefined}
            ref={canvas}
            aria-label="Passive connections"
          />
          <div className={layout.controls}>
            {!small && root != null && (
              <button
                onClick={() => {
                  view.current.z =
                    canvas.current && canvas.current.clientWidth < 620
                      ? 0.135
                      : initialTreeZoom;
                  locate(root, false);
                }}
              >
                Class start
              </button>
            )}
            {[1.3, 0.77, 0].map((f) => (
              <button
                key={f}
                aria-label={f > 1 ? "Zoom in" : f ? "Zoom out" : "Fit tree"}
                onClick={() => {
                  const v = view.current;
                  if (f) v.z = Math.max(0.005, Math.min(0.85, v.z * f));
                  else fit();
                  redraw.current();
                }}
              >
                {f > 1 ? (
                  <Plus size={17} />
                ) : f ? (
                  <Minus size={17} />
                ) : (
                  <LocateFixed size={17} />
                )}
              </button>
            ))}
          </div>
          {hover && (
            <div
              className={layout.tooltip}
              style={{
                left: hover.x,
                top: hover.y,
                transform: hover.above ? "translateY(-100%)" : undefined,
              }}
            >
              <PassiveIcon reference={reference} id={hover.point.id} />
              <strong>
                {hover.point.type === "Start"
                  ? classes
                      .filter((c) => c.id === hover.point.id)
                      .map((c) => c.name)
                      .join(" / ") || hover.point.name
                  : hover.point.name}
              </strong>
              <small>{hover.point.type}</small>
              <p>{hover.point.body}</p>
              {hover.pathSize !== undefined && (
                <small>
                  Click to allocate {hover.pathSize}{" "}
                  {hover.pathSize === 1 ? "node" : "nodes"}
                </small>
              )}
            </div>
          )}
          {planning && allocationMessage && (
            <div aria-hidden="true" className={layout.canvasStatus}>
              {allocationMessage}
            </div>
          )}
          {!points.length && !error && (
            <p className={layout.loading} role="status">
              Loading passive tree…
            </p>
          )}
        </div>
        {!small && active && details && !comparing && (
          <aside className={layout.inspect} aria-label="Selected passive">
            <button
              className={layout.close}
              type="button"
              aria-label="Close passive details"
              onClick={() => showDetails(false)}
            >
              <X size={16} />
            </button>
            <PassiveIcon reference={reference} id={id} />
            <h2>
              {classes.some((c) => c.name === classStart && c.id === active.id)
                ? classStart
                : active.name}
            </h2>
            <small>
              {active?.type} · #{id} ·{" "}
              {active.branch ? branchName(active.branch) : "Main tree"}
            </small>
            <p className={layout.stats}>{active.body}</p>
            {planning && root != null && reference && active.id !== root && (
              <button
                type="button"
                className={layout.allocate}
                onClick={() => allocate(active)}
              >
                {draft.nodes[active.id] === lane
                  ? "Remove passive"
                  : draft.nodes[active.id]
                    ? "Move to " + laneNames[lane]
                    : "Allocate passive"}
              </button>
            )}

            {info?.recipe?.length ? (
              <section>
                <h3>Instilling recipe</h3>
                <ol>
                  {info.recipe.map((name, i) => (
                    <li key={name + i}>{name}</li>
                  ))}
                </ol>
              </section>
            ) : null}
            {info?.ascendancy || info?.requires?.length ? (
              <section>
                <h3>Unlock requirements</h3>
                {info.ascendancy && <p>{branchName(info.ascendancy)}</p>}
                {info.requires?.map((node) => (
                  <button key={node} onClick={() => locate(node)}>
                    {points.find((p) => p.id === node)?.name ?? "#" + node}
                  </button>
                ))}
              </section>
            ) : null}
            {info?.grants?.typeLine && (
              <section>
                <h3>Grants {info.grants.typeLine}</h3>
                {info.grants.properties?.map((property, i) => (
                  <p key={i}>
                    {gameText(property.name)} ·{" "}
                    {property.values
                      .map(([value]) => gameText(value))
                      .join(" / ")}
                  </p>
                ))}
                {info.grants.secDescrText && (
                  <p>{gameText(info.grants.secDescrText)}</p>
                )}
              </section>
            )}
            {planning &&
              draft.nodes[id] &&
              info?.variants?.some((v) => v.effect != null) && (
                <label className={layout.variantChoice}>
                  Passive effect
                  <select
                    value={draft.variants?.[id] ?? ""}
                    onChange={(e) => {
                      const variants = { ...draft.variants };
                      if (e.target.value) variants[id] = Number(e.target.value);
                      else delete variants[id];
                      updateDraft(
                        { ...draft, variants },
                        "Passive effect updated.",
                      );
                    }}
                  >
                    <option value="">Select effect</option>
                    {info.variants
                      .filter((v) => v.effect != null)
                      .map((v) => (
                        <option key={v.effect} value={v.effect}>
                          {v.grantedSkill?.typeLine ??
                            gameText(v.stats?.[0] ?? "Effect " + v.effect)}
                        </option>
                      ))}
                  </select>
                </label>
              )}
            {info?.variants?.length ? (
              <details>
                <summary>Node variants</summary>
                {info.variants.map((variant, i) => (
                  <div key={variant.effect ?? i}>
                    {variant.grantedSkill?.typeLine && (
                      <p>Grants {variant.grantedSkill.typeLine}</p>
                    )}
                    {variant.stats?.map((line, j) => (
                      <p key={j}>{gameText(line)}</p>
                    ))}
                  </div>
                ))}
              </details>
            ) : null}
            {info?.lore?.map((line, i) => (
              <p className={layout.lore} key={i}>
                {gameText(line)}
              </p>
            ))}

            {settings && active.href && (
              <Ask
                key={active.id}
                settings={settings}
                context={[{ id: "node:" + active.id, name: active.name }]}
                starters={{
                  title: active.name,
                  questions: [
                    "How does " +
                      active.name +
                      " work" +
                      (classStart ? " on a " + classStart : "") +
                      "?",
                    "Which skills benefit most from " + active.name + "?",
                    "When should I take " + active.name + " while leveling?",
                    "What conditions can stop " +
                      active.name +
                      " from helping my build?",
                  ],
                }}
              />
            )}
            <h2>Connected</h2>
            {active?.edges.map((k) => (
              <button key={k} onClick={() => locate(k)}>
                {points.find((p) => p.id === k)?.name}
              </button>
            ))}
            {plan && selection(plan)}
            <p>
              <small>
                GGG {commit.slice(0, 8)}. Import highlights matching IDs only.
                The planner validates paths and point budgets for the current
                tree.
              </small>
            </p>
          </aside>
        )}
      </div>
      {!small && (
        <details className={layout.index}>
          <summary>Node index</summary>
          {matches.slice(0, 40).map((p) => (
            <button key={p.id} onClick={() => locate(p.id)}>
              {p.name}
            </button>
          ))}
        </details>
      )}
    </div>
  );
}
